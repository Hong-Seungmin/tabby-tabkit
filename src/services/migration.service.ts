import { Injectable } from '@angular/core'
import { ConfigService } from 'tabby-core'
import { TabKitLogService } from './log.service'

/** 0.2.0 이하(이름: Tab Groups)의 설정·기록을 TabKit으로 옮긴다 */
const LEGACY_CONFIG_KEY = 'tabGroups'
const LEGACY_HOTKEYS: Record<string, string> = {
    'tab-groups-menu': 'tabkit-menu',
    'tab-groups-save-all': 'tabkit-save-all',
    'tab-groups-save-group': 'tabkit-save-group',
    'tab-groups-toggle-collapse': 'tabkit-toggle-collapse',
    ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`tab-groups-open-${i + 1}`, `tabkit-open-group-${i + 1}`])),
}
const LEGACY_STORAGE: Record<string, string> = {
    'tabGroups.lastSession': 'tabkit.lastSession',
    'tabGroups.lastSessionHistory': 'tabkit.lastSessionHistory',
}

/** 0.10.0까지 '예시 넣기'가 화면 언어로 저장하던 서버 정보 이름 */
const OLD_INFO_LABELS = [
    { name: 'Load', command: /loadavg/, old: ['Last', 'Carga', 'Charge', '負荷', '부하', 'Нагрузка', '负载', '負載'] },
    { name: 'Memory', command: /\bfree\b/, old: ['Speicher', 'Memoria', 'Mémoire', 'メモリ', '메모리', 'Memória', 'Память', '内存', '記憶體'] },
    { name: 'Disk', command: /\bdf\b/, old: ['Festplatte', 'Disco', 'Disque', 'ディスク', '디스크', 'Диск', '磁盘', '磁碟'] },
    { name: 'Uptime', command: /\buptime\b/, old: ['Laufzeit', 'Tiempo activo', '稼働時間', '가동', 'Аптайм', '运行时间', '運作時間'] },
]

@Injectable({ providedIn: 'root' })
export class MigrationService {
    constructor (
        private config: ConfigService,
        private logger: TabKitLogService,
    ) { }

    /** 세션 복원이 localStorage를 읽기 전에 불러야 한다 */
    migrateStorage (): void {
        try {
            for (const [from, to] of Object.entries(LEGACY_STORAGE)) {
                const value = window.localStorage.getItem(from)
                if (value !== null) {
                    if (window.localStorage.getItem(to) === null) {
                        window.localStorage.setItem(to, value)
                    }
                    window.localStorage.removeItem(from)
                    this.logger.log('migrated-storage', from)
                }
            }
        } catch (e) {
            this.logger.log('migrate-storage-failed', String(e))
        }
    }

    /**
     * config.yaml의 옛 키를 옮긴다. Tabby 설정 객체(store)는 기본값에 있는 키만 보여 주므로
     * 옛 키는 원본 데이터(_store)에서 읽는다. 시작 동작보다 먼저 실행되도록 config.ready 직후에 부른다.
     */
    async migrateConfig (): Promise<void> {
        const raw: any = (this.config as any)._store
        if (!raw) {
            return
        }
        let changed = false
        const legacy = raw[LEGACY_CONFIG_KEY]
        if (legacy && typeof legacy === 'object') {
            const target = this.config.store.tabkit
            for (const [key, value] of Object.entries(legacy)) {
                if (key === 'saved' && Array.isArray(value)) {
                    // 이미 TabKit에 저장된 그룹이 있으면 이어 붙인다
                    const ids = new Set((target.saved ?? []).map((g: any) => g.id))
                    target.saved = [...target.saved ?? [], ...value.filter((g: any) => !ids.has(g.id))]
                } else if (key in target) {
                    target[key] = value
                }
            }
            delete raw[LEGACY_CONFIG_KEY]
            changed = true
        }
        // 0.4.0에서 없앤 옵션
        if (raw.tabkit && 'keepScrollback' in raw.tabkit) {
            delete raw.tabkit.keepScrollback
            changed = true
        }
        // 0.10.0에서 알림 공통 설정으로 옮긴 옵션
        const run = raw.tabkit?.runState
        for (const [from, to] of [['notifyMethod', 'method'], ['notifySound', 'sound'], ['notifyVolume', 'volume']]) {
            if (run && from in run) {
                this.config.store.tabkit.notifications[to] = run[from]
                delete run[from]
                changed = true
            }
        }
        // 0.10.1: 예시 이름은 영문이 기본이다. 한 번만 바꿔, 나중에 직접 정한 이름은 건드리지 않는다
        const info = this.config.store.tabkit.toolbar.info
        if (!info.englishLabels) {
            info.items = (info.items ?? []).map((item: any) => {
                const known = OLD_INFO_LABELS.find(x => x.old.includes(item.label) && x.command.test(item.command))
                return known ? { ...item, label: known.name } : item
            })
            info.englishLabels = true
            changed = true
        }
        const hotkeys = raw.hotkeys ?? {}
        for (const [from, to] of Object.entries(LEGACY_HOTKEYS)) {
            if (from in hotkeys) {
                const value = hotkeys[from]
                if (Array.isArray(value) && value.length) {
                    this.config.store.hotkeys[to] = value
                }
                delete hotkeys[from]
                changed = true
            }
        }
        if (changed) {
            await this.config.save()
            this.logger.log('migrated-config', { from: LEGACY_CONFIG_KEY })
        }
    }
}
