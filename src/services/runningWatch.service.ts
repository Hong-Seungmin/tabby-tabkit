import { Injectable, NgZone } from '@angular/core'
import { Subject, Subscription } from 'rxjs'
import { AppService, BaseTabComponent, ConfigService, HostWindowService } from 'tabby-core'
import { t } from '../i18n'
import { RunStateConfig } from '../models'
import { ConnectionWatchService } from './connectionWatch.service'
import { TabKitLogService } from './log.service'
import { duration } from './serverInfo.service'

const TICK_MS = 500
/** 이보다 짧게 끝난 명령은 표시하지 않는다 (빈 Enter, ls 등에 깜빡이지 않도록) */
const SHOW_AFTER_MS = 1000
/** 프롬프트로 보이는 줄에서 이만큼 조용하면 입력을 기다리는 것으로 본다 */
const PROMPT_QUIET_MS = 700
/** 셸 신호로 실행 중임을 아는 동안에는 프롬프트 모양만으로 끝났다고 보는 데 더 신중하게 */
const PROMPT_QUIET_SIGNAL_MS = 1500
/** 프롬프트를 알 수 없는 셸: 출력이 이만큼 멈추면 표시를 뗀다 */
const SILENCE_MS = 3000

export type TabRunState = 'running' | 'done'

export interface TabRunInfo {
    state: TabRunState
    /** running: 시작 시각, done: 끝난 시각 */
    at: number
    /** done: 걸린 시간 (ms) */
    took?: number
}

/**
 * 지금 실행 중으로 보는 근거.
 * - signal: 셸이 보낸 신호 (붙여넣기 모드 끔, OSC 133/633 C)
 * - prompt: Enter 이후. 프롬프트가 다시 나오면 끝
 * - silence: Enter 이후. 프롬프트를 본 적이 없어 출력이 멈추면 표시만 뗀다 (완료로 보지 않는다)
 */
type Basis = 'signal' | 'prompt' | 'silence'

interface PaneState {
    pane: any
    frontend: any
    disposers: (() => void)[]
    basis: Basis | null
    /** OSC 9;4로 프로그램이 직접 알린 진행 중 상태 */
    progress: boolean
    bracketed: boolean
    sawPrompt: boolean
    /** 실행 중으로 보기 시작한 시각 (표시 대상이 아니면 null) */
    since: number | null
    lastOutput: number
}

/**
 * 탭의 명령 실행 상태 감시.
 * 서버가 이미 보내는 출력과 사용자의 Enter만 읽는다. 터미널·서버에 아무것도 보내지 않고 셸 설정도 바꾸지 않는다.
 * bash(5.1+)·zsh·fish는 입력을 받을 때 붙여넣기 모드를 켜고(ESC[?2004h) 명령을 실행할 때 끈다(ESC[?2004l).
 * 모두 Angular 영역 밖에서 돈다. 자세한 근거: docs/PLAN-running-indicator.md
 */
@Injectable({ providedIn: 'root' })
export class RunningWatchService {
    /** 탭 상태가 바뀌면 알린다 */
    readonly changed$ = new Subject<void>()
    private installed = false
    private panes = new Map<any, PaneState>()
    private done = new Map<BaseTabComponent, { at: number, took: number }>()
    private lastKey = ''

    constructor (
        private app: AppService,
        private config: ConfigService,
        private connections: ConnectionWatchService,
        private hostWindow: HostWindowService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.app.activeTabChange$.subscribe(tab => {
            if (tab) {
                this.done.delete(tab)
            }
            this.emit()
        })
        this.zone.runOutsideAngular(() => setInterval(() => this.tick(), TICK_MS))
    }

    get cfg (): RunStateConfig {
        return this.config.store.tabkit.runState
    }

    /** 탭에 보일 상태. 보고 있는 탭과 설정에서 끈 상태는 null */
    stateOf (tab: BaseTabComponent): TabRunInfo | null {
        if (tab === this.app.activeTab) {
            return null
        }
        const since = this.runningSince(tab)
        if (since !== null) {
            return this.cfg.showRunning ? { state: 'running', at: since } : null
        }
        const d = this.done.get(tab)
        return d && this.cfg.showDone ? { state: 'done', ...d } : null
    }

    /** 표시할 만큼(1초) 실행 중인 가장 이른 시작 시각 */
    runningSince (tab: BaseTabComponent): number | null {
        const now = Date.now()
        const starts = this.connections.panesOf(tab)
            .map(p => this.panes.get(p)?.since ?? null)
            .filter((s): s is number => s !== null && now - s >= SHOW_AFTER_MS)
        return starts.length ? Math.min(...starts) : null
    }

