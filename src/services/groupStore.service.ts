import { Injectable } from '@angular/core'
import { AppService, BaseTabComponent, ConfigService } from 'tabby-core'
import { ConnectMode, SavedGroup, TabKitConfig } from '../models'
import { GROUP_COLORS, uid } from '../util'
import { GroupRuntimeService } from './groupRuntime.service'
import { TabKitLogService } from './log.service'
import { TabSnapshotService } from './tabSnapshot.service'

/** 저장된 그룹 (config.yaml의 tabkit.saved) */
@Injectable({ providedIn: 'root' })
export class GroupStoreService {
    constructor (
        private app: AppService,
        private config: ConfigService,
        private snapshot: TabSnapshotService,
        private runtime: GroupRuntimeService,
        private logger: TabKitLogService,
    ) { }

    get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    get saved (): SavedGroup[] {
        return this.cfg.saved
    }

    find (id: string): SavedGroup | undefined {
        return this.cfg.saved.find(s => s.id === id)
    }

    findByName (name: string): SavedGroup | undefined {
        return this.cfg.saved.find(s => s.name === name)
    }

    /**
     * 탭들을 저장된 그룹으로 저장하고, 그 탭들을 열린 그룹으로 묶는다.
     * overwriteId를 주면 그 저장된 그룹을 덮어쓴다(이름·색·열기 방식·즐겨찾기는 유지).
     */
    async saveTabsAsGroup (name: string, tabs: BaseTabComponent[], overwriteId?: string): Promise<SavedGroup> {
        const now = new Date().toISOString()
        const prev = overwriteId ? this.find(overwriteId) : undefined
        const saved: SavedGroup = {
            ...prev,
            id: prev?.id ?? uid(),
            name: prev?.name ?? name,
            color: prev?.color ?? GROUP_COLORS[this.cfg.saved.length % GROUP_COLORS.length],
            tabs: await this.snapshot.captureTabs(tabs),
            activeIndex: Math.max(0, tabs.indexOf(this.app.activeTab!)),
            createdAt: prev?.createdAt ?? now,
            updatedAt: now,
        }
        this.cfg.saved = prev
            ? this.cfg.saved.map(s => s.id === prev.id ? saved : s)
            : [...this.cfg.saved, saved]
        await this.config.save()
        // 이 탭들이 이미 다른 열린 그룹에 속해 있었다면 새 그룹으로 옮긴다
        const existing = [...this.runtime.groups.values()].find(g => g.savedGroupId === saved.id)
        const group = existing ?? this.runtime.createGroup(saved)
        if (existing) {
            // 덮어쓴 결과에 없는 기존 멤버는 그룹에서 뺀다 (탭바 표시와 저장 내용이 어긋나지 않도록)
            for (const t of this.runtime.groupMembers(existing.instanceId)) {
                if (!tabs.includes(t)) {
                    this.runtime.assign(t, null)
                }
            }
        }
        for (const t of tabs) {
            this.runtime.assign(t, group.instanceId)
        }
        this.runtime.normalize()
        this.logger.log('group-saved', { name: saved.name, tabs: saved.tabs.length, overwrite: !!prev })
        return saved
    }

    async markUsed (id: string): Promise<void> {
        this.cfg.saved = this.cfg.saved.map(s => s.id === id ? { ...s, lastUsedAt: new Date().toISOString() } : s)
        await this.config.save()
    }

    async update (id: string, patch: Partial<SavedGroup>): Promise<void> {
        this.cfg.saved = this.cfg.saved.map(s => s.id === id ? { ...s, ...patch, id } : s)
        await this.config.save()
    }

