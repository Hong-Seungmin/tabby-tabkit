export type ConnectMode = 'on-activate' | 'immediate'
export type SaveScope = 'all' | 'current-tab' | 'current-group'
export type StartupAction = 'restore' | 'open-groups' | 'ask' | 'none'

/** 저장된 그룹에 들어 있는 탭 1개 */
export interface GroupTab {
    /** Tabby 내장 복원 토큰 (getFullRecoveryToken 결과, 분할 탭이면 app:split-tab 트리) */
    token: any
    connect: ConnectMode
}

/** 저장된 그룹 (이름 붙은 탭 묶음). 목록 순서가 단축키 1~9 슬롯 순서다 */
export interface SavedGroup {
    id: string
    name: string
    color: string
    tabs: GroupTab[]
    activeIndex: number
    favorite?: boolean
    createdAt?: string
    updatedAt: string
    lastUsedAt?: string
}

/** 열린 그룹 (탭바에 표시 중인 그룹) */
export interface OpenGroup {
    instanceId: string
    savedGroupId: string | null
    name: string
    color: string
    /** 접힌 그룹: 첫 탭(이름표)만 보이고 나머지 탭은 숨긴다 */
    collapsed?: boolean
}

/** 마지막 세션 스냅샷 */
export interface LastSession {
    savedAt: string
    reason: string
    tabs: { token: any, group: string | null }[]
    groups: OpenGroup[]
    activeIndex: number
}

/** 작업 공간: 이름 붙여 저장한 탭·그룹 전체 */
export interface Workspace {
    id: string
    name: string
    savedAt: string
    session: LastSession
}

/** 터미널 툴바 이름 규칙 (프로필별) */
export interface ToolbarProfileName {
    profileId: string
    name: string
}

/** 터미널 툴바 설정 */
export interface ToolbarConfig {
    /** 툴바 이름 바꾸기 사용 */
    enabled: boolean
    /** 기본 이름 형식. 빈 글자면 Tabby 원래 이름 (예: root@10.0.0.1:22) */
    format: string
    /** 프로필별 이름 형식 (기본 형식보다 우선) */
    profileNames: ToolbarProfileName[]
    /** 우클릭 → 복사할 때의 형식 (변수 사용) */
    copyFormat: string
    /** 프로필별 복사 형식 (기본 형식보다 우선). name 칸에 형식을 담는다 */
    copyProfileFormats: ToolbarProfileName[]
    /** 서버 정보 표시 */
    info: ServerInfoConfig
}

/** 툴바 서버 정보 항목: SSH 서버에서 command를 돌려 결과를 label과 함께 보인다 */
export interface ServerInfoItem {
    enabled: boolean
    label: string
    command: string
    /** 이 프로필에서만 (빈 글자면 모든 SSH 연결) */
    profileId: string
}

export interface ServerInfoConfig {
    enabled: boolean
    /** 갱신 주기 (초) */
    interval: number
    /** 명령 하나의 시간 제한 (초) */
    timeout: number
    /** 연결 유지 시간 표시 */
    showUptime: boolean
    items: ServerInfoItem[]
    /** 예시 이름을 영문으로 바꾸는 작업(0.10.1)을 마쳤다 */
    englishLabels: boolean
}

/** 자동 그룹 배정 규칙이 볼 값 */
export type AutoGroupField = 'host' | 'userHost' | 'profile' | 'profileGroup' | 'title'

/** 자동 그룹 배정 규칙: field 값이 pattern(정규식, 대소문자 무시)에 맞으면 group 이름의 그룹에 넣는다 */
export interface AutoGroupRule {
    enabled: boolean
    field: AutoGroupField
    pattern: string
    group: string
}

export interface AutoGroupConfig {
    enabled: boolean
    rules: AutoGroupRule[]
}

/** 모든 TabKit 알림의 공통 설정 */
export interface NotificationConfig {
    /** system: OS 알림(소리도 OS 설정), tabby: Tabby 창 안의 팝업 */
    method: 'system' | 'tabby'
    /** Tabby 팝업일 때만: 소리 내기 */
    sound: boolean
    /** Tabby 팝업일 때만: 소리 크기 0~100 */
    volume: number
}

/** 명령 상태 표시와 알림 */
export interface RunStateConfig {
    /** 보지 않는 탭에 실행 중 표시 */
    showRunning: boolean
    /** 입력을 기다리며 멈춘 명령을 따로 표시 */
    showWaiting: boolean
    /** 끝나면 탭을 볼 때까지 완료 표시 */
    showDone: boolean
    /** 표시와 함께 탭 이름 뒤에 걸린 시간 */
    showElapsed: boolean
    /** 알림 기본값. 탭마다 우클릭으로 바꿀 수 있다 (TabNotifyService) */
    notify: boolean
    /** 입력을 기다릴 때도 알림 */
    notifyWaiting: boolean
    /** 이 시간(초) 이상 걸린 명령만 완료 알림 */
    notifyMinSeconds: number
    /** 실행 중인 탭을 닫을 때 확인 */
    confirmClose: boolean
}

export interface TabKitConfig {
    saved: SavedGroup[]
    /** 종료할 때 열린 그룹의 상태를 저장된 그룹에 반영 */
    saveGroupsOnExit: boolean
    /** 시작할 때 할 일 (F1) */
    startupAction: StartupAction
    /** startupAction = open-groups일 때 열 저장된 그룹 id */
    startupGroups: string[]
    /** 그룹을 열 때 연결이 필요한 탭은 활성화될 때 연결 (대기 탭) */
    connectOnActivate: boolean
    /** 그룹 첫 탭을 끌면 그룹 전체가 이동 */
    dragGroupByHead: boolean
    /** 터미널 툴바 */
    toolbar: ToolbarConfig
    /** 자동 그룹 배정 */
    autoGroup: AutoGroupConfig
    /** 알림 공통 */
    notifications: NotificationConfig
    /** 명령 상태 */
    runState: RunStateConfig
    /** 작업 공간 */
    workspaces: Workspace[]
}
