import { Injectable } from '@angular/core'
import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { AppService, BaseTabComponent, PromptModalComponent, SelectorOption, SelectorService } from 'tabby-core'
import { SaveScope, SavedGroup } from '../models'
import { GroupOpenerService } from './groupOpener.service'
import { GroupRuntimeService } from './groupRuntime.service'
import { GroupStoreService } from './groupStore.service'
import { SessionRestoreService, formatTime } from './sessionRestore.service'
import { RunningWatchService } from './runningWatch.service'
import { WorkspaceService } from './workspace.service'
import { t } from '../i18n'

/**
 * 사용자 동작 (F2 그룹으로 저장, F3 그룹 열기, F5 실행 진입점).
 * 툴바·단축키·명령 팔레트·탭 우클릭 메뉴가 모두 이 서비스를 부른다.
 */
@Injectable({ providedIn: 'root' })
export class GroupActionsService {
    constructor (
        private app: AppService,
        private selector: SelectorService,
        private ngbModal: NgbModal,
        private store: GroupStoreService,
        private runtime: GroupRuntimeService,
        private opener: GroupOpenerService,
        private sessionRestore: SessionRestoreService,
        private workspaces: WorkspaceService,
        private running: RunningWatchService,
    ) { }

    /** 즐겨찾기 → 최근 사용 → 목록 순서 */
    sortedSaved (): SavedGroup[] {
        const order = new Map(this.store.saved.map((s, i) => [s.id, i]))
        return [...this.store.saved].sort((a, b) =>
            Number(!!b.favorite) - Number(!!a.favorite)
            || (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? '')
            || order.get(a.id)! - order.get(b.id)!,
        )
    }

    /** 툴바 버튼·단축키로 여는 빠른 선택 창: 그룹 열기 / 이전 세션 열기 (저장은 우클릭 메뉴·명령 팔레트에서) */
    async showMenu (): Promise<void> {
        // Tabby 선택 창은 weight가 같으면 이름순으로 다시 정렬하므로, 즐겨찾기·최근 사용 순서를 weight로 고정한다
        const options: SelectorOption<void>[] = this.sortedSaved().map((s, i) => {
            const slot = this.store.saved.indexOf(s) + 1
            const open = !!this.opener.findOpen(s.id)
            return {
                name: `${s.favorite ? '★ ' : ''}${s.name}`,
                description: [
                    t('common.tabs', { count: s.tabs.length }),
                    open ? t('common.open') : null,
                    slot <= 9 ? t('menu.slot', { n: slot }) : null,
                ].filter(Boolean).join(' · '),
                group: t('menu.openGroup'),
                color: s.color,
                weight: -1000 + i,
                callback: () => this.open(s.id),
            }
        })
        // 작업 공간: 이름 붙여 저장한 탭·그룹 전체
        for (const w of this.workspaces.list) {
            options.push({
                name: w.name,
                description: t('menu.workspaceSaved', { desc: this.workspaces.describe(w), time: formatTime(w.savedAt) }),
                group: t('menu.openWorkspace'),
                weight: 5,
                callback: () => this.workspaces.open(w.id),
            })
        }
        if (this.app.tabs.length) {
            options.push({
                name: t('menu.saveWorkspace'),
                description: t('menu.saveWorkspaceDesc', { count: this.app.tabs.length }),
                group: t('menu.openWorkspace'),
                weight: 6,
                callback: () => this.workspaces.saveWithPrompt(),
            })
        }
        // 이전 세션 열기: 종료 시점 기록 (최신순). 지금 탭 뒤에 추가로 연다
        this.sessionRestore.listHistory().forEach((h, k) => {
            options.push({
                name: t('menu.previousSession', { time: formatTime(h.savedAt) }),
                description: t('common.tabs', { count: h.tabCount }) + (h.groupNames.length ? ' · ' + t('common.groupsList', { names: h.groupNames.join(', ') }) : ''),
                group: t('menu.openPreviousSession'),
                weight: 10 + k,
                callback: () => this.sessionRestore.restoreFromHistory(k),
            })
        })
        if (!options.length) {
            options.push({ name: t('menu.empty'), description: t('menu.emptyHint'), callback: () => null })
        }
        await this.selector.show('TabKit', options).catch(() => null)
    }

    async open (savedGroupId: string): Promise<void> {
        await this.opener.openGroup(savedGroupId)
    }

    /** 단축키 슬롯 n(1~9) = 저장된 그룹 목록의 n번째 */
    async openSlot (slot: number): Promise<void> {
        const saved = this.store.saved[slot - 1]
        if (saved) {
            await this.open(saved.id)
        }
    }

