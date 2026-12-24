import { Injectable } from '@angular/core'
import { BaseTabComponent, ConfigService, SplitTabComponent, TabRecoveryService } from 'tabby-core'
import { GroupTab, TabKitConfig } from '../models'
import { stripSecrets } from '../util'
import { ContributorsService } from './contributors.service'
import { TabKitLogService } from './log.service'

/** 탭 → 복원 정보(Tabby 내장 복원 토큰) */
@Injectable({ providedIn: 'root' })
export class TabSnapshotService {
    constructor (
        private tabRecovery: TabRecoveryService,
        private config: ConfigService,
        private logger: TabKitLogService,
        private contributors: ContributorsService,
    ) { }

    private get cfg (): TabKitConfig {
        return this.config.store.tabkit
    }

    /** 화면 내용(스크롤백)은 저장하지 않는다 (0.4.0에서 기능 제거: 지난 화면이 현재 접속처럼 보여 혼동을 준다) */
    async captureTab (tab: BaseTabComponent): Promise<any | null> {
        let token = await this.tabRecovery.getFullRecoveryToken(tab, { includeState: false })
        if (!token) {
            return null
        }
        // 분할 탭은 화면에 붙은 뒤(ngAfterViewInit)에야 안쪽 pane을 복원한다.
        // 그 전에 저장하면 빈 분할 탭이 저장되므로, 아직 복원 전이면 원래 토큰을 쓴다 (PoC 발견).
        const pending = (tab as any)._recoveredState
        if (tab instanceof SplitTabComponent && pending && !token.children?.length) {
            this.logger.log('split-not-initialized-fallback', tab.customTitle || tab.title)
            token = { ...pending, ...token, children: pending.children, ratios: pending.ratios, orientation: pending.orientation }
        }
        await this.contributors.attach(tab, token)
        return stripSecrets(token)
    }

    /** 저장된 그룹에 넣을 탭 목록 (스크롤백 제외) */
    async captureTabs (tabs: BaseTabComponent[]): Promise<GroupTab[]> {
        const result: GroupTab[] = []
        for (const tab of tabs) {
            const token = await this.captureTab(tab)
            if (token) {
                result.push({ token, connect: this.cfg.connectOnActivate ? 'on-activate' : 'immediate' })
            }
        }
        return result
    }

    /** 이름을 뺀 탭 구성 (안쪽 pane의 종류와 프로필) */
    profileKey (token: any): string {
        return `${token?.type}|${token?.profile?.id ?? token?.profile?.name ?? ''}[${(token?.children ?? []).map((c: any) => this.profileKey(c)).join(',')}]`
    }

    /** 저장된 그룹을 갱신할 때 같은 탭을 찾기 위한 키 */
    tokenKey (token: any): string {
        return `${token?.type}|${token?.profile?.id ?? ''}|${token?.tabCustomTitle ?? token?.tabTitle ?? ''}`
    }
}
