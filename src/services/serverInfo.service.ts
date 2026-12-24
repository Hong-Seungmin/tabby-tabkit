import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { ServerInfoConfig, ServerInfoItem } from '../models'
import { ConnectionWatchService } from './connectionWatch.service'
import { TabKitLogService } from './log.service'
import { intlLocale, t } from '../i18n'

/** 툴바 칩 하나에 보일 최대 글자 수 (전체 값은 툴팁) */
const CHIP_MAX = 40
/** 명령 하나의 출력에서 읽을 최대 바이트 */
const OUTPUT_MAX = 2000
/** 상태를 살피는 주기 */
const TICK_MS = 1000
/** 보이는 탭에서 빠진 서버의 채널을 이만큼 더 두었다가 닫는다 (탭을 오갈 때 다시 열지 않도록) */
const IDLE_CLOSE_MS = 30_000
/** 채널을 열지 못했거나 응답이 멈췄을 때 다시 시도하기까지 */
const RETRY_MS = 15_000
/** 응답 멈춤 판정에 더하는 여유 */
const STALL_GRACE_MS = 15_000

/** 예시 항목 (리눅스 기준). 이름은 넣는 시점의 언어로 정해진다 */
export function serverInfoExamples (): ServerInfoItem[] {
    return [
        { enabled: true, label: t('info.ex.load'), command: "cut -d' ' -f1-3 /proc/loadavg", profileId: '' },
        { enabled: true, label: t('info.ex.memory'), command: "free -m | awk '/^Mem:/{printf \"%d/%dM\", $3, $2}'", profileId: '' },
        { enabled: true, label: t('info.ex.disk'), command: "df -h / | awk 'NR==2{print $5}'", profileId: '' },
        { enabled: true, label: t('info.ex.uptime'), command: 'uptime -p', profileId: '' },
    ]
}

interface ItemResult {
    value: string
    error: boolean
}

/** pane마다 연결된 시각·끊긴 시각 */
interface PaneLife {
    openedAt: number | null
    closedAt: number | null
}

type PoolStatus = 'starting' | 'ok' | 'stalled' | 'error'

/**
 * 서버(user@host:port)마다 하나인 실행 채널.
 * 같은 서버에 연결된 pane이 여럿이어도 채널은 하나이고, 결과를 함께 쓴다.
 * 채널은 서버에서 "명령 실행 → 갱신 주기만큼 쉼"을 반복하는 스크립트를 계속 돌리며 결과를 흘려보낸다 (매번 채널을 새로 열지 않는다).
 */
interface PoolEntry {
    key: string
    /** 채널을 연 pane (그 pane의 SSH 연결 위에 채널이 있다) */
    host: any | null
    channel: any | null
    subs: any[]
    /** 지금 돌리는 설정 (바뀌면 채널을 다시 연다) */
    signature: string
    /** 돌리는 항목 = 설정의 항목 번호 */
    itemIdx: number[]
    results: Map<number, ItemResult>
    buffer: string
    status: PoolStatus
    message: string
    startedAt: number
    lastData: number
    lastUpdate: number
    retryAt: number
    /** 보이는 탭에서 빠진 시각 (null이면 보이는 중) */
    idleSince: number | null
}

/**
 * 툴바 서버 정보: 사용자가 정한 명령을 SSH 서버에서 실행해 결과를 툴바에 작게 보여 준다.
 * - 터미널에는 아무것도 입력하지 않는다. 이미 연결된 SSH 연결에 별도 실행 채널(exec)을 열어 돌린다 (server-stats 플러그인과 같은 방식).
 * - 채널은 서버마다 하나(pool). 같은 서버에 연결된 터미널이 여러 개여도 채널 하나의 결과를 함께 쓴다.
 * - 보고 있는 탭의 서버만 채널을 열고, 안 보이게 된 서버는 잠시 뒤 닫는다.
 * - pane마다 연결 유지 시간을 보이고, 연결이 끊기거나 서버 응답이 멈추면 바로 표시한다.
 * - 결과가 길거나 여러 줄이면 한 줄로 합쳐 줄이고, 툴바 폭을 넘으면 잘라 흐리게 보인다. 전체 값은 마우스를 올리면 보인다.
 */
