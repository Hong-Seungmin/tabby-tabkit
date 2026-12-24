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
            runState: {
                showRunning: true,
                showDone: true,
                notify: false,
                notifyMinSeconds: 10,
                notifyMethod: 'system',
                notifySound: true,
                notifyVolume: 50,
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
                },
            },
        },
        hotkeys: HOTKEY_DEFAULTS,
    }
    platformDefaults = {}
}
