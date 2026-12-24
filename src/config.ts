import { ConfigProvider } from 'tabby-core'
import { HOTKEY_DEFAULTS } from './providers/hotkeys.provider'

/** config.yaml의 `tabkit:` 기본값 (기획서 §6.3) */
export class TabKitConfigProvider extends ConfigProvider {
    defaults = {
        tabkit: {
            saved: [],
            saveGroupsOnExit: true,
            startupAction: 'restore',
            startupGroups: [],
            connectOnActivate: true,
            dragGroupByHead: true,
            workspaces: [],
            notifications: {
                method: 'system',
                sound: true,
                volume: 50,
            },
            runState: {
                showRunning: true,
                showWaiting: true,
                showDone: true,
                showElapsed: true,
                notify: false,
                notifyWaiting: true,
                notifyMinSeconds: 10,
                confirmClose: true,
            },
            autoGroup: {
                enabled: true,
                rules: [],
            },
            toolbar: {
                enabled: true,
                format: '',
                profileNames: [],
                copyFormat: '{host}',
                copyProfileFormats: [],
                info: {
                    enabled: false,
                    interval: 15,
                    timeout: 10,
                    showUptime: true,
                    items: [],
                    englishLabels: false,
                },
            },
        },
        hotkeys: HOTKEY_DEFAULTS,
    }
    platformDefaults = {}
}