@Injectable({ providedIn: 'root' })
export class ServerInfoService {
    /** 서버별 채널 (테스트·진단용으로 공개) */
    readonly pool = new Map<string, PoolEntry>()
    private installed = false
    private wasEnabled = false
    private life = new WeakMap<any, PaneLife>()

    constructor (
        private app: AppService,
        private config: ConfigService,
        private connections: ConnectionWatchService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    private get cfg (): ServerInfoConfig {
        return this.config.store.tabkit.toolbar.info
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.zone.runOutsideAngular(() => setInterval(() => this.tick(), TICK_MS))
        this.app.activeTabChange$.subscribe(() => this.zone.runOutsideAngular(() => setTimeout(() => this.tick(), 200)))
        this.config.changed$.subscribe(() => this.zone.runOutsideAngular(() => setTimeout(() => this.tick(), 100)))
    }

    // ------------------------------------------------------------------ pane 정보

    private isSsh (pane: any): boolean {
        return pane?.profile?.type === 'ssh' && 'session' in pane
    }

    private sshClientOf (pane: any): any {
        const client = pane?.session?.ssh?.ssh
        return pane?.session?.open && typeof client?.openSessionChannel === 'function' ? client : null
    }

    /** 같은 서버를 가리키는 열쇠: 사용자@호스트:포트 */
    keyOf (pane: any): string | null {
        const o = pane?.profile?.options
        if (!this.isSsh(pane) || !o?.host) {
            return null
        }
        return `${o.user ?? ''}@${o.host}:${o.port ?? 22}`
    }

    /** 이 pane에 보일 항목의 설정 번호 */
    itemIdxFor (pane: any): number[] {
        const id = pane?.profile?.id
        const out: number[] = []
        ;(this.cfg?.items ?? []).forEach((i, n) => {
            if (i.enabled && i.command?.trim() && (!i.profileId || i.profileId === id)) {
                out.push(n)
            }
        })
        return out
    }

    private panesOf (tab: BaseTabComponent | null): any[] {
        if (!tab) {
            return []
        }
        return typeof (tab as any).getAllTabs === 'function' ? (tab as any).getAllTabs() : [tab]
    }

    /** 연결된 시각을 기록한다. 다시 연결되면 새로 센다 */
    private trackLife (pane: any): PaneLife {
        let l = this.life.get(pane)
        if (!l) {
            l = { openedAt: null, closedAt: null }
            this.life.set(pane, l)
        }
        if (pane.session?.open) {
            if (l.openedAt === null || l.closedAt !== null) {
                l.openedAt = Date.now()
                l.closedAt = null
            }
        } else if (l.openedAt !== null && l.closedAt === null) {
            l.closedAt = Date.now()
            this.logger.log('server-info-disconnected', this.keyOf(pane))
        }
        return l
    }

    // ------------------------------------------------------------------ 주기 작업

    private tick (): void {
        // 탭을 바꾸면 mouseleave 없이 툴바가 가려지므로 툴팁을 닫는다
        if (this.tipFor && !this.tipFor.offsetParent) {
            this.hideTip(this.tipFor)
        }
        const all = this.app.tabs.flatMap(t => this.panesOf(t)).filter(p => this.isSsh(p))
        for (const p of all) {
            this.trackLife(p)
        }
        const visible = this.panesOf(this.app.activeTab).filter(p => this.isSsh(p))
        if (!this.cfg?.enabled) {
            if (this.wasEnabled) {
                this.wasEnabled = false
                this.closeAll('disabled')
                for (const p of this.app.tabs.flatMap(t => this.panesOf(t))) {
                    this.render(p)
                }
            }
            return
        }
        this.wasEnabled = true
        const now = Date.now()
        // 서버별로 돌릴 항목 = 그 서버에 연결된 pane들이 보일 항목의 합
        const wanted = new Map<string, Set<number>>()
        for (const p of all) {
            const key = this.keyOf(p)
            if (!key || !p.session?.open) {
                continue
            }
            const idx = this.itemIdxFor(p)
            if (!idx.length) {
                continue
            }
            const set = wanted.get(key) ?? new Set<number>()
            idx.forEach(i => set.add(i))
            wanted.set(key, set)
        }
        const visibleKeys = new Set(visible.filter(p => p.session?.open).map(p => this.keyOf(p)).filter(k => k && wanted.has(k)) as string[])

        for (const key of visibleKeys) {
            const idx = [...wanted.get(key)!].sort((a, b) => a - b)
            this.ensure(key, idx, all, now)
        }
        for (const e of [...this.pool.values()]) {
            if (visibleKeys.has(e.key)) {
                e.idleSince = null
                continue
            }
            e.idleSince ??= now
            // 연결이 모두 사라졌거나 오래 안 보이면 닫는다 (결과는 남겨 다시 보일 때 바로 보인다)
            if (e.channel && !e.host?.session?.open) {
                this.close(e, 'host-disconnected')
            }
            if (!wanted.has(e.key)) {
                this.close(e, 'no-connection')
                this.pool.delete(e.key)
            } else if (e.channel && now - e.idleSince > IDLE_CLOSE_MS) {
                this.close(e, 'idle')
            }
        }
        for (const p of visible) {
            this.render(p)
        }
    }

    /** 서버의 채널이 돌고 있게 한다: 없으면 열고, 설정이 바뀌었거나 연 pane이 끊겼거나 응답이 멈췄으면 다시 연다 */
    private ensure (key: string, idx: number[], all: any[], now: number): void {
        const signature = JSON.stringify({ idx, items: idx.map(i => this.cfg.items[i].command), interval: this.interval, timeout: this.timeout })
        let e = this.pool.get(key)
        if (!e) {
            e = {
                key, host: null, channel: null, subs: [], signature: '', itemIdx: idx, results: new Map(),
                buffer: '', status: 'starting', message: '', startedAt: 0, lastData: 0, lastUpdate: 0, retryAt: 0, idleSince: null,
            }
            this.pool.set(key, e)
        }
        if (e.channel && e.signature !== signature) {
            this.close(e, 'config-changed')
        }
        if (e.channel && !e.host?.session?.open) {
            this.close(e, 'host-disconnected')
            e.retryAt = 0
        }
        if (e.channel && now - Math.max(e.lastData, e.startedAt) > this.stallMs(idx.length)) {
            if (e.status !== 'stalled') {
                this.logger.log('server-info-stalled', key)
            }
            e.status = 'stalled'
            e.message = t('info.noResponseMsg')
            this.close(e, 'stalled', true)
            e.retryAt = now + RETRY_MS
        }
        if (!e.channel && now >= e.retryAt) {
            // 보고 있는 탭의 pane을 먼저, 없으면 같은 서버에 연결된 다른 pane 위에 연다
            const visible = new Set(this.panesOf(this.app.activeTab))
            const candidates = all.filter(p => this.keyOf(p) === key && this.sshClientOf(p))
            const host = candidates.find(p => visible.has(p)) ?? candidates[0]
            if (host) {
                e.signature = signature
                e.itemIdx = idx
                this.start(e, host)
            }
        }
    }

    private get interval (): number {
        return Math.max(3, this.cfg.interval || 15)
    }

    private get timeout (): number {
        return Math.max(1, this.cfg.timeout || 10)
    }

    private stallMs (count: number): number {
        return (this.interval + this.timeout * count) * 1000 + STALL_GRACE_MS
    }

    private async start (e: PoolEntry, host: any): Promise<void> {
        const client = this.sshClientOf(host)
        e.host = host
        e.status = e.results.size ? e.status : 'starting'
        e.startedAt = Date.now()
        e.buffer = ''
        const marker = {} // 이 시작 시도를 가리킨다 (그 사이 닫혔으면 버린다)
        e.channel = marker
        try {
            const channel = await client.activateChannel(await client.openSessionChannel())
            if (e.channel !== marker) {
                try {
                    channel.close?.()
                } catch { }
                return
            }
            e.channel = channel
            const decoder = new TextDecoder('utf-8')
            e.subs.push(channel.data$?.subscribe((d: Uint8Array) => {
                e.lastData = Date.now()
                e.buffer += decoder.decode(d, { stream: true })
                this.consume(e)
            }))
            e.subs.push(channel.closed$?.subscribe(() => {
                if (e.channel === channel) {
                    this.logger.log('server-info-channel-closed', e.key)
                    this.close(e, 'remote-closed', true)
                    e.retryAt = Date.now() + 2000
                }
            }))
            const run = channel.requestExec ?? channel.exec
            if (typeof run !== 'function') {
                throw new Error(t('info.execUnsupported'))
            }
            await run.call(channel, wrap(buildLoop(e.itemIdx.map(i => this.cfg.items[i]), e.itemIdx, this.interval, this.timeout)))
            this.logger.log('server-info-channel-open', { key: e.key, items: e.itemIdx.length })
        } catch (err: any) {
            if (e.channel) {
                this.close(e, 'open-failed', true)
            }
            e.status = 'error'
            e.message = String(err?.message ?? err)
            e.retryAt = Date.now() + RETRY_MS
            this.logger.log('server-info-failed', { key: e.key, error: e.message })
        }
    }

    /** 흘러온 출력에서 끝난 회차를 꺼내 결과로 바꾼다 */
    private consume (e: PoolEntry): void {
        let end = e.buffer.indexOf('__TK_END__')
        while (end >= 0) {
            const block = e.buffer.slice(0, end)
            e.buffer = e.buffer.slice(end + '__TK_END__'.length)
            const begin = block.lastIndexOf('__TK_BEGIN__')
            if (begin >= 0) {
                parseBlock(block.slice(begin), e.itemIdx, e.results)
                e.status = 'ok'
                e.message = ''
                e.lastUpdate = Date.now()
            }
            end = e.buffer.indexOf('__TK_END__')
        }
        if (e.buffer.length > 200_000) {
            e.buffer = e.buffer.slice(-50_000)
        }
        this.zone.runOutsideAngular(() => setTimeout(() => {
            for (const p of this.panesOf(this.app.activeTab)) {
                if (this.keyOf(p) === e.key) {
                    this.render(p)
                }
            }
        }))
    }

    private close (e: PoolEntry, reason: string, keepStatus = false): void {
        const ch = e.channel
        e.subs.forEach(s => s?.unsubscribe?.())
        e.subs = []
        e.channel = null
        e.host = null
        if (!keepStatus && e.status === 'ok') {
            e.status = 'starting'
        }
        try {
            ch?.close?.()
        } catch { }
        if (ch) {
            this.logger.log('server-info-channel-close', { key: e.key, reason })
        }
    }

    private closeAll (reason: string): void {
        for (const e of this.pool.values()) {
            this.close(e, reason)
        }
        this.pool.clear()
    }

    // ------------------------------------------------------------------ 그리기

    /** pane 하나의 툴바에 칩을 그린다 */
    render (pane: any): void {
        const bar: HTMLElement | null = pane?.element?.nativeElement?.querySelector?.('terminal-toolbar')
        const content = (bar?.querySelector(':scope > .content') ?? bar) as HTMLElement | null
        if (!content) {
            return
        }
        const chips = this.cfg?.enabled && this.isSsh(pane) ? this.chipsFor(pane) : null
        let box = content.querySelector<HTMLElement>(':scope > .tk-info')
        if (!chips?.list.length) {
            box?.remove()
            content.classList.remove('tk-has-info')
            return
        }
        if (!box) {
            box = document.createElement('span')
            box.className = 'tk-info'
            const el = box
            el.addEventListener('mouseenter', () => this.showTip(el))
            el.addEventListener('mouseleave', () => this.hideTip(el))
        }
        // 이름(우리 것과 원래 것) 바로 뒤에 둔다
        const names = Array.from(content.children).filter(e => e.tagName === 'STRONG')
        const after = names[names.length - 1]
        if (after && after.nextElementSibling !== box) {
            after.after(box)
        }
        // 칩 요소는 그대로 두고 글자·색만 바꾼다. 요소를 새로 만들면 마우스 아래 요소가 바뀌어 툴팁·호버가 끊긴다
        while (box.children.length > chips.list.length) {
            box.lastElementChild!.remove()
        }
        chips.list.forEach((c, n) => {
            let chip = box!.children[n] as HTMLElement | undefined
            if (!chip) {
                chip = document.createElement('span')
                const b = document.createElement('b')
                chip.append(b, document.createElement('span'))
                box!.append(chip)
            }
            const cls = 'tk-chip' + (c.cls ? ' ' + c.cls : '')
            if (chip.className !== cls) {
                chip.className = cls
            }
            const [b, v] = [chip.children[0] as HTMLElement, chip.children[1] as HTMLElement]
            const label = c.label ? c.label + ' ' : ''
            if (b.textContent !== label) {
                b.textContent = label
            }
            const value = shorten(c.value)
            if (v.textContent !== value) {
                v.textContent = value
            }
        })
        // 툴팁은 브라우저 title 대신 직접 띄운다 (title은 값이 바뀔 때마다 닫혔다 다시 열린다)
        this.tips.set(box, chips.tooltip)
        if (this.tipFor === box) {
            this.updateTip()
        }
        content.classList.add('tk-has-info')
        // 폭을 넘으면 끝을 흐리게 해서 잘렸다는 것을 보인다
        box.classList.toggle('tk-overflow', box.scrollWidth > box.clientWidth + 1)
    }

    // ------------------------------------------------------------------ 툴팁

    private tips = new WeakMap<HTMLElement, string>()
    private tipFor: HTMLElement | null = null
    private tipEl: HTMLElement | null = null

    private showTip (box: HTMLElement): void {
        this.tipFor = box
        if (!this.tipEl) {
            this.tipEl = document.createElement('div')
            this.tipEl.className = 'tk-info-tip'
            document.body.append(this.tipEl)
        }
        this.updateTip()
    }

    private hideTip (box: HTMLElement): void {
        if (this.tipFor === box) {
            this.tipFor = null
            this.tipEl?.remove()
            this.tipEl = null
        }
    }

    /** 열린 툴팁의 내용과 위치를 맞춘다. 닫지 않고 글자만 바꾸므로 깜빡이지 않는다 */
    private updateTip (): void {
        const box = this.tipFor
        const tip = this.tipEl
        if (!box || !tip) {
            return
        }
        if (!box.isConnected) {
            this.hideTip(box)
            return
        }
        const text = this.tips.get(box) ?? ''
        if (tip.textContent !== text) {
            tip.textContent = text
        }
        const r = box.getBoundingClientRect()
        const left = Math.max(4, Math.min(r.left, window.innerWidth - tip.offsetWidth - 4))
        tip.style.left = `${left}px`
        tip.style.top = `${r.bottom + 6}px`
    }

    private chipsFor (pane: any): { list: { label: string, value: string, cls: string }[], tooltip: string } {
        const list: { label: string, value: string, cls: string }[] = []
        const tip: string[] = []
        const life = this.trackLife(pane)
        const key = this.keyOf(pane)
        const now = Date.now()
        const down = life.closedAt !== null || this.connections.isDisconnected(pane)
        const e = key ? this.pool.get(key) : undefined
        const stalled = !down && e?.status === 'stalled'

        // 연결 상태와 유지 시간
        if (down) {
            const since = life.closedAt ?? now
            list.push({ label: '', value: t('info.disconnectedChip', { ago: duration(now - since) }), cls: 'tk-err tk-state' })
            tip.push(t('info.disconnectedTip', { time: clock(since) }) + (life.openedAt ? ` (${t('info.keptFor', { d: duration(since - life.openedAt) })})` : ''))
        } else if (stalled) {
            list.push({ label: '', value: t('info.noResponseChip', { d: duration(now - (e!.lastData || e!.startedAt)) }), cls: 'tk-err tk-state' })
            tip.push(t('info.noResponseTip'))
        }
        if (!down && this.cfg.showUptime !== false && life.openedAt) {
            list.push({ label: t('info.uptimeLabel'), value: duration(now - life.openedAt), cls: 'tk-uptime' })
            tip.push(t('info.uptimeTip', { d: duration(now - life.openedAt), time: clock(life.openedAt) }))
        }

        // 항목 결과 (끊겼거나 응답이 없으면 마지막 값을 흐리게)
        const stale = down || stalled
        const idx = this.itemIdxFor(pane)
        for (const i of idx) {
            const item = this.cfg.items[i]
            const r = e?.results.get(i)
            const value = r ? r.value : (e?.status === 'error' ? t('info.error') : '…')
            list.push({ label: item.label, value, cls: [r?.error || (!r && e?.status === 'error') ? 'tk-err' : '', stale ? 'tk-stale' : ''].filter(Boolean).join(' ') })
            tip.push(`${item.label}: ${r ? r.value : value}`)
        }
        if (e && idx.length) {
            if (e.status === 'error') {
                tip.push(t('info.errorTip', { msg: e.message }))
            }
            const sharing = this.app.tabs.flatMap(t => this.panesOf(t)).filter(p => this.keyOf(p) === key && p.session?.open).length
            tip.push((e.lastUpdate ? t('info.updated', { time: clock(e.lastUpdate) }) + ' · ' : '') + (sharing > 1 ? t('info.channelShared', { key: key!, count: sharing }) : t('info.channel', { key: key! })) + (e.channel ? '' : ' ' + t('info.idle')))
        }
        return { list, tooltip: tip.join('\n') }
    }
}

/** 여러 줄은 " · "로 합치고 길면 줄인다 */
function shorten (value: string): string {
    const one = value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).join(' · ')
    return one.length > CHIP_MAX ? one.slice(0, CHIP_MAX - 1) + '…' : one
}

