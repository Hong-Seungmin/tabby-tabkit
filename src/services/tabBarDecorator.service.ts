import { Injectable, NgZone } from '@angular/core'
import { Subject } from 'rxjs'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { OpenGroup } from '../models'
import { GROUP_STYLE } from '../style'
import { ConnectionWatchService } from './connectionWatch.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { RunningWatchService, TabRunInfo } from './runningWatch.service'
import { duration } from './serverInfo.service'
import { intlLocale, t } from '../i18n'

/** Tabby 탭바 DOM 선택자. Tabby 버전이 바뀌면 이 두 곳만 점검한다 */
const TABS_CONTAINER = 'app-root .tabs'
const TAB_HEADERS = 'app-root .tabs > tab-header'
/** 세로 탭바에서 이름표 높이 */
const VERTICAL_LABEL_HEIGHT = 20
/** 레이아웃이 애니메이션 중일 수 있어 바뀐 뒤 이 시간 동안 이름표 위치를 매 프레임 다시 맞춘다 */
const REPOSITION_MS = 600

export interface LabelPointerDown {
    groupId: string
    event: MouseEvent
}

/**
 * 그룹 표시 (F11).
 * - 탭(tab-header)에는 class·CSS 변수만 단다 (그룹 색, 이름표 자리, 접힘).
 * - 그룹 이름표는 탭바 위 별도 레이어에 그려 탭과 분리한다. 이름표가 그룹 전체를 대표한다.
 *   누르면 labelPointerDown$로 알리고, 클릭(접기/펼치기)·끌기(그룹 이동)는 GroupLabelDragService가 처리한다.
 */
@Injectable({ providedIn: 'root' })
export class TabBarDecorator {
    readonly labelPointerDown$ = new Subject<LabelPointerDown>()
    private queued = false
    private installed = false
    private overlay: HTMLElement | null = null
    private labels = new Map<string, HTMLElement>()
    private repositionUntil = 0
    private repositionLoop = false
    /** 그룹 이동 미리보기 중에는 위치 재계산을 멈춘다 (미리보기 transform과 충돌하지 않도록) */
    frozen = false
    /** Tabby 기본 탭 드래그 중 */
    private tabDragging = false

    constructor (
        private app: AppService,
        private config: ConfigService,
        private runtime: GroupRuntimeService,
        private connections: ConnectionWatchService,
        private running: RunningWatchService,
        private zone: NgZone,
    ) { }

    get vertical (): boolean {
        const loc = this.config.store.appearance?.tabsLocation
        return loc === 'left' || loc === 'right'
    }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        this.connections.changed$.subscribe(() => this.queue())
        this.running.changed$.subscribe(() => this.queue())
        this.running.tick$.subscribe(() => this.updateElapsed())
        const style = document.createElement('style')
        style.id = 'tabkit-style'
        style.textContent = GROUP_STYLE
        document.head.appendChild(style)
        this.overlay = document.createElement('div')
        this.overlay.id = 'tabkit-overlay'
        document.body.appendChild(this.overlay)

