import { Injectable } from '@angular/core'
import { Subject } from 'rxjs'
import { AppService, BaseTabComponent } from 'tabby-core'
import { OpenGroup, SavedGroup } from '../models'
import { GROUP_COLORS, uid } from '../util'
import { TabOrderService } from './tabOrder.service'

/** 열린 그룹과 탭의 그룹 소속 */
@Injectable({ providedIn: 'root' })
export class GroupRuntimeService {
    /** 열린 그룹 (instanceId → 그룹) */
    readonly groups = new Map<string, OpenGroup>()
    /** 그룹 구성이나 이름·색이 바뀌면 알린다 (탭바 표시 갱신용) */
    readonly changed$ = new Subject<void>()
    private membership = new WeakMap<BaseTabComponent, string>()

    constructor (
        private app: AppService,
        private tabOrder: TabOrderService,
    ) { }

    createGroup (saved: Pick<SavedGroup, 'id' | 'name' | 'color'> | null, name?: string, color?: string): OpenGroup {
        const group: OpenGroup = {
            instanceId: uid(),
            savedGroupId: saved?.id ?? null,
            name: saved?.name ?? name ?? 'Group',
            color: saved?.color ?? color ?? GROUP_COLORS[this.groups.size % GROUP_COLORS.length],
        }
        this.groups.set(group.instanceId, group)
        return group
    }

    groupIdOf (tab: BaseTabComponent): string | undefined {
        return this.membership.get(tab)
    }

    groupOf (tab: BaseTabComponent): OpenGroup | null {
        const id = this.membership.get(tab)
        return id ? this.groups.get(id) ?? null : null
    }

    groupMembers (instanceId: string): BaseTabComponent[] {
        return this.app.tabs.filter(t => this.membership.get(t) === instanceId)
    }

    /** 순서는 건드리지 않고 소속만 정한다 */
    assign (tab: BaseTabComponent, instanceId: string | null): void {
        if (instanceId) {
            this.membership.set(tab, instanceId)
        } else {
            this.membership.delete(tab)
        }
    }

    /** 대기 탭이 실제 탭으로 바뀔 때 소속을 넘긴다 */
    transferMembership (from: BaseTabComponent, to: BaseTabComponent): void {
        const g = this.membership.get(from)
        if (g) {
            this.membership.set(to, g)
        }
    }

    /**
     * 탭을 그룹에서 뺀다. 그룹 중간의 탭이면 그룹이 둘로 나뉘어 보이지 않도록
     * 그룹 오른쪽(마지막 멤버 바로 뒤)으로 옮긴다. 양 끝의 탭은 자리를 그대로 둔다.
     */
    removeFromGroup (tab: BaseTabComponent): void {
        const id = this.membership.get(tab)
        if (!id) {
            return
        }
        const members = this.groupMembers(id)
        this.membership.delete(tab)
        const i = members.indexOf(tab)
        if (i > 0 && i < members.length - 1) {
            const order = this.app.tabs.filter(t => t !== tab)
            const last = members[members.length - 1]
            order.splice(order.indexOf(last) + 1, 0, tab)
            this.tabOrder.applyOrder(order)
        }
        this.normalize()
    }

    /** 그룹에 넣고 그룹 마지막 탭 뒤로 옮긴다. 탭바에 있는 탭만 대상이다 (분할 탭 안의 pane 제외) */
    addToGroup (tab: BaseTabComponent, instanceId: string): void {
        if (!this.app.tabs.includes(tab)) {
            return
        }
        const members = this.groupMembers(instanceId).filter(t => t !== tab)
        this.membership.set(tab, instanceId)
        const order = this.app.tabs.filter(t => t !== tab)
        const last = members[members.length - 1]
        order.splice(last ? order.indexOf(last) + 1 : order.length, 0, tab)
        this.tabOrder.applyOrder(order)
        this.normalize()
    }