export function duration (ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000))
    if (s < 60) {
        return t('time.seconds', { n: s })
    }
    const m = Math.floor(s / 60)
    if (m < 60) {
        return t('time.minutes', { n: m })
    }
    const h = Math.floor(m / 60)
    if (h < 24) {
        return t('time.hoursMinutes', { h, m: m % 60 })
    }
    return t('time.daysHours', { d: Math.floor(h / 24), h: h % 24 })
}

function clock (time: number): string {
    return new Date(time).toLocaleTimeString(intlLocale())
}

/**
 * 서버에서 계속 도는 스크립트: 회차마다 BEGIN → 항목별 결과 → END를 찍고 갱신 주기만큼 쉰다.
 * 명령은 heredoc으로 넘겨 따옴표를 건드리지 않고, 서버에 timeout이 있으면 항목마다 시간 제한을 건다.
 * 출력은 변수에 받아 종료 코드를 그대로 남긴다 (124 = 시간 초과).
 * 채널이 닫히면 출력이 실패해(SIGPIPE) 스스로 끝난다.
 */
function buildLoop (items: ServerInfoItem[], idx: number[], interval: number, timeout: number): string {
    const parts = [
        'export LC_ALL=C PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"',
        `if command -v timeout >/dev/null 2>&1; then __tk_t="timeout ${timeout}"; else __tk_t=""; fi`,
        'while :; do',
        `printf '\\n__TK_BEGIN__\\n' || exit 0`,
    ]
    items.forEach((item, n) => {
        const i = idx[n]
        const eof = `__TK_EOF_${i}__`
        parts.push(
            `printf '\\n__TK_ITEM_${i}__\\n'`,
            `__tk_out=$($__tk_t /bin/sh 2>&1 <<'${eof}'`,
            item.command,
            eof,
            ')',
            '__tk_code=$?',
            `printf '%s' "$__tk_out" | head -c ${OUTPUT_MAX}`,
            `printf '\\n__TK_CODE_${i}__%s\\n' "$__tk_code"`,
        )
    })
    parts.push(`printf '\\n__TK_END__\\n' || exit 0`, `sleep ${interval}`, 'done')
    return parts.join('\n')
}