    private get enabled (): boolean {
        const c = this.cfg
        return !!(c.showRunning || c.showDone || c.notify)
    }

    private tick (): void {
        if (!this.enabled) {
            for (const st of [...this.panes.values()]) {
                this.detach(st)
            }
            this.done.clear()
            this.emit()
            return
        }
        const live = new Set<any>()
        for (const tab of this.app.tabs) {
            for (const pane of this.connections.panesOf(tab)) {
                const xterm = pane.frontend?.xterm
                if (!xterm?.parser || !('session' in pane)) {
                    continue
                }
                live.add(pane)
                if (this.panes.get(pane)?.frontend !== pane.frontend) {
                    this.attach(pane)
                }
            }
        }
        for (const st of [...this.panes.values()]) {
            if (live.has(st.pane)) {
                this.check(st)
            } else {
                this.detach(st)
            }
        }
        for (const tab of [...this.done.keys()]) {
            if (!this.app.tabs.includes(tab)) {
                this.done.delete(tab)
            }
        }
        this.emit()
    }

    private attach (pane: any): void {
        const old = this.panes.get(pane)
        if (old) {
            this.detach(old)
        }
        const xterm = pane.frontend.xterm
        const st: PaneState = {
            pane,
            frontend: pane.frontend,
            disposers: [],
            basis: null,
            progress: false,
            bracketed: !!xterm.modes?.bracketedPasteMode,
            sawPrompt: false,
            since: null,
            lastOutput: Date.now(),
        }
        this.panes.set(pane, st)
        // 아래 처리기는 모두 false를 돌려줘 Tabby·다른 플러그인의 처리를 막지 않는다
        const keep = (d: { dispose: () => void }) => st.disposers.push(() => d.dispose())
        const has2004 = (params: (number | number[])[]) => params.includes(2004)
        keep(xterm.parser.registerCsiHandler({ prefix: '?', final: 'h' }, (p: any) => {
            if (has2004(p)) {
                st.bracketed = true
                // vim·tmux도 켠다. 전체 화면 프로그램이 켠 것은 프롬프트가 아니다
                if (!this.alternate(st)) {
                    this.stop(st, Date.now())
                }
            }
            return false
        }))
        keep(xterm.parser.registerCsiHandler({ prefix: '?', final: 'l' }, (p: any) => {
            if (has2004(p) && st.bracketed) {
                st.bracketed = false
                if (!this.alternate(st)) {
                    this.start(st, 'signal')
                }
            }
            return false
        }))
        const shellIntegration = (data: string) => {
            const mark = data[0]
            if (mark === 'C') {
                this.start(st, 'signal')
            } else if (mark === 'A' || mark === 'B' || mark === 'D') {
                this.stop(st, Date.now())
            }
            return false
        }
        keep(xterm.parser.registerOscHandler(133, shellIntegration))
        keep(xterm.parser.registerOscHandler(633, shellIntegration))
        keep(xterm.parser.registerOscHandler(9, (data: string) => {
            const m = /^4;(\d)/.exec(data)
            if (m) {
                // 1: 진행률, 3: 진행 중(비율 모름). 0: 끝, 2: 오류, 4: 일시정지
                st.progress = m[1] === '1' || m[1] === '3'
                this.refresh(st, Date.now())
            }
            return false
        }))
        keep(xterm.onWriteParsed(() => { st.lastOutput = Date.now() }))
        const subs = new Subscription()
        subs.add(pane.frontend.input$?.subscribe((data: any) => {
            // 셸이 뜨자마자 입력해도 프롬프트를 알 수 있도록, 화면에 글자가 찍히기 전에 확인한다
            if (!st.bracketed && !this.alternate(st) && this.atPrompt(st)) {
                st.sawPrompt = true
                // 앞 명령이 끝난 것을 주기 확인이 보기 전에 다음 명령을 넣는 경우
                this.promptReturned(st)
            }
            if (data?.toString().includes('\r')) {
                this.onEnter(st)
            }
        }))
        subs.add(pane.sessionChanged$?.subscribe(() => this.reset(st)))
        st.disposers.push(() => subs.unsubscribe())
    }

    private detach (st: PaneState): void {
        for (const d of st.disposers) {
            try {
                d()
            } catch { /* 이미 닫힌 터미널 */ }
        }
        this.panes.delete(st.pane)
    }

    /** 연결이 끊기거나 바뀌면 처음부터 다시 본다. 끊긴 것은 완료가 아니다 */
    private reset (st: PaneState): void {
        st.basis = null
        st.progress = false
        st.bracketed = false
        st.sawPrompt = false
        st.since = null
    }

    private alternate (st: PaneState): boolean {
        return st.frontend.xterm.buffer.active.type === 'alternate'
    }