        this.runtime.changed$.subscribe(() => this.queue())
        this.app.tabsChanged$.subscribe(() => this.queue())
        // 접힌 그룹의 탭이 (단축키 등으로) 활성화되면 그룹을 펼친다
        this.app.activeTabChange$.subscribe(tab => {
            if (tab && this.runtime.isInCollapsedGroup(tab)) {
                this.runtime.setCollapsed(this.runtime.groupIdOf(tab)!, false)
            }
            this.queue()
        })
        // DOM 감시·그리기는 모두 Angular 영역 밖에서 한다.
        // 영역 안의 MutationObserver 콜백은 매번 Angular 변경 감지를 일으키고, 그 끝(onStable)에서
        // ng-bootstrap 팝업(툴팁·드롭다운)이 위치를 다시 잡으며 class를 바꾼다. 팝업이 탭바 안에 있으면
        // 그 class 변경이 다시 감시에 걸려 끝없이 반복돼 Tabby가 멈췄다 (0.4.4에서 수정).
        this.zone.runOutsideAngular(() => {
            // Tabby 기본 탭 드래그 중에는 탭들이 transform으로 움직인다. 이름표가 위치를 알려 주도록 매 프레임 따라가게 한다
        this.app.tabDragActive$.subscribe(tab => {
            this.tabDragging = !!tab
            if (tab) {
                this.followDrag()
            } else {
                this.queue()
            }
        })
        window.addEventListener('resize', () => this.queue())
            document.addEventListener('scroll', () => this.reposition(), true)

            const observer = new MutationObserver(() => this.queue())
            const attach = () => {
                const el = document.querySelector(TABS_CONTAINER)
                if (el) {
                    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] })
                    new ResizeObserver(() => this.queue()).observe(el)
                    this.queue()
                } else {
                    setTimeout(attach, 500)
                }
            }
            attach()
        })
    }

    queue (): void {
        if (this.queued) {
            return
        }
        this.queued = true
        this.zone.runOutsideAngular(() => requestAnimationFrame(() => {
            this.queued = false
            this.decorate()
        }))
    }

    /** 탭바의 tab-header 목록. 애니메이션으로 사라지는 중인 요소를 빼고, app.tabs와 개수가 맞을 때만 돌려준다 */
    headers (): HTMLElement[] | null {
        const headers = Array.from(document.querySelectorAll<HTMLElement>(TAB_HEADERS))
            .filter(h => !h.classList.contains('ng-animating'))
        return headers.length === this.app.tabs.length ? headers : null
    }

    headerOf (tab: BaseTabComponent): HTMLElement | null {
        const headers = this.headers()
        const i = this.app.tabs.indexOf(tab)
        return headers && i >= 0 ? headers[i] : null
    }

    labelOf (groupId: string): HTMLElement | null {
        return this.labels.get(groupId) ?? null
    }

    private decorate (): void {
        if (this.frozen) {
            return
        }
        const headers = this.headers()
        const tabs = this.app.tabs
        if (!headers) {
            this.zone.runOutsideAngular(() => setTimeout(() => this.queue(), 150))
            return
        }
        const container = document.querySelector<HTMLElement>(TABS_CONTAINER)
        if (container) {
            setClass(container, 'tk-vertical', this.vertical)
        }
        const starts = new Map<string, HTMLElement>()
        headers.forEach((el, i) => {
            const tab = tabs[i]
            const gid = this.runtime.groupIdOf(tab)
            const group = gid ? this.runtime.groups.get(gid) : null
            const prev = i > 0 ? this.runtime.groupIdOf(tabs[i - 1]) : undefined
            const next = i < tabs.length - 1 ? this.runtime.groupIdOf(tabs[i + 1]) : undefined
            const isStart = !!group && prev !== gid
            setClass(el, 'tg-in-group', !!group)
            setClass(el, 'tg-group-start', isStart)
            setClass(el, 'tg-group-end', !!group && next !== gid)
            setClass(el, 'tg-hidden', !!group?.collapsed && !isStart)
            setClass(el, 'tg-collapsed-head', !!group?.collapsed && isStart)
            const run = this.running.stateOf(tab)
            setClass(el, 'tk-running', run?.state === 'running')
            setClass(el, 'tk-waiting', run?.state === 'waiting')
            setClass(el, 'tk-done', run?.state === 'done')
            this.setElapsed(el, run)
            const name = tab.customTitle || tab.title
            setTitle(el, group || run ? [group ? `[${group.name}] ${name}` : name, run ? runTip(run) : ''].filter(x => x).join('\n') : null)
            if (group) {
                setStyleVar(el, '--tg-color', group.color)
            } else {
                if (el.style.getPropertyValue('--tg-color')) {
                    el.style.removeProperty('--tg-color')
                }
            }
            if (isStart) {
                starts.set(gid!, el)
            }
        })
        // 이름표 만들기·갱신·지우기
        for (const [gid, label] of [...this.labels]) {
            if (!starts.has(gid)) {
                label.remove()
                this.labels.delete(gid)
            }
        }
        for (const [gid, head] of starts) {
            const group = this.runtime.groups.get(gid)!
            const label = this.labels.get(gid) ?? this.createLabel(gid)
            this.updateLabel(label, group)
            if (this.vertical) {
                setStyleVar(head, '--tg-label-h', `${VERTICAL_LABEL_HEIGHT}px`)
            } else {
                setStyleVar(head, '--tg-label-w', `${label.offsetWidth}px`)
            }
        }
        // 지금 위치를 맞추고, 레이아웃 애니메이션이 끝날 때까지 몇 프레임 더 맞춘다
        this.repositionUntil = performance.now() + REPOSITION_MS
        this.reposition()
        this.startRepositionLoop()
    }

    /** 걸린 시간만 갱신한다. data 속성은 탭바 감시(class, style) 대상이 아니라 다시 그리기를 부르지 않는다 */
    private updateElapsed (): void {
        const headers = this.headers()
        if (!headers || this.frozen) {
            return
        }
        let changed = false
        headers.forEach((el, i) => {
            changed = this.setElapsed(el, this.running.stateOf(this.app.tabs[i])) || changed
        })
        if (changed) {
            // 탭 너비가 이름 길이를 따르는 설정이면 이름표 자리도 움직인다
            this.reposition()
        }
    }

    private setElapsed (el: HTMLElement, run: TabRunInfo | null): boolean {
        const text = run && this.running.cfg.showElapsed ? `(${shortDuration(run.took ?? Date.now() - run.at)})` : ''
        const before = el.dataset.tkElapsed ?? ''
        if (text) {
            // 붙여 본 뒤 이름이 충분히 남는지 잰다. 화면에 그려지기 전이라 깜빡이지 않는다
            if (before !== text) {
                el.dataset.tkElapsed = text
            }
            if (hasRoomForName(el)) {
                return before !== text
            }
        }
        if (el.dataset.tkElapsed !== undefined) {
            delete el.dataset.tkElapsed
        }
        return before !== ''
    }

    private startRepositionLoop (): void {
        if (this.repositionLoop) {
            return
        }
        this.repositionLoop = true
        const step = () => {
            if (performance.now() > this.repositionUntil) {
                this.repositionLoop = false
                return
            }
            this.reposition()
            requestAnimationFrame(step)
        }
        this.zone.runOutsideAngular(() => requestAnimationFrame(step))
    }

    /** 탭 드래그가 끝날 때까지 매 프레임 이름표 위치를 맞춘다 */
    private followDrag (): void {
        const step = () => {
            if (!this.tabDragging) {
                return
            }
            this.reposition()
            requestAnimationFrame(step)
        }
        this.zone.runOutsideAngular(() => requestAnimationFrame(step))
    }

    /** 이름표를 그룹 첫 탭 앞의 빈 자리에 맞춘다 (접힌 그룹은 이름표 크기로 남은 첫 탭 자리에) */
    reposition (): void {
        if (this.frozen) {
            return
        }
        const headers = this.headers()
        if (!headers) {
            return
        }
        const tabs = this.app.tabs
        for (const [gid, label] of this.labels) {
            const i = tabs.findIndex(t => this.runtime.groupIdOf(t) === gid)
            const head = i >= 0 ? headers[i] : null
            if (!head) {
                continue
            }
            const r = head.getBoundingClientRect()
            if (r.width === 0 && r.height === 0 && !head.classList.contains('tg-collapsed-head')) {
                label.style.display = 'none'
                continue
            }
            label.style.display = ''
            const collapsed = head.classList.contains('tg-collapsed-head')
            if (this.vertical) {
                const container = document.querySelector<HTMLElement>(TABS_CONTAINER)!.getBoundingClientRect()
                place(label, container.left + 4, collapsed ? r.top : r.top - VERTICAL_LABEL_HEIGHT, container.width - 8, VERTICAL_LABEL_HEIGHT)
            } else {
                place(label, collapsed ? r.left : r.left - label.offsetWidth, r.top, null, r.height || head.parentElement!.getBoundingClientRect().height)
            }
        }
    }

    private createLabel (groupId: string): HTMLElement {
        const label = document.createElement('div')
        label.className = 'tk-label'
        label.dataset.groupId = groupId
        label.addEventListener('mousedown', event => {
            if (event.button !== 0) {
                return
            }
            event.preventDefault()
            event.stopPropagation()
            this.zone.run(() => this.labelPointerDown$.next({ groupId, event }))
        })
        // 이름표 우클릭: 그 그룹 첫 탭의 우클릭 메뉴와 같은 메뉴를 쓰도록 첫 탭 머리에 이벤트를 넘긴다
        label.addEventListener('contextmenu', event => {
            event.preventDefault()
            const tab = this.app.tabs.find(t => this.runtime.groupIdOf(t) === groupId)
            const head = tab ? this.headerOf(tab) : null
            head?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: event.clientX, clientY: event.clientY }))
        })
        this.overlay!.appendChild(label)
        this.labels.set(groupId, label)
        return label
    }

    private updateLabel (label: HTMLElement, group: OpenGroup): void {
        const count = this.runtime.groupMembers(group.instanceId).length
        const arrow = group.collapsed ? '▸' : '▾'
        const text = group.collapsed ? `${group.name} (${count})` : group.name
        const dead = this.connections.countFor(group.instanceId)
        // 접힌 그룹은 탭이 안 보이므로 이름표가 대신 알린다. 입력 대기 > 실행 중 > 완료 순으로 하나만 보인다
        const states = group.collapsed ? this.runtime.groupMembers(group.instanceId).map(m => this.running.stateOf(m)?.state) : []
        const run = states.includes('waiting') ? 'waiting' : states.includes('running') ? 'running' : states.includes('done') ? 'done' : ''
        const key = `${arrow}${text}|${dead}|${run}`
        if (label.dataset.text !== key) {
            label.dataset.text = key
            label.textContent = ''
            const a = document.createElement('span')
            a.className = 'tk-arrow'
            a.textContent = arrow
            label.append(a)
            if (run) {
                const r = document.createElement('span')
                r.className = `tk-run tk-run-${run}`
                label.append(r)
            }
            label.append(document.createTextNode(text))
            if (dead) {
                const b = document.createElement('span')
                b.className = 'tk-dead'
                b.textContent = `⚠${dead}`
                label.append(b)
            }
        }
        setStyleVar(label, '--tg-color', group.color)
        setClass(label, 'tk-collapsed', !!group.collapsed)
        const deadTip = dead ? ` (${t('label.deadTip', { count: dead })})` : ''
        const tip = t('label.tip', { name: group.name, dead: deadTip, action: group.collapsed ? t('label.expand') : t('label.collapse') })
        const full = run ? `${tip}\n${t(run === 'waiting' ? 'run.groupWaiting' : run === 'running' ? 'run.groupRunning' : 'run.groupDone')}` : tip
        if (label.title !== full) {
            label.title = full
        }
    }
}