    tabsForScope (scope: SaveScope): BaseTabComponent[] {
        const active = this.app.activeTab
        if (scope === 'current-tab') {
            return active ? [active] : []
        }
        if (scope === 'current-group') {
            const g = active ? this.runtime.groupOf(active) : null
            return g ? this.runtime.groupMembers(g.instanceId) : []
        }
        return [...this.app.tabs]
    }

    /**
     * 범위의 탭을 저장한다.
     * 현재 그룹이 저장된 그룹과 연결돼 있으면 묻지 않고 그 그룹에 반영한다.
     */
    async saveWithPrompt (scope: SaveScope): Promise<SavedGroup | null> {
        const tabs = this.tabsForScope(scope)
        const current = this.app.activeTab ? this.runtime.groupOf(this.app.activeTab) : null
        if (scope === 'current-group' && current?.savedGroupId && this.store.find(current.savedGroupId)) {
            await this.store.updateFromOpenGroup(current.instanceId, 'manual')
            return this.store.find(current.savedGroupId) ?? null
        }
        return this.saveTabsWithPrompt(tabs, scope === 'current-group' && current ? current.name : '')
    }

    /** 이름을 묻고 저장한다. 같은 이름의 저장된 그룹이 있으면 덮어쓸지 묻는다 */
    async saveTabsWithPrompt (tabs: BaseTabComponent[], suggestedName = ''): Promise<SavedGroup | null> {
        if (!tabs.length) {
            return null
        }
        const name = await this.prompt(t('common.groupName'), suggestedName)
        if (!name) {
            return null
        }
        const same = this.store.findByName(name)
        if (same) {
            const choice = await this.choose(t('dialog.groupExists', { name }), [
                { name: t('common.overwrite'), description: t('dialog.overwriteGroupDesc'), result: 'overwrite' },
                { name: t('dialog.saveAsNew'), description: t('dialog.saveAsNewDesc', { name: this.uniqueName(name) }), result: 'new' },
                { name: t('common.cancel'), result: 'cancel' },
            ])
            if (!choice || choice === 'cancel') {
                return null
            }
            if (choice === 'overwrite') {
                return this.store.saveTabsAsGroup(name, tabs, same.id)
            }
            return this.store.saveTabsAsGroup(this.uniqueName(name), tabs)
        }
        return this.store.saveTabsAsGroup(name, tabs)
    }

    /** 그룹의 탭을 모두 닫기 전에 확인한다 (실수로 누르면 영향이 크다) */
    async confirmCloseGroup (instanceId: string): Promise<void> {
        const group = this.runtime.groups.get(instanceId)
        if (!group) {
            return
        }
        const members = this.runtime.groupMembers(instanceId)
        const count = members.length
        // 닫기 확인을 껐으면 Tabby의 기본 확인에 맡긴다
        const busyTabs = this.running.cfg.confirmClose ? members.filter(m => this.running.isBusy(m)) : []
        const busy = busyTabs.map(m => m.customTitle || m.title)
        const warning = busy.length ? ` · ${t('dialog.closeRunning', { tabs: busy.slice(0, 5).join(', ') + (busy.length > 5 ? ' …' : '') })}` : ''
        const choice = await this.choose(t('dialog.closeGroupTabs', { name: group.name, count }) + warning, [
            { name: t('common.cancel'), result: 'cancel' },
            { name: t('dialog.closeTabs', { count }), description: t('dialog.closeTabsDesc'), result: 'close' },
        ])
        if (choice === 'close') {
            await this.runtime.closeGroup(instanceId, busyTabs)
        }
    }

    async confirmRemove (saved: SavedGroup): Promise<boolean> {
        const choice = await this.choose(t('dialog.deleteSavedGroup', { name: saved.name }), [
            { name: t('common.cancel'), result: 'cancel' },
            { name: t('common.delete'), description: t('dialog.openTabsStay'), result: 'delete' },
        ])
        if (choice !== 'delete') {
            return false
        }
        await this.store.remove(saved.id)
        return true
    }

    /** Tabby 앱 안의 선택 창으로 묻는다 (OS 대화상자를 쓰지 않음) */
    async choose<T> (title: string, options: { name: string, description?: string, result: T }[]): Promise<T | null> {
        return this.selector.show<T>(title, options.map((o, i) => ({ ...o, weight: i }))).catch(() => null)
    }

    async prompt (text: string, value = ''): Promise<string | null> {
        const modal = this.ngbModal.open(PromptModalComponent)
        modal.componentInstance.prompt = text
        modal.componentInstance.value = value
        const result = await modal.result.catch(() => null)
        return result?.value?.trim() || null
    }

    private uniqueName (name: string): string {
        let i = 2
        while (this.store.findByName(`${name} (${i})`)) {
            i++
        }
        return `${name} (${i})`
    }
}