    private start (st: PaneState, basis: Basis): void {
        // 셸이 직접 알린 신호가 Enter로 짐작한 것보다 정확하다
        st.basis = basis === 'signal' ? basis : st.basis ?? basis
        this.refresh(st, Date.now())
    }

    private stop (st: PaneState, end: number): void {
        st.basis = null
        st.progress = false
        this.refresh(st, end)
    }

    private onEnter (st: PaneState): void {
        // 셸이 신호를 보내는 프롬프트에서는 곧 신호가 온다
        if (st.basis || st.bracketed || this.alternate(st)) {
            return
        }
        this.start(st, st.sawPrompt ? 'prompt' : 'silence')
    }

    /** 신호가 없는 부분을 주기적으로 확인한다 */
    private check (st: PaneState): void {
        if (!st.pane.session?.open) {
            this.reset(st)
            return
        }
        if (st.bracketed || this.alternate(st)) {
            this.refresh(st, Date.now())
            return
        }
        const quiet = Date.now() - st.lastOutput
        if (quiet >= (st.basis === 'signal' ? PROMPT_QUIET_SIGNAL_MS : PROMPT_QUIET_MS) && this.atPrompt(st)) {
            st.sawPrompt = true
            this.promptReturned(st)
        } else if (st.basis === 'silence' && quiet >= SILENCE_MS && Date.now() - (st.since ?? 0) >= SILENCE_MS) {
            // 짐작만 거둔다. 프로그램이 직접 알린 진행 상태(progress)는 그대로 둔다
            st.basis = null
            this.refresh(st, st.lastOutput, false)
        }
        this.refresh(st, Date.now())
    }

    /** 프롬프트가 보일 때: 시작한 뒤 나온 출력이 있으면 새 프롬프트이므로 명령이 끝난 것이다 */
    private promptReturned (st: PaneState): void {
        if (st.since !== null && st.lastOutput > st.since) {
            this.stop(st, st.lastOutput)
        }
    }

    /** 커서 바로 앞이 프롬프트 모양으로 끝나는지 (root@host:~#, C:\>, mysql>, >>> 등) */
    private atPrompt (st: PaneState): boolean {
        const b = st.frontend.xterm.buffer.active
        const line = b.getLine(b.baseY + b.cursorY)?.translateToString(false, 0, b.cursorX) ?? ''
        // "45%" 같은 진행률과 "#####" 같은 진행 막대는 프롬프트가 아니다
        return /[$#%>❯➜»λ] ?$/.test(line) && !/(\d%|##) ?$/.test(line)
    }

    private refresh (st: PaneState, end: number, certain = true): void {
        const alt = this.alternate(st)
        const running = (st.basis !== null || st.progress) && !alt
        if (running) {
            st.since ??= Date.now()
        } else if (st.since !== null) {
            const took = end - st.since
            st.since = null
            // 전체 화면 프로그램으로 들어간 것은 끝난 것이 아니다
            if (!alt && certain && took >= SHOW_AFTER_MS) {
                this.finished(st, took)
            }
            this.emit()
        }
    }

    private finished (st: PaneState, took: number): void {
        const tab = this.app.tabs.find(x => this.connections.panesOf(x).includes(st.pane))
        if (!tab || !this.enabled) {
            return
        }
        const active = tab === this.app.activeTab
        if (!active) {
            this.done.set(tab, { at: Date.now(), took: Math.round(took / 1000) * 1000 })
        }
        const watching = active && document.hasFocus()
        if (this.cfg.notify && !watching && took >= Math.max(1, Number(this.cfg.notifyMinSeconds) || 1) * 1000) {
            this.notify(tab, took)
        }
        this.logger.log('command-finished', { tab: tab.customTitle || tab.title, seconds: Math.round(took / 1000), active })
    }

    private notify (tab: BaseTabComponent, took: number): void {
        const n = new Notification(t('run.notifyTitle'), {
            body: t('run.notifyBody', { tab: tab.customTitle || tab.title, d: duration(Math.round(took / 1000) * 1000) }),
            silent: !this.cfg.notifySound,
        })
        n.addEventListener('click', () => this.zone.run(() => {
            if (this.app.tabs.includes(tab)) {
                this.hostWindow.bringToFront()
                this.app.selectTab(tab)
            }
        }))
    }

    /** 보이는 상태가 실제로 바뀐 때만 알린다 */
    private emit (): void {
        const key = this.app.tabs.map(x => {
            const s = this.stateOf(x)
            return s ? s.state + s.at : '-'
        }).join('|')
        if (key !== this.lastKey) {
            this.lastKey = key
            this.changed$.next()
        }
    }
}