    /** 열린 그룹의 현재 상태를 연결된 저장된 그룹에 덮어쓴다 */
    async updateFromOpenGroup (instanceId: string, reason: string): Promise<boolean> {
        const group = this.runtime.groups.get(instanceId)
        if (!group?.savedGroupId) {
            return false
        }
        const members = this.runtime.groupMembers(instanceId)
        if (!members.length) {
            return false
        }
        const list = this.cfg.saved.map(s => ({ ...s }))
        const saved = list.find(s => s.id === group.savedGroupId)
        if (!saved) {
            return false
        }
        // 탭별 연결 방식은 사용자가 정한 값을 유지한다
        const prevConnect = new Map<string, ConnectMode>()
        saved.tabs.forEach(t => prevConnect.set(this.snapshot.tokenKey(t.token), t.connect))
        saved.tabs = (await this.snapshot.captureTabs(members)).map(t => ({
            ...t,
            connect: prevConnect.get(this.snapshot.tokenKey(t.token)) ?? t.connect,
        }))
        saved.name = group.name
        saved.color = group.color
        const active = members.indexOf(this.app.activeTab!)
        saved.activeIndex = active >= 0 ? active : saved.activeIndex
        saved.updatedAt = new Date().toISOString()
        this.cfg.saved = list
        await this.config.save()
        this.logger.log('saved-group-updated', { reason, name: saved.name, tabs: saved.tabs.length })
        return true
    }

    /**
     * 열린 그룹의 탭 하나에 정한 값을 연결된 저장된 그룹에 바로 적는다. 탭 순서·이름 등 다른 상태는 건드리지 않는다.
     * 같은 탭을 이름으로 찾는다. 이름을 바꾼 탭은 짝이 없는 저장 탭 중 같은 프로필이 하나뿐일 때만 그것으로 본다.
     * 확실하지 않으면 적지 않는다 (다른 탭의 값을 바꾸지 않도록. 다음에 그룹을 저장할 때 함께 저장된다).
     */
    async patchTabToken (tab: BaseTabComponent, key: string, value: unknown): Promise<boolean> {
        const group = this.runtime.groupOf(tab)
        if (!group?.savedGroupId || !this.find(group.savedGroupId)) {
            return false
        }
        const members = this.runtime.groupMembers(group.instanceId)
        const tokens = await Promise.all(members.map(m => this.snapshot.captureTab(m)))
        // 기다리는 동안 다른 변경이 저장됐을 수 있으므로 지금 값을 다시 읽어 고친다
        const saved = this.find(group.savedGroupId)
        const index = members.indexOf(tab)
        if (!saved || index < 0 || !tokens[index]) {
            return false
        }
        const keyOf = (token: any) => `${this.snapshot.tokenKey(token)}|${this.snapshot.profileKey(token)}`
        const free = new Set(saved.tabs.map((_, i) => i))
        const match = tokens.map(token => {
            const k = keyOf(token)
            const i = saved.tabs.findIndex((x, n) => free.has(n) && keyOf(x.token) === k)
            free.delete(i)
            return i
        })
        let at = match[index]
        // 이름과 프로필이 모두 같은 탭이 여럿인데 수가 다르면 어느 것인지 알 수 없다
        const twins = (list: any[]) => list.filter(token => keyOf(token) === keyOf(tokens[index])).length
        if (at >= 0 && twins(tokens) !== twins(saved.tabs.map(x => x.token))) {
            at = -2
        }
        if (at === -1) {
            const same = (token: any) => this.snapshot.profileKey(token) === this.snapshot.profileKey(tokens[index])
            const left = [...free].filter(i => same(saved.tabs[i].token))
            const unmatched = tokens.filter((token, i) => match[i] < 0 && same(token))
            at = left.length === 1 && unmatched.length === 1 ? left[0] : -1
        }
        if (at < 0) {
            this.logger.log('tab-patch-skipped', { key, group: saved.name })
            return false
        }
        const tabs = saved.tabs.map((x, i) => {
            if (i !== at) {
                return x
            }
            const token = { ...x.token }
            if (value === undefined) {
                delete token[key]
            } else {
                token[key] = value
            }
            return { ...x, token }
        })
        await this.update(saved.id, { tabs })
        return true
    }

    /** 순서 변경·복제 등 목록 전체를 바꿀 때 */
    async replaceAll (list: SavedGroup[]): Promise<void> {
        this.cfg.saved = list
        await this.config.save()
    }

    async remove (id: string): Promise<void> {
        this.cfg.saved = this.cfg.saved.filter(s => s.id !== id)
        await this.config.save()
    }

    async save (): Promise<void> {
        await this.config.save()
    }
}