function place (el: HTMLElement, left: number, top: number, width: number | null, height: number): void {
    const s = el.style
    const l = `${Math.round(left)}px`, t = `${Math.round(top)}px`, h = `${Math.round(height)}px`
    if (s.left !== l) {
        s.left = l
    }
    if (s.top !== t) {
        s.top = t
    }
    if (s.height !== h) {
        s.height = h
    }
    const w = width === null ? '' : `${Math.round(width)}px`
    if (s.width !== w) {
        s.width = w
    }
}

function runTip (run: TabRunInfo): string {
    const time = new Date(run.at).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' })
    if (run.state === 'waiting') {
        return t('run.waitingTip', { time })
    }
    return run.state === 'running' ? t('run.runningTip', { time }) : t('run.doneTip', { time, d: duration(run.took ?? 0) })
}

/** 이름이 이만큼은 보여야 시간을 붙인다 */
const MIN_NAME_PX = 60

/** 좁은 탭에서 시간 때문에 어느 탭인지 알 수 없게 되지 않도록 한다 */
function hasRoomForName (el: HTMLElement): boolean {
    const name = el.querySelector('.name')
    if (!name) {
        return false
    }
    const range = document.createRange()
    range.selectNodeContents(name)
    return name.getBoundingClientRect().width + 1 >= Math.min(range.getBoundingClientRect().width, MIN_NAME_PX)
}

/** 언어와 상관없이 짧게: 45s, 3m, 1h5m */
function shortDuration (ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000))
    if (s < 60) {
        return `${s}s`
    }
    const m = Math.floor(s / 60)
    if (m < 60) {
        return `${m}m`
    }
    return m % 60 ? `${Math.floor(m / 60)}h${m % 60}m` : `${m / 60}h`
}

/** TabKit이 단 툴팁만 바꾸고 지운다 */
function setTitle (el: HTMLElement, title: string | null): void {
    if (title === null) {
        if (el.dataset.tkTitle) {
            delete el.dataset.tkTitle
            el.removeAttribute('title')
        }
    } else if (el.getAttribute('title') !== title) {
        el.dataset.tkTitle = '1'
        el.setAttribute('title', title)
    }
}

/** 값이 같으면 DOM을 건드리지 않는다 (MutationObserver가 다시 깨어나지 않도록) */
function setClass (el: HTMLElement, name: string, on: boolean): void {
    if (el.classList.contains(name) !== on) {
        el.classList.toggle(name, on)
    }
}

function setStyleVar (el: HTMLElement, name: string, value: string): void {
    if (el.style.getPropertyValue(name) !== value) {
        el.style.setProperty(name, value)
    }
}
