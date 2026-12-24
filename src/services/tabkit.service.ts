import { Injectable, NgZone } from '@angular/core'
import { AppService, ConfigService, HotkeysService } from 'tabby-core'
import { TabKitCommandProvider } from '../providers/commands.provider'
import { TabKitContextMenuProvider } from '../providers/tabContextMenu.provider'
import { HOTKEY_MENU, HOTKEY_SAVE_ALL, HOTKEY_SAVE_GROUP, HOTKEY_TOGGLE_COLLAPSE, SLOT_COUNT, hotkeySlot } from '../providers/hotkeys.provider'
import { GroupActionsService } from './groupActions.service'
import { MigrationService } from './migration.service'
import { GroupTransferService } from './groupTransfer.service'
import { ContributorsService } from './contributors.service'
import { ExitGuardService } from './exitGuard.service'
import { GroupDragHandler } from './groupDragHandler.service'
import { GroupLabelDragService } from './groupLabelDrag.service'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'
import { SessionRestoreService } from './sessionRestore.service'
import { TabBarDecorator } from './tabBarDecorator.service'
import { TabOrderService } from './tabOrder.service'
import { TabSnapshotService } from './tabSnapshot.service'
import { AutoGroupService } from './autoGroup.service'
import { I18nService } from './i18n.service'
import { WorkspaceService } from './workspace.service'
import { ConnectionWatchService } from './connectionWatch.service'
import { ToolbarNameService } from './toolbarName.service'
import { ServerInfoService } from './serverInfo.service'
import { NotifierService } from './notifier.service'
import { TabNotifyService } from './tabNotify.service'
import { CloseGuardService } from './closeGuard.service'
import { RunningWatchService } from './runningWatch.service'

/** 플러그인 시작점. 각 서비스를 켜고, 테스트 도구용 핸들을 window.__tabkit에 둔다 */
@Injectable({ providedIn: 'root' })
export class TabKitService {
    private initialized = false

    constructor (
        public app: AppService,
        public config: ConfigService,
        public zone: NgZone,
        public logger: TabKitLogService,
        public tabOrder: TabOrderService,
        public runtime: GroupRuntimeService,
        public snapshot: TabSnapshotService,
        public store: GroupStoreService,
        public opener: GroupOpenerService,
        public sessionRestore: SessionRestoreService,
        public exitGuard: ExitGuardService,
        public decorator: TabBarDecorator,
        public drag: GroupDragHandler,
        public labelDrag: GroupLabelDragService,
        public actions: GroupActionsService,
        public commands: TabKitCommandProvider,
        public transfer: GroupTransferService,
        public contrib: ContributorsService,
        private hotkeys: HotkeysService,
        private migration: MigrationService,
        public contextMenu: TabKitContextMenuProvider,
        public toolbarName: ToolbarNameService,
        public serverInfo: ServerInfoService,
        public connections: ConnectionWatchService,
        public running: RunningWatchService,
        public notifier: NotifierService,
        public tabNotify: TabNotifyService,
        public closeGuard: CloseGuardService,
        public autoGroup: AutoGroupService,
        public workspaces: WorkspaceService,
        public i18n: I18nService,
    ) { }

    init (): void {
        if (this.initialized) {
            return
        }
        this.initialized = true
        // 0.2.0(Tab Groups) 설정·기록을 옮긴다. 세션 복원이 읽기 전에 끝나야 한다
        this.migration.migrateStorage()
        const migrated = this.config.ready$.toPromise().then(() => this.migration.migrateConfig()).catch(e => this.logger.log('migrate-config-failed', String(e)))
        this.decorator.install()
        this.drag.install()
        this.labelDrag.install()
        this.exitGuard.install()
        this.toolbarName.install()
        this.serverInfo.install()
        this.connections.install()
        this.tabNotify.install()
        this.running.install()
        this.closeGuard.install()
        this.autoGroup.install()
        this.sessionRestore.init(migrated)
        // Tabby 언어를 바꾸면 탭바 이름표·툴바 이름을 새 언어로 다시 그린다
        this.i18n.changed$.subscribe(lang => {
            this.logger.log('language-changed', lang)
            this.decorator.queue()
            this.toolbarName.queue()
        })
        this.hotkeys.hotkey$.subscribe(id => this.onHotkey(id))
        this.app.tabOpened$.subscribe(tab => {
            tab.focused$.subscribe(() => this.logger.log('tab-focused', tab.customTitle || tab.title))
        })
        ;(window as any).__tabkit = this
    }

    private onHotkey (id: string): void {
        if (id === HOTKEY_MENU) {
            this.actions.showMenu()
        } else if (id === HOTKEY_SAVE_ALL) {
            this.actions.saveWithPrompt('all')
        } else if (id === HOTKEY_SAVE_GROUP) {
            this.actions.saveWithPrompt('current-group')
        } else if (id === HOTKEY_TOGGLE_COLLAPSE) {
            const g = this.app.activeTab ? this.runtime.groupOf(this.app.activeTab) : null
            if (g) {
                this.runtime.toggleCollapsed(g.instanceId)
            }
        } else {
            for (let n = 1; n <= SLOT_COUNT; n++) {
                if (id === hotkeySlot(n)) {
                    this.actions.openSlot(n)
                }
            }
        }
    }

    // 테스트 도구와 이전 PoC 스크립트가 쓰는 단축 경로
    get cfg (): any { return this.config.store.tabkit }
    get debugLog (): any[] { return this.logger.entries }
    get groups (): any { return this.runtime.groups }
    groupOf (tab: any): any { return this.runtime.groupOf(tab) }
    groupMembers (id: string): any[] { return this.runtime.groupMembers(id) }
    saveTabsAsGroup (name: string, tabs: any[]): Promise<any> { return this.store.saveTabsAsGroup(name, tabs) }
    openGroup (id: string): Promise<void> { return this.opener.openGroup(id) }
    captureTab (tab: any): Promise<any> { return this.snapshot.captureTab(tab) }
    removeFromGroup (tab: any): void { this.runtime.removeFromGroup(tab) }
}
