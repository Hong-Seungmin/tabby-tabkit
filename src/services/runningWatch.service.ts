import { Injectable, NgZone } from '@angular/core'
import { Subject, Subscription } from 'rxjs'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { RunStateConfig } from '../models'
import { ConnectionWatchService } from './connectionWatch.service'
import { NotifierService } from './notifier.service'
import { TabKitLogService } from './log.service'
import { TabNotifyService } from './tabNotify.service'

const TICK_MS = 500
/** 이보다 짧게 끝난 명령은 표시하지 않는다 (빈 Enter, ls 등에 깜빡이지 않도록) */
const SHOW_AFTER_MS = 1000
/** 프롬프트로 보이는 줄에서 이만큼 조용하면 입력을 기다리는 것으로 본다 */
const PROMPT_QUIET_MS = 700
/** 셸 신호로 실행 중임을 아는 동안에는 프롬프트 모양만으로 끝났다고 보는 데 더 신중하게 */
const PROMPT_QUIET_SIGNAL_MS = 1500
/** 프롬프트를 알 수 없는 셸: 출력이 이만큼 멈추면 표시를 뗀다 */
const SILENCE_MS = 3000
/** 질문으로 보이는 줄에서 이만큼 조용하면 입력을 기다리는 것으로 본다 */
const QUESTION_QUIET_MS = 1500

/** 키 하나로 넘어가는 질문 */
const ANY_KEY = [
    /\b(press|hit)\b.{0,20}\b(key|enter|return)\b.*$/i,
    /아무 키나.*$/,
    /--\s?more\s?--.*$/i,
]

/** 명령이 입력을 기다리며 멈춘 줄. 커서가 그 줄 끝에 있을 때만 본다 (지나간 로그에 걸리지 않도록) */
const QUESTIONS = [
    // [Y/n], (yes/no), (yes/no/[fingerprint])? , [y/N]:
    /[[(]\s*y(es)?\s*\/\s*n(o)?\b[^\n]{0,40}[\])]\s*[?:]?\s*$/i,
    // Password: , [sudo] password for user: , Enter passphrase for key '...':
    /(password|passphrase|passwd|passcode|verification code|암호|비밀번호|パスワード|密码|密碼|mot de passe|passwort|kennwort|contraseña|senha|пароль)[^:：]*[:：]\s*$/i,
    // Enter a value: , 선택:
    /\b(enter|input|select|choose|type)\b[^:：]*[:：]\s*$/i,
    /(입력|선택)[^:：]*[:：]\s*$/,
    /[?？]\s*$/,
    ...ANY_KEY,
]

export type TabRunState = 'running' | 'waiting' | 'done'

export interface TabRunInfo {
    state: TabRunState
    /** running·waiting: 시작 시각, done: 끝난 시각 */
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
    /** 답을 기다리는 질문이 있는 줄. 없으면 빈 문자열 */
    question: string
    /** 질문이 나온 뒤 글자를 쳤다 (아직 Enter 전) */
    typed: boolean
    /** 마지막으로 답한 줄 */
    answered: { line: string, marker: { line: number, dispose: () => void } | undefined } | null
    lastInput: number
    /** 실행 중으로 보기 시작한 시각 (표시 대상이 아니면 null) */
    since: number | null
    lastOutput: number
    /** 받은 출력 묶음 수와, 실행을 시작할 때의 값. 시각은 같은 밀리초에 겹칠 수 있어 순서로 비교한다 */
    outputs: number
    outputsAtStart: number
    cursorAtStart: string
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
    /** 표시 중인 탭이 있는 동안 주기적으로 알린다 (걸린 시간 갱신) */
    readonly tick$ = new Subject<void>()
    private installed = false
    private panes = new Map<any, PaneState>()
    private done = new Map<BaseTabComponent, { at: number, took: number }>()
    private lastKey = ''