function parseBlock (out: string, idx: number[], results: Map<number, ItemResult>): void {
    for (const i of idx) {
        const start = out.indexOf(`__TK_ITEM_${i}__`)
        const end = out.indexOf(`__TK_CODE_${i}__`)
        if (start < 0 || end < 0) {
            results.set(i, { value: t('info.noResult'), error: true })
            continue
        }
        const value = out.slice(start + `__TK_ITEM_${i}__`.length, end).trim()
        const code = parseInt(out.slice(end + `__TK_CODE_${i}__`.length), 10) || 0
        if (code === 124) {
            results.set(i, { value: t('info.timedOut'), error: true })
            continue
        }
        // 실패해도 출력이 있으면 보여 준다 (예: grep이 못 찾음). 출력이 없으면 종료 코드를 보인다
        results.set(i, { value: value || (code ? t('info.failed', { code }) : '-'), error: code !== 0 })
    }
}

/** 어떤 셸·따옴표 규칙에서도 깨지지 않도록 스크립트를 8진수 이스케이프로 넘겨 /bin/sh가 풀어 실행하게 한다 */
function wrap (script: string): string {
    const bytes = new TextEncoder().encode(script)
    const escaped = Array.from(bytes, b => '\\0' + b.toString(8).padStart(3, '0')).join('')
    return `/bin/sh -c 'eval "$(printf %b "${escaped}")"'`
}
