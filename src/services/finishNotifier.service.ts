import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService, HostWindowService } from 'tabby-core'
import { t } from '../i18n'
import { RunStateConfig } from '../models'
import { duration } from './serverInfo.service'

/** 팝업이 떠 있는 시간. Tabby 창을 보고 있는 동안만 센다 (자리를 비운 사이 사라지지 않도록) */
const POPUP_MS = 8000
const POPUP_TICK_MS = 250
/** 화면을 덮지 않도록 가장 최근 것만 남긴다 */
const POPUP_MAX = 4
/** 여러 명령이 한꺼번에 끝나도 소리는 한 번만 낸다 */
const SOUND_GAP_MS = 700

interface Popup {
    el: HTMLElement
    tab: BaseTabComponent | null
    left: number
    hover: boolean
}

/**
 * 명령 완료 알림. 시스템 알림과 Tabby 창 안의 팝업 중 설정에서 고른 하나만 쓴다.
 * - 시스템 알림: 소리는 OS 설정을 따른다. TabKit은 소리를 내지 않는다.
 * - Tabby 팝업: TabKit이 소리를 내고 크기를 조절한다.
 * 어느 쪽도 포커스를 옮기거나 창을 앞으로 가져오지 않는다. 사용자가 알림을 누를 때만 그 탭으로 이동한다.
 */
@Injectable({ providedIn: 'root' })
export class FinishNotifierService {
    private container: HTMLElement | null = null
    private popups: Popup[] = []
    private timer: any = null
    private lastSound = 0

    constructor (
        private app: AppService,
        private config: ConfigService,
        private hostWindow: HostWindowService,
        private zone: NgZone,
    ) {
        // 알린 탭을 직접 열었으면 팝업은 필요 없다
        this.app.activeTabChange$.subscribe(tab => {
            for (const p of this.popups.filter(x => x.tab && x.tab === tab)) {
                this.close(p)
            }
        })
    }

    get cfg (): RunStateConfig {
        return this.config.store.tabkit.runState
    }

    commandFinished (tab: BaseTabComponent, took: number): void {
        const d = duration(Math.round(took / 1000) * 1000)
        this.send(t('run.notifyBody', { tab: tab.customTitle || tab.title, d }), tab)
    }

    /** 설정 화면의 "알림 시험" */
    test (): void {
        this.send(t('run.notifyTest'), null)
    }

    /** 설정 화면에서 크기를 바꿀 때 들어 볼 수 있게 한다 */
    previewSound (): void {
        this.lastSound = 0
        this.playSound()
    }

    private send (body: string, tab: BaseTabComponent | null): void {
        if (this.cfg.notifyMethod === 'tabby') {
            this.zone.runOutsideAngular(() => this.showPopup(body, tab))
            if (this.cfg.notifySound) {
                this.playSound()
            }
        } else {
            // silent를 지정하지 않으면 OS의 알림 소리 설정을 그대로 따른다
            const n = new Notification(t('run.notifyTitle'), { body })
            n.addEventListener('click', () => this.open(tab))
        }
    }

    private open (tab: BaseTabComponent | null): void {
        if (tab && this.app.tabs.includes(tab)) {
            this.zone.run(() => {
                this.hostWindow.bringToFront()
                this.app.selectTab(tab)
            })
        }
    }

    private showPopup (body: string, tab: BaseTabComponent | null): void {
        if (!this.container) {
            this.container = document.createElement('div')
            this.container.id = 'tabkit-popups'
            this.container.setAttribute('role', 'status')
            document.body.appendChild(this.container)
        }
        // 포커스를 받을 수 있는 요소(button, tabindex)를 쓰지 않는다
        const el = document.createElement('div')
        el.className = 'tk-popup'
        const mark = document.createElement('span')
        mark.className = 'tk-popup-mark'
        mark.textContent = '✓'
        const text = document.createElement('div')
        text.className = 'tk-popup-text'
        const title = document.createElement('div')
        title.className = 'tk-popup-title'
        title.textContent = t('run.notifyTitle')
        const line = document.createElement('div')
        line.textContent = body
        text.append(title, line)
        const x = document.createElement('span')
        x.className = 'tk-popup-close'
        x.textContent = '×'
        el.append(mark, text, x)

        const popup: Popup = { el, tab, left: POPUP_MS, hover: false }
        // 마우스를 눌러도 입력 중인 터미널이 포커스를 잃지 않게 한다
        el.addEventListener('mousedown', e => e.preventDefault())
        // mouseenter는 가만히 있는 마우스 밑에 팝업이 떠도 온다. 그러면 팝업이 계속 남으므로 실제 움직임만 본다
        el.addEventListener('mousemove', () => { popup.hover = true })
        el.addEventListener('mouseleave', () => { popup.hover = false })
        x.addEventListener('click', e => {
            e.stopPropagation()
            this.close(popup)
        })
        el.addEventListener('click', () => {
            this.close(popup)
            this.open(tab)
        })
        this.container.appendChild(el)
        this.popups.push(popup)
        while (this.popups.length > POPUP_MAX) {
            this.close(this.popups[0])
        }
        this.timer ??= setInterval(() => this.tick(), POPUP_TICK_MS)
    }

    private tick (): void {
        for (const p of [...this.popups]) {
            if (p.tab && !this.app.tabs.includes(p.tab)) {
                this.close(p)
            } else if (document.hasFocus() && !p.hover) {
                p.left -= POPUP_TICK_MS
                if (p.left <= 0) {
                    this.close(p)
                }
            }
        }
    }

    private close (popup: Popup): void {
        popup.el.remove()
        this.popups = this.popups.filter(p => p !== popup)
        if (!this.popups.length && this.timer) {
            clearInterval(this.timer)
            this.timer = null
        }
    }

    private playSound (): void {
        const now = Date.now()
        if (now - this.lastSound < SOUND_GAP_MS || volumeGain(this.cfg.notifyVolume) === 0) {
            return
        }
        this.lastSound = now
        this.zone.runOutsideAngular(() => {
            try {
                const ctx = new AudioContext()
                const last = this.chime(ctx, this.cfg.notifyVolume)
                // 다 울리면 오디오 장치를 놓아준다
                last.onended = () => void ctx.close()
            } catch { /* 오디오 장치가 없는 환경 */ }
        })
    }

    /** 짧은 두 음. 파일 없이 만들어 낸다 */
    chime (ctx: BaseAudioContext, volume: number): OscillatorNode {
        const peak = volumeGain(volume)
        const note = (freq: number, at: number, length: number) => {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            const start = ctx.currentTime + at
            osc.frequency.value = freq
            gain.gain.setValueAtTime(0, start)
            gain.gain.linearRampToValueAtTime(peak, start + 0.01)
            gain.gain.setTargetAtTime(0, start + 0.02, length / 5)
            osc.connect(gain).connect(ctx.destination)
            osc.start(start)
            osc.stop(start + length)
            return osc
        }
        note(784, 0, 0.18)
        return note(1175, 0.14, 0.5)
    }
}

/** 0~100을 소리 크기로. 귀에는 제곱 비율이 고르게 들린다. 두 음이 겹쳐도 찢어지지 않게 최대 0.6 */
function volumeGain (volume: number): number {
    const v = Number(volume)
    const p = Math.min(100, Math.max(0, Number.isFinite(v) ? v : 50)) / 100
    return p * p * 0.6
}