    rename (instanceId: string, name: string): void {
        const g = this.groups.get(instanceId)
        if (g) {
            g.name = name
            this.changed$.next()
        }
    }

    /**
     * 그룹 접기/펼치기. 접힌 그룹은 이름표만 남고 탭이 모두 숨는다.
     * 접을 때 활성 탭이 그룹 안에 있으면 그룹 밖의 가장 가까운 탭(오른쪽 먼저)으로 옮긴다.
     * 그룹 밖에 탭이 없으면 활성 탭은 그대로 둔다 (내용은 계속 보인다).
     */
    setCollapsed (instanceId: string, collapsed: boolean): void {
        const g = this.groups.get(instanceId)
        if (!g || !!g.collapsed === collapsed) {
            return
        }
        g.collapsed = collapsed
        if (collapsed) {
            const members = this.groupMembers(instanceId)
            const active = this.app.activeTab
            if (active && members.includes(active)) {
                const next = this.nearestVisibleOutside(members)
                if (next) {
                    this.app.selectTab(next)
                }
            }
        }
        this.changed$.next()
    }

    /**
     * 그룹 밖에서 가장 가까운, 접힌 그룹에 속하지 않은 탭 (오른쪽 먼저).
     * 접힌 다른 그룹의 탭을 고르면 그 그룹이 자동으로 펼쳐지므로(활성화 시 펼침 규칙) 건너뛴다.
     */
    private nearestVisibleOutside (members: BaseTabComponent[]): BaseTabComponent | null {
        const tabs = this.app.tabs
        const first = tabs.indexOf(members[0])
        const last = tabs.indexOf(members[members.length - 1])
        const ok = (t: BaseTabComponent | undefined) => !!t && !members.includes(t) && !this.isInCollapsedGroup(t)
        for (let i = last + 1; i < tabs.length; i++) {
            if (ok(tabs[i])) {
                return tabs[i]
            }
        }
        for (let i = first - 1; i >= 0; i--) {
            if (ok(tabs[i])) {
                return tabs[i]
            }
        }
        return null
    }

    toggleCollapsed (instanceId: string): void {
        const g = this.groups.get(instanceId)
        if (g) {
            this.setCollapsed(instanceId, !g.collapsed)
        }
    }

    /** 접힌 그룹에서 완전히 숨는 탭인지 (첫 탭은 이름표 자리로 남는다) */
    isHidden (tab: BaseTabComponent): boolean {
        const g = this.groupOf(tab)
        return !!g?.collapsed && this.groupMembers(g.instanceId)[0] !== tab
    }

    /** 접힌 그룹에 속한 탭인지 (첫 탭 포함) */
    isInCollapsedGroup (tab: BaseTabComponent): boolean {
        return !!this.groupOf(tab)?.collapsed
    }

    recolor (instanceId: string, color: string): void {
        const g = this.groups.get(instanceId)
        if (g) {
            g.color = color
            this.changed$.next()
        }
    }

    /** 그룹만 해제하고 탭은 그대로 둔다 */
    ungroup (instanceId: string): void {
        for (const tab of this.groupMembers(instanceId)) {
            this.membership.delete(tab)
        }
        this.groups.delete(instanceId)
        this.changed$.next()
    }

    /** confirmed: 이미 닫기를 확인한 탭 (다시 묻지 않는다) */
    async closeGroup (instanceId: string, confirmed: BaseTabComponent[] = []): Promise<void> {
        for (const tab of this.groupMembers(instanceId)) {
            await this.app.closeTab(tab, !confirmed.includes(tab))
        }
        this.groups.delete(instanceId)
        this.changed$.next()
    }

    /** 탭이 0개가 된 열린 그룹을 정리한다 (저장된 그룹을 빈 상태로 덮어쓰지 않도록) */
    normalize (): void {
        for (const id of [...this.groups.keys()]) {
            if (!this.app.tabs.some(t => this.membership.get(t) === id)) {
                this.groups.delete(id)
            }
        }
        this.changed$.next()
    }
}
