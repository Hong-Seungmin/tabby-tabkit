import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, MenuItemOptions, TabContextMenuItemProvider } from 'tabby-core'
import { ConnectionWatchService } from '../services/connectionWatch.service'
import { GroupActionsService } from '../services/groupActions.service'
import { GroupOpenerService } from '../services/groupOpener.service'
import { GroupRuntimeService } from '../services/groupRuntime.service'
import { GroupStoreService } from '../services/groupStore.service'
import { TabNotifyService } from '../services/tabNotify.service'
import { GROUP_COLOR_KEYS, GROUP_COLORS } from '../util'
import { t } from '../i18n'

export const PLUGIN_DISPLAY_NAME = 'TabKit'

/**
 * 탭 우클릭 메뉴. TabKit 항목을 루트 메뉴 하나에 모은다.
 *
 * 주의: Tabby는 탭 머리 우클릭 시 플러그인 메뉴를 두 번 부른다 (탭 자체, 그리고 그 탭 안의 포커스된 pane).
 * pane은 탭바에 있는 탭이 아니므로 그룹 대상이 될 수 없다. pane에 "그룹에 추가"를 보여 주면
 * pane이 탭바에 따로 끼워져 "더미 탭"이 생긴다 (0.2.0 버그). 탭바에 있는 탭에만 메뉴를 만든다.
 */
@Injectable({ providedIn: 'root' })
export class TabKitContextMenuProvider extends TabContextMenuItemProvider {
    weight = 5

    constructor (
        private app: AppService,
        private runtime: GroupRuntimeService,
        private store: GroupStoreService,
        private actions: GroupActionsService,
        private opener: GroupOpenerService,
        private connections: ConnectionWatchService,
        private tabNotify: TabNotifyService,
    ) {
        super()
    }

    async getItems (tab: BaseTabComponent, tabHeader?: boolean): Promise<MenuItemOptions[]> {
        if (!tabHeader || !this.app.tabs.includes(tab)) {
            return []
        }
        const group = this.runtime.groupOf(tab)
        const openGroups = [...this.runtime.groups.values()]
        // 1) 그룹 만들기·넣기·없애기는 한곳에 모은다
        const items: MenuItemOptions[] = [
            {
                label: t('ctx.newGroup'),
                enabled: !group,
                click: () => this.actions.saveTabsWithPrompt([tab]),
            },
            {
                label: t('ctx.addToGroup'),
                // 이미 그룹에 들어 있는 탭은 추가할 수 없다 (먼저 그룹에서 빼야 한다)
                enabled: !group && openGroups.length > 0,
                submenu: openGroups.map(g => ({
                    label: g.name,
                    click: () => this.runtime.addToGroup(tab, g.instanceId),
                })),
            },
            {
                label: t('ctx.ungroup'),
                enabled: !!group,
                click: () => group && this.runtime.ungroup(group.instanceId),
            },
            { type: 'separator' },
            // 저장된 그룹 열기 (즐겨찾기 → 최근 사용 → 목록 순)
            {
                label: t('ctx.openSaved'),
                enabled: this.store.saved.length > 0,
                submenu: this.actions.sortedSaved().map(s => {
                    const open = !!this.opener.findOpen(s.id)
                    return {
                        label: `${s.favorite ? '★ ' : ''}${s.name}  (${t('common.tabs', { count: s.tabs.length })}${open ? ', ' + t('common.open') : ''})`,
                        click: () => this.actions.open(s.id),
                    }
                }),
            },
        ]
        items.push(
            { type: 'separator' },
            {
                label: t('ctx.notify'),
                type: 'checkbox',
                checked: this.tabNotify.isOn(tab),
                click: () => this.tabNotify.set(tab, !this.tabNotify.isOn(tab)),
            },
        )
        if (group) {
            const linked = !!(group.savedGroupId && this.store.find(group.savedGroupId))
            // 2) 그룹 다루기
            items.push(
                { type: 'separator' },
                { label: t('ctx.groupHeader', { name: group.name }), enabled: false },
                {
                    label: t('ctx.saveGroupState'),
                    click: async () => {
                        if (linked) {
                            await this.store.updateFromOpenGroup(group.instanceId, 'manual')
                        } else {
                            await this.actions.saveTabsWithPrompt(this.runtime.groupMembers(group.instanceId), group.name)
                        }
                    },
                },
                {
                    label: group.collapsed ? t('ctx.expand') : t('ctx.collapse'),
                    click: () => this.runtime.toggleCollapsed(group.instanceId),
                },
                {
                    label: t('ctx.renameGroup'),
                    click: async () => {
                        const name = await this.actions.prompt(t('common.groupName'), group.name)
                        if (name) {
                            this.runtime.rename(group.instanceId, name)
                        }
                    },
                },
                {
                    label: t('ctx.groupColor'),
                    submenu: GROUP_COLORS.map((color, i) => ({
                        label: t(GROUP_COLOR_KEYS[i]),
                        type: 'radio' as const,
                        checked: group.color === color,
                        click: () => this.runtime.recolor(group.instanceId, color),
                    })),
                },
                { label: t('ctx.removeFromGroup'), click: () => this.runtime.removeFromGroup(tab) },
            )
            const dead = this.connections.disconnectedIn(group.instanceId).length
            if (dead) {
                items.push(
                    { type: 'separator' },
                    { label: t('ctx.reconnectDead', { count: dead }), click: () => this.connections.reconnectGroup(group.instanceId) },
                    { label: t('ctx.closeDead', { count: dead }), click: () => this.connections.closeDisconnected(group.instanceId) },
                )
            }
            items.push(
                // 3) 탭을 닫는 동작은 영향이 커서 맨 아래에 따로 두고 확인을 받는다
                { type: 'separator' },
                {
                    label: t('ctx.closeAllInGroup', { count: this.runtime.groupMembers(group.instanceId).length }),
                    click: () => this.actions.confirmCloseGroup(group.instanceId),
                },
            )
        }
        return [{ label: PLUGIN_DISPLAY_NAME, submenu: items }]
    }
}
