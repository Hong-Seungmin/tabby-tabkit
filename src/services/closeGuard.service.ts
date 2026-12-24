import { Injectable, NgZone } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService, SelectorService } from 'tabby-core'
import { t } from '../i18n'
import { RunningWatchService } from './runningWatch.service'

/** "다른 탭 모두 닫기"처럼 잇따라 들어오는 닫기 요청을 모아 한 번만 묻는다 */
const BATCH_MS = 60
/** 확인 창에 이름을 적을 탭 수 */
const NAME_LIMIT = 5

/**
 * 명령이 실행 중인 탭을 닫을 때 확인한다 (×, 단축키, 메뉴, Tabby 종료).
 * 여기서 닫기로 한 탭은 Tabby의 확인(로컬 셸 실행 중, SSH 닫기 경고)을 다시 띄우지 않는다.
 */
@Injectable({ providedIn: 'root' })
export class CloseGuardService {
    private installed = false
    /** 묻고 닫는 중인 탭. 단축키를 빨리 두 번 눌러도 한 번만 닫는다 */
    private closing = new Map<BaseTabComponent, Promise<void>>()
    private batch: { tabs: Set<BaseTabComponent>, open: boolean, answer: Promise<boolean> } | null = null

    constructor (
        private app: AppService,
        private config: ConfigService,
        private running: RunningWatchService,
        private selector: SelectorService,
        private zone: NgZone,
    ) { }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        const app: any = this.app
        const closeTab = app.closeTab.bind(app)
        app.closeTab = async (tab: BaseTabComponent, checkCanClose?: boolean) => {
            if (!checkCanClose || !this.app.tabs.includes(tab) || !this.isBusy(tab)) {
                return closeTab(tab, checkCanClose)
            }
            const current = this.closing.get(tab)
            if (current) {
                return current
            }
            const work = this.askBatched(tab)
                .then(ok => ok ? closeTab(tab, false) : undefined)
                .finally(() => this.closing.delete(tab))
            this.closing.set(tab, work)
            return work
        }
        const closeAll = app.closeAllTabs.bind(app)
        app.closeAllTabs = async () => {
            const busy = this.app.tabs.filter(x => this.isBusy(x))
            if (!busy.length) {
                return closeAll()
            }
            if (!await this.ask(busy)) {
                return false
            }
            // 이미 물어본 탭만 Tabby의 확인을 건너뛴다. 끝나면 원래 메서드로 돌린다
            for (const x of busy) {
                (x as any).canClose = async () => true
            }
            try {
                return await closeAll()
            } finally {
                for (const x of busy) {
                    delete (x as any).canClose
                }
            }
        }
    }

    private isBusy (tab: BaseTabComponent): boolean {
        return !!this.config.store.tabkit.runState.confirmClose && this.running.isBusy(tab)
    }

    private askBatched (tab: BaseTabComponent): Promise<boolean> {
        const current = this.batch
        if (current && !current.open) {
            current.tabs.add(tab)
            return current.answer
        }
        if (current) {
            // 다른 탭의 답을 기다리는 중이면 창을 겹쳐 띄우지 않는다
            return Promise.resolve(false)
        }
        const batch = { tabs: new Set([tab]), open: false, answer: Promise.resolve(false) }
        batch.answer = new Promise<void>(resolve => setTimeout(resolve, BATCH_MS))
            .then(() => {
                batch.open = true
                return this.ask([...batch.tabs])
            })
            .finally(() => { this.batch = null })
        this.batch = batch
        return batch.answer
    }

    private async ask (tabs: BaseTabComponent[]): Promise<boolean> {
        const names = tabs.slice(0, NAME_LIMIT).map(x => x.customTitle || x.title).join(', ') + (tabs.length > NAME_LIMIT ? ' …' : '')
        const choice = await this.zone.run(() => this.selector.show<string>(t('dialog.closeRunning', { tabs: names }), [
            { name: t('common.cancel'), result: 'cancel', weight: 0 },
            { name: t('dialog.closeAnyway'), description: t('dialog.closeTabsDesc'), result: 'close', weight: 1 },
        ]).catch(() => null))
        return choice === 'close'
    }
}