    constructor (
        private app: AppService,
        private config: ConfigService,
        private connections: ConnectionWatchService,
        private notifier: NotifierService,
        private tabNotify: TabNotifyService,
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
            if (this.cfg.showWaiting && this.connections.panesOf(tab).some(p => this.panes.get(p)?.question)) {
                return { state: 'waiting', at: since }
            }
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

    /** 닫기 전에 확인할 탭인지. 셸이 직접 알린 명령은 표시되기 전(1초 이내)이라도 실행 중으로 본다 */
    isBusy (tab: BaseTabComponent): boolean {
        return this.runningSince(tab) !== null || this.connections.panesOf(tab).some(p => {
            const st = this.panes.get(p)
            return !!st && st.since !== null && st.basis === 'signal'
        })
    }

    private get enabled (): boolean {
        const c = this.cfg
        return !!(c.showRunning || c.showWaiting || c.showDone || c.notify || c.confirmClose) ||
            this.app.tabs.some(x => this.tabNotify.isOn(x))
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
        if (this.app.tabs.some(x => this.stateOf(x))) {
            this.tick$.next()
        }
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
            question: '',
            typed: false,
            answered: null,
            lastInput: 0,
            since: null,
            lastOutput: Date.now(),
            outputs: 0,
            outputsAtStart: 0,
            cursorAtStart: '',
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
                    this.start(st, 'signal', true)
                }
            }
            return false
        }))
        const shellIntegration = (data: string) => {
            const mark = data[0]
            if (mark === 'C') {
                this.start(st, 'signal', true)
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
                this.refresh(st, Date.now(), true, true)
            }
            return false
        }))
        keep(xterm.onWriteParsed(() => {
            st.lastOutput = Date.now()
            st.outputs++
        }))
        const subs = new Subscription()
        subs.add(pane.frontend.input$?.subscribe((data: any) => {
            // 셸이 뜨자마자 입력해도 프롬프트를 알 수 있도록, 화면에 글자가 찍히기 전에 확인한다
            if (!st.bracketed && !this.alternate(st) && this.atPrompt(st)) {
                st.sawPrompt = true
                // 앞 명령이 끝난 것을 주기 확인이 보기 전에 다음 명령을 넣는 경우
                this.promptReturned(st)
            }
            const text: string = data?.toString() ?? ''
            // 터미널이 스스로 보내는 응답(ESC로 시작)은 답이 아니다
            if (text && !text.startsWith('\x1b')) {
                st.lastInput = Date.now()
                // '아무 키나 누르세요'는 Enter가 없어도 답이다. Ctrl+C도 끝낸다
                if (/[\r\x03]/.test(text) || ANY_KEY.some(q => q.test(st.question))) {
                    this.markAnswered(st)
                } else {
                    st.typed = true
                }
            }
            if (text.includes('\r')) {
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
        st.question = ''
        st.since = null
    }

    private alternate (st: PaneState): boolean {
        return st.frontend.xterm.buffer.active.type === 'alternate'
    }

    /** parsing: 터미널이 받은 내용을 처리하는 중 (신호로 시작) */
    private start (st: PaneState, basis: Basis, parsing = false): void {
        // 셸이 직접 알린 신호가 Enter로 짐작한 것보다 정확하다
        st.basis = basis === 'signal' ? basis : st.basis ?? basis
        this.refresh(st, Date.now(), true, parsing)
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
            st.question = ''
            this.refresh(st, Date.now())
            return
        }
        const quiet = Date.now() - st.lastOutput
        if (quiet >= (st.basis === 'signal' ? PROMPT_QUIET_SIGNAL_MS : PROMPT_QUIET_MS) && this.atPrompt(st)) {
            st.sawPrompt = true
            this.promptReturned(st)
        } else if (this.checkQuestion(st, quiet)) {
            // 답을 기다리는 동안은 조용해도 끝난 것이 아니다
        } else if (st.basis === 'silence' && quiet >= SILENCE_MS && Date.now() - st.lastInput >= SILENCE_MS && Date.now() - (st.since ?? 0) >= SILENCE_MS) {
            // 짐작만 거둔다. 프로그램이 직접 알린 진행 상태(progress)는 그대로 둔다
            st.basis = null
            this.refresh(st, st.lastOutput, false)
        }
        this.refresh(st, Date.now())
    }

    /** 프롬프트가 보일 때: 시작한 뒤 나온 출력이 있으면 새 프롬프트이므로 명령이 끝난 것이다 */
    private promptReturned (st: PaneState): void {
        if (this.hasNewOutput(st)) {
            this.stop(st, st.lastOutput)
        }
    }

    /** 시작한 뒤 나온 출력이 있는지 */
    private hasNewOutput (st: PaneState): boolean {
        return st.since !== null && (st.outputs > st.outputsAtStart || this.cursorAt(st) !== st.cursorAtStart)
    }

    private cursorAt (st: PaneState): string {
        const b = st.frontend.xterm.buffer.active
        return `${b.baseY + b.cursorY}:${b.cursorX}`
    }

    private checkQuestion (st: PaneState, quiet: number): boolean {
        const line = st.basis && this.hasNewOutput(st) ? this.cursorLine(st) : ''
        // 답을 치는 동안(비밀번호는 화면에 안 보인다)은 Enter를 누를 때까지 계속 기다리는 것이다
        if (st.question && (line === st.question || st.typed && line.startsWith(st.question))) {
            return true
        }
        st.question = ''
        if (line && quiet >= QUESTION_QUIET_MS && !this.alreadyAnswered(st, line) && QUESTIONS.some(q => q.test(line))) {
            st.question = line
            st.typed = false
            const tab = this.tabOf(st)
            if (tab && this.cfg.notifyWaiting && this.tabNotify.isOn(tab) && !this.watching(tab)) {
                this.notifier.commandWaiting(tab, line.trim().slice(-120))
            }
        }
        return !!st.question
    }

    /** 답한 자리를 표시해 둔다. 서버 반응이 늦어 질문이 화면에 남아 있어도 다시 묻는 것이 아니다 */
    private markAnswered (st: PaneState): void {
        st.answered?.marker?.dispose()
        // 표식은 화면이 밀려 올라가거나 오래된 줄이 지워져도 같은 줄을 따라간다
        st.answered = { line: this.cursorLine(st), marker: st.frontend.xterm.registerMarker(0) }
        st.question = ''
    }

    private alreadyAnswered (st: PaneState, line: string): boolean {
        const b = st.frontend.xterm.buffer.active
        return !!st.answered && line.startsWith(st.answered.line) && st.answered.marker?.line === b.baseY + b.cursorY
    }

    private tabOf (st: PaneState): BaseTabComponent | undefined {
        return this.app.tabs.find(x => this.connections.panesOf(x).includes(st.pane))
    }

    /** 사용자가 지금 보고 있는 탭인지 */
    private watching (tab: BaseTabComponent): boolean {
        return tab === this.app.activeTab && document.hasFocus()
    }

    /** 커서 앞의 글자. 좁은 화면에서 줄이 넘어갔으면 이어 붙인다 */
    private cursorLine (st: PaneState): string {
        const b = st.frontend.xterm.buffer.active
        let y = b.baseY + b.cursorY
        let text = b.getLine(y)?.translateToString(false, 0, b.cursorX) ?? ''
        for (let i = 0; i < 4 && b.getLine(y)?.isWrapped; i++) {
            text = (b.getLine(--y)?.translateToString(false) ?? '') + text
        }
        return text
    }

    /** 커서 바로 앞이 프롬프트 모양으로 끝나는지 (root@host:~#, C:\>, mysql>, >>> 등) */
    private atPrompt (st: PaneState): boolean {
        const line = this.cursorLine(st)
        // "45%" 같은 진행률과 "#####" 같은 진행 막대는 프롬프트가 아니다
        return /[$#%>❯➜»λ] ?$/.test(line) && !/(\d%|##) ?$/.test(line)
    }

    private refresh (st: PaneState, end: number, certain = true, parsing = false): void {
        const alt = this.alternate(st)
        const running = (st.basis !== null || st.progress) && !alt
        if (running) {
            if (st.since === null) {
                st.since = Date.now()
                // 신호가 담긴 묶음은 처리가 끝난 뒤에 세어진다. 그 묶음은 커서가 움직였을 때만 출력으로 본다
                st.outputsAtStart = st.outputs + (parsing ? 1 : 0)
                st.cursorAtStart = this.cursorAt(st)
            }
        } else if (st.since !== null) {
            const took = end - st.since
            st.since = null
            st.question = ''
            // 전체 화면 프로그램으로 들어간 것은 끝난 것이 아니다
            if (!alt && certain && took >= SHOW_AFTER_MS) {
                this.finished(st, took)
            }
            this.emit()
        }
    }

    private finished (st: PaneState, took: number): void {
        const tab = this.tabOf(st)
        if (!tab || !this.enabled) {
            return
        }
        const active = tab === this.app.activeTab
        if (!active) {
            this.done.set(tab, { at: Date.now(), took: Math.round(took / 1000) * 1000 })
        }
        if (this.tabNotify.isOn(tab) && !this.watching(tab) && took >= Math.max(1, Number(this.cfg.notifyMinSeconds) || 1) * 1000) {
            this.notifier.commandFinished(tab, took)
        }
        this.logger.log('command-finished', { tab: tab.customTitle || tab.title, seconds: Math.round(took / 1000), active })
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
