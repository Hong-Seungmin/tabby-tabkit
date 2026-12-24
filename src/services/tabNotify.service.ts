import { Injectable, NgZone } from '@angular/core'
import { BaseTabComponent, ConfigService, TabRecoveryService } from 'tabby-core'
import { GroupStoreService } from './groupStore.service'
import { TabKitLogService } from './log.service'

/**
 * 탭별 알림 켜기/끄기 (탭 우클릭 → TabKit → 이 탭 알림). 탭 객체의 속성이자 복원 토큰의 필드 이름이다.
 * 값이 없으면 설정의 기본값(runState.notify)을 따른다. 토큰에 들어가므로 그룹·세션·작업 공간에 함께 저장된다.
 */
export const TAB_NOTIFY_KEY = 'tkNotify'

@Injectable({ providedIn: 'root' })
export class TabNotifyService {
    private installed = false

    constructor (
        private config: ConfigService,
        private tabRecovery: TabRecoveryService,
        private store: GroupStoreService,
        private logger: TabKitLogService,
        private zone: NgZone,
    ) { }

    install (): void {
        if (this.installed) {
            return
        }
        this.installed = true
        const rec: any = this.tabRecovery
        const getFull = rec.getFullRecoveryToken.bind(rec)
        rec.getFullRecoveryToken = async (tab: any, options?: any) => {
            const token = await getFull(tab, options)
            if (token && typeof tab?.[TAB_NOTIFY_KEY] === 'boolean') {
                token[TAB_NOTIFY_KEY] = tab[TAB_NOTIFY_KEY]
            }
            return token
        }
        const recover = rec.recoverTab.bind(rec)
        rec.recoverTab = async (token: any) => {
            const params = await recover(token)
            if (params && typeof token?.[TAB_NOTIFY_KEY] === 'boolean') {
                params.inputs = { ...params.inputs, [TAB_NOTIFY_KEY]: token[TAB_NOTIFY_KEY] }
            }
            return params
        }
    }

    /** 이 탭에서 알릴지: 탭에 정한 값 > 설정의 기본값 */
    isOn (tab: BaseTabComponent): boolean {
        return this.overrideOf(tab) ?? !!this.config.store.tabkit.runState.notify
    }

    overrideOf (tab: BaseTabComponent): boolean | undefined {
        const x = tab as any
        // 분할로 감싸기 전 토큰에서 온 탭은 값이 안쪽 pane에 있다
        const values = [x[TAB_NOTIFY_KEY], x.innerToken?.[TAB_NOTIFY_KEY], ...(x.getAllTabs?.() ?? []).map((p: any) => p[TAB_NOTIFY_KEY])]
        return values.find(v => typeof v === 'boolean')
    }

    /** 기본값과 같게 바꾸면 따로 정한 값을 지워 기본값을 다시 따른다 */
    async set (tab: BaseTabComponent, on: boolean): Promise<void> {
        const value = on === !!this.config.store.tabkit.runState.notify ? undefined : on
        const x = tab as any
        for (const o of [x, ...(x.getAllTabs?.() ?? [])]) {
            delete o[TAB_NOTIFY_KEY]
        }
        if (value !== undefined) {
            x[TAB_NOTIFY_KEY] = value
        }
        // 대기 탭·복원 불가 탭은 저장된 토큰으로 다시 열린다
        if (x.innerToken) {
            const { [TAB_NOTIFY_KEY]: _, ...rest } = x.innerToken
            x.innerToken = value === undefined ? rest : { ...rest, [TAB_NOTIFY_KEY]: value }
        }
        this.logger.log('tab-notify', { tab: tab.customTitle || tab.title, value: value ?? 'default' })
        this.zone.run(() => x.emitRecoveryStateChangedHint?.())
        await this.store.patchTabToken(tab, TAB_NOTIFY_KEY, value)
    }
}
