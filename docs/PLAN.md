# TabKit — 기획서 (v0.3)

> 플러그인 이름: **TabKit** (npm 패키지 `tabby-tabkit`). 2026-12-02에 Tab Groups(`tabby-tab-groups`)에서 **탭 관리** 플러그인으로 범위를 넓히며 이름을 바꿨다. 이 문서의 기능(탭 그룹·세션 복원)은 TabKit의 첫 기능 묶음이다.
> 대상: Tabby (Eugeny/tabby) v1.0.23x 이상, 데스크톱(Electron)
> 근거: Tabby 소스 `master@4f0654d` (2026-12-02) 분석 + 기존 플러그인 조사

---

## 0. 용어

| 용어 | 영문 (코드) | 뜻 |
|---|---|---|
| 저장된 그룹 | Saved Group (`SavedGroup`) | 이름 붙여 저장해 둔 탭 묶음. 상황별로 미리 만들어 둔다 |
| 열린 그룹 | Open Group (`OpenGroup`) | 지금 탭바에 표시 중인 그룹. 저장된 그룹을 열었거나 우클릭으로 새로 묶은 것 |
| 마지막 세션 | Last Session (`LastSession`) | 종료 직전의 전체 탭 상태. 그룹에 속하지 않은 탭도 포함 |
| 대기 탭 | Standby Tab (`StandbyTabComponent`) | 이름·색만 보여 주고 연결하지 않는 자리표시 탭. 활성화하면 실제 탭으로 바뀐다 |
| 복원 불가 탭 | Unrestorable Tab | 프로필이나 플러그인이 없어 복원하지 못한 탭의 자리표시 |

사용자에게 보이는 기능 이름: 세션 복원(Session Restore), 그룹으로 저장(Save as Group), 그룹 열기(Open Group), 그룹 관리(Group Manager), 활성화할 때 연결(Connect on Activate), 종료 시 그룹 저장(Save Groups on Exit), 그룹 표시(Group Indicators), 그룹 이동(Move Group)

---

## 1. 목표

**"종료 직전에 쓰던 Tabby를 그대로 다시 연출한다."**

1. 마지막 세션 복원: 탭 순서, 이름, 색, 아이콘, 고정(pin) 여부, 분할 배치, 각 탭의 프로필과 작업 폴더, 활성 탭을 그대로 되살린다.
2. 상황별 그룹: 탭 구성을 이름 붙인 그룹으로 저장해 두고("운영 점검", "개발", "장애 대응" 등) 상황에 맞는 그룹을 클릭 한 번이나 단축키로 연다.
3. 인증 분리: SSH처럼 인증이 필요한 탭은 저장된 인증정보가 있으면 자동으로 로그인한다. 없으면 **그 탭이 활성화될 때만** 인증 창을 띄워 다른 탭의 인증과 섞이지 않게 한다.
4. 다른 플러그인 설정 보존: 다른 플러그인이 탭마다 가진 설정도 구조적으로 가능한 범위에서 함께 저장하고 복원한다.

### 하지 않는 것 (Non-goals)
- 원격 셸의 **프로세스 상태**(실행 중이던 `top`, `vim`, 환경변수 등) 복원. 앱을 종료하면 SSH 연결과 PTY는 끊기므로 원천적으로 불가능하다.
- 탭이 열린 뒤 명령을 자동 입력하는 것("시작 명령", 재접속 명령 주입 등). Tabby가 제공하지 않는 동작을 플러그인이 터미널에 키 입력으로 흉내 내면 인증 전 입력, 프롬프트 오인식, 중복 실행 같은 부작용이 생긴다. **Tabby가 자체적으로 지원하는 범위만 다룬다.**
- 비밀번호를 플러그인이 직접 저장하는 것. 인증정보는 Tabby 기본 저장소(Vault / 비밀번호 저장소)에만 맡긴다.

---

## 2. 기존 조사에서 가져올 기능

| 출처 | 가져올 기능 | 이 기획에서의 형태 |
|---|---|---|
| tabby-workspace-manager | 탭 목록 YAML(title, color, profile) | 그룹 편집기의 **YAML 모드** + 가져오기/내보내기 (명령 자동 실행 `commands`는 **제외**) |
| 〃 | 시작할 때 기본 워크스페이스 실행 | 시작 동작 설정 (§3 F1) |
| 〃 | 앞의 5개 워크스페이스에 단축키 | 그룹 1~9번 단축키 + 그룹별 개별 단축키 |
| TabbySpaces | 분할 화면 시각 편집, pane별 profile/cwd | 그룹 편집기에서 분할 탭의 pane별 설정 (P1). 시작 명령은 **제외** |
| 〃 | 툴바 드롭다운으로 한 번에 실행 | 툴바 버튼 + 저장된 그룹 목록 드롭다운 |
| 〃 | 시작 시 여러 워크스페이스 자동 실행 | 시작 동작 "그룹 여러 개 열기" |
| Tabby 내장 `recoverTabs` | 탭 복원 토큰(RecoveryToken) 구조 | **복원 엔진으로 그대로 재사용** (§6) |
| Tabby 내장 "Saved layout" 프로필 | 분할 탭을 토큰째 저장 | 같은 방식으로 분할 탭을 저장 |
| tabby-workspaces (dpoposki, 2026-11 공개, 추가 발견) | 시작 시 워크스페이스 선택 창, 고정 탭 복원, 창 크기 기억 | 시작 동작 "물어보기"의 선택 창 UX 참고. **창 하나 = 워크스페이스** 방식이라 한 창 안의 여러 그룹과는 다르다. 시작 명령을 터미널에 입력하는 방식, 열 때 SSH를 한꺼번에 연결하는 방식은 **채택하지 않는다** |
| Tabby 내장 "Open all in group" (PR #11960) | 프로필 그룹 일괄 열기 | 프로필 그룹 → 저장된 그룹으로 변환 (P1) |

---

## 3. 기능 명세

우선순위: **P0** = MVP 필수 / **P1** = 1차 확장 / **P2** = 이후 검토

### F1. 세션 복원 — Session Restore (P0)
- 탭이 열리거나 닫히고, 순서·이름·색이 바뀌거나 앱이 종료될 때 "마지막 세션" 스냅샷을 자동 저장한다(디바운스 1초, 종료 직전 강제 저장).
- 시작 동작(설정):
  - `마지막 세션 복원` (기본값)
  - `기본 그룹 열기` (1개 또는 여러 개)
  - `물어보기`: 시작할 때 선택 창에 [마지막 세션 / 저장된 그룹 목록 / 빈 상태]를 보여 준다.
  - `아무것도 안 함`
- **내장 `recoverTabs`와 충돌 방지**: 둘 다 켜져 있으면 탭이 두 번 열린다. 플러그인이 감지하면 "내장 탭 복원을 끄고 이 플러그인을 사용하시겠습니까?"라고 묻고, 설정은 사용자가 확인한 뒤에만 바꾼다.
- 마지막 세션 기록을 최근 N개(기본 5개) 보관한다. 실수로 탭을 모두 닫고 종료했을 때도 이전 상태로 돌아갈 수 있다.

### F2. 그룹으로 저장 — Save as Group (P0)
- 저장 범위: `모든 탭` / `선택한 탭들`(체크 목록) / `현재 탭만`
- 같은 이름의 저장된 그룹이 있으면 덮어쓸지, 새로 만들지 묻는다.
- 스크롤백(화면 내용) 포함 여부: 기본값 꺼짐 (§5 참고)

### F3. 그룹 열기 — Open Group (P0)
- 열기 모드
  - `추가`: 지금 탭 뒤에 이어 붙인다 (기본값)
  - `교체`: 지금 탭을 모두 닫고 연다. 닫기를 막는 탭(실행 중인 프로세스 등)이 있으면 확인을 받는다.
  - `새 창` (P2: 멀티 윈도우 지원 범위 확인 필요)
- 그룹을 열면 저장 당시의 순서, 이름, 색, 아이콘, 고정 여부, 분할 배치, 활성 탭이 그대로 재현된다.
- **연결 방식** (그룹별, 탭별 설정, §4)
  - `활성화될 때 연결` (기본값): 탭을 처음 볼 때 연결과 인증을 시작한다.
  - `바로 열기` (0.7.1 구현): 열자마자 연결한다. Tabby는 포커스를 받은 적 없는 터미널을 연결하지 않으므로(§9 #1), 그룹을 열 때 실제 탭 pane에 Tabby의 화면 준비 신호(`frontendReady`)를 먼저 보내 Tabby의 연결 경로를 탄다. 판정: 회귀 26. 경위: `docs/POSTMORTEM-immediate-connect.md`

### F4. 그룹 관리 — Group Manager (P0 기본 / P1 고급)
Tabby 설정에 "Tab Groups" 탭을 추가한다.
- P0: 저장된 그룹 목록 (이름, 설명, 색, 탭 수, 마지막 사용 시각), 이름 변경, 복제, 삭제, 순서 변경, 단축키 지정
- P0: 그룹 안의 탭 목록 편집. 순서 드래그, 탭 이름, 색, 프로필 교체, 탭 삭제, 연결 방식
- P1: 로컬 탭의 작업 폴더(cwd) 지정 (Tabby 프로필의 기본 `cwd` 옵션을 그대로 사용)
- P1: YAML 편집 모드 (workspace-manager 방식, 고급 사용자용)
- P1: 분할 탭의 pane별 편집 (TabbySpaces 방식, 우선은 목록형 UI)
- P2: 그룹 폴더/태그 분류 (저장된 그룹이 많아질 때)

### F5. 실행 진입점 — "상황에 따라 빠르게" (P0)
| 진입점 | 동작 |
|---|---|
| 툴바 버튼 | 드롭다운: 즐겨찾기 그룹, 최근 그룹, "그룹으로 저장…" |
| 명령 팔레트(Selector) | `Tab Groups: 열기` 입력 후 이름으로 검색, 열기 모드 선택 |
| 단축키 | 그룹 1~9번 고정 슬롯 + 그룹별 개별 단축키, "그룹으로 저장" 단축키 |
| 탭 우클릭 메뉴 | "그룹에 추가 ▸ (열린 그룹 목록)", "선택한 탭으로 새 그룹 만들기" |
| 시작 시 | F1의 시작 동작 |

### F6. 인증·대화상자 처리 (P0) — §4에서 상세 설명 (SSH 외 기본 프로토콜 포함)

### F7. 다른 플러그인의 탭별 설정 보존 (P0 자동 / P1 어댑터) — §5에서 상세 설명

### F8. 가져오기/내보내기 및 동기화 (P1)
- 저장된 그룹을 YAML/JSON 파일로 내보내고 가져온다. 팀원과 운영용 그룹을 공유하는 용도다.
- 저장된 그룹은 Tabby 설정 파일(`config.yaml`)에 들어간다. 따라서 Tabby의 **설정 동기화**와 **설정 암호화(Vault)** 를 그대로 적용받는다.
- 프로필 그룹을 저장된 그룹으로 변환한다 ("Open all in group"의 확장판).

### F10. 종료 시 그룹 저장 — Save Groups on Exit (P0)
- 설정 `saveGroupsOnExit` (기본값 켜짐)
  - **켜짐**: Tabby를 끌 때 열려 있는 각 그룹의 현재 상태를 저장된 그룹에 덮어쓴다. 저장 대상은 탭 구성, 순서, 이름, 색, 분할 배치, 활성 탭이다.
  - **꺼짐**: 저장된 그룹은 마지막으로 직접 저장한 상태 그대로 두고 종료한다.
- 이 옵션과 상관없이 "마지막 세션"(F1)은 항상 저장한다. 저장된 그룹 원본만 보호하는 옵션이다.
- 저장된 그룹과 연결되지 않은 열린 그룹(우클릭으로 새로 묶은 그룹 등)은 덮어쓸 대상이 없으므로 마지막 세션에만 남는다.
- 그룹의 탭을 모두 닫은 채 종료하면 저장된 그룹을 비우지 않고 그대로 둔다.
- 구현: `AppService.closeWindow()`를 감싸 기존 종료 흐름보다 먼저 저장한다. 창 닫기 버튼과 메뉴 종료가 모두 이 경로를 지난다.
- 그룹 우클릭 메뉴의 "현재 상태를 저장된 그룹에 반영"으로 언제든 수동 저장도 할 수 있다.

### F11. 그룹 표시 — Group Indicators (P0)
- 같은 그룹의 탭은 상단에 **그룹 색 막대**를 표시하고 옅은 그룹 색 배경을 깐다.
- 그룹 첫 탭에는 **그룹 이름표**(색 배경 칩)를 붙이고, 그룹 양 끝에는 간격을 둬 경계를 표시한다.
- 탭에 마우스를 올리면 `[그룹명] 탭 이름` 툴팁을 보여 준다.
- 탭 자체의 색(사용자 지정 탭 색)은 그대로 유지한다. 그룹 색과 탭 색이 함께 보인다.
- 구현: Tabby 탭바에는 꾸미기 API가 없다. 그래서 `tab-header` DOM에 class와 CSS 변수를 달고 플러그인 전용 스타일시트를 주입한다. `tabsChanged$`와 MutationObserver로 다시 적용한다.
  - 위험: Tabby가 탭바 DOM 구조를 바꾸면 깨진다. 해당 선택자는 한 파일에 모아 두고 버전별로 점검한다.

### F12. 그룹 이동 — Move Group (P0)
- **그룹 첫 탭(이름표가 있는 탭)을 끌면 그룹 전체가 함께 이동**한다. 다른 그룹 한가운데에 놓으면 그 그룹 뒤로 밀어 그룹이 섞이지 않게 한다.
- 그룹 안의 다른 탭을 끌면 그 탭 하나만 이동하며 소속은 Chrome 탭 그룹처럼 정한다.
  - 같은 그룹의 두 탭 사이에 놓으면 그 그룹에 **합류**한다.
  - 자기 그룹 탭과 이웃하지 않는 곳에 놓으면 그룹에서 **빠진다**.
- 새 탭이 그룹 한가운데에 열리면 그 그룹에 합류한다.
- 우클릭 메뉴: 그룹에 추가, 그룹에서 빼기, 그룹 이름 변경, 그룹 전체 닫기
- 구현: 기본 드래그(cdk drag-drop)가 끝난 뒤 `tabsChanged$`에서 이동한 탭을 찾는다. 그 탭이 그룹 첫 탭이면 나머지 멤버를 바로 뒤로 재배치한다.
  - 한계: 드래그하는 **도중**에는 첫 탭 하나만 움직이는 것처럼 보이고, 놓는 순간 그룹 전체가 따라온다.

### F9. 복원 실패 처리 (P0)
- 프로필이 삭제되었거나 해당 플러그인이 제거되어 복원할 수 없는 탭은 **버리지 않는다**. "복원 불가 탭" 자리표시로 열고 원인과 [다시 시도 / 그룹에서 제거] 버튼을 보여 준다.
- 저장된 토큰은 그대로 유지한다. 플러그인을 다시 설치하면 복원할 수 있다.

---

## 4. 인증·대화상자 처리 설계

### 4.1 기본 프로토콜별 조사 결과
조사 범위: Tabby 1.0.234 소스(`v1.0.234` 태그) 중 기본 포함 플러그인 전체(`tabby-ssh`, `tabby-telnet`, `tabby-serial`, `tabby-local`, `tabby-electron`, `tabby-core`, `tabby-terminal`, `tabby-auto-sudo-password`). 근거: 실측 = PoC에서 직접 확인, 소스 = 코드로만 확인

**공통**: 로컬·SSH·Telnet·Serial 터미널 모두 탭이 **처음 포커스를 받아 화면에 붙은 뒤**(`onFrontendReady`) 세션을 시작한다. 그래서 탭을 연 것만으로는 연결하지 않는다 (실측: SSH 5개 중 활성 탭 1개만 접속). 단, 분할 탭은 활성화되면 **안쪽 pane이 모두 동시에** 시작한다 (실측).

| 프로토콜 | 연결 때 뜰 수 있는 창 | 창 형태 | 근거 | 조치 |
|---|---|---|---|---|
| **SSH** | 호스트 키 확인 | 앱 전체 모달 | 실측 | 대기 탭 |
| | 사용자명 입력 (프로필에 user 없을 때) | 앱 전체 모달 | 소스 | 대기 탭 |
| | 비밀번호 입력 (저장 안 됨) | 앱 전체 모달 + Remember 체크 | 실측 | 대기 탭 |
| | 개인키 암호 입력 | 앱 전체 모달 | 소스 | 대기 탭 |
| | keyboard-interactive (OTP 등) | **탭 안 패널** | 소스 | 탭 안에 뜨므로 섞이지 않음 |
| | 점프 호스트 인증 | 위와 같은 모달 (점프 호스트 세션도 같은 코드 사용) | 소스 | 대기 탭 |
| **Telnet** | 없음. 로그인은 서버가 보내는 `login:` 텍스트에 터미널 안에서 입력 | 탭 안 | 소스 | 대기 탭 (네트워크 연결 시점 통일) |
| **Serial** | 없음. 포트 열기 실패는 탭 안에 에러로 출력. 보레이트 선택 창은 **보레이트 없는 프로필로 새 탭을 만들 때만** 뜨고 복원 경로에서는 안 뜸 | — | 소스 | 대기 탭 (포트를 백그라운드에서 점유하지 않도록) |
| **로컬 셸** | 없음 | — | 실측 | 대기 탭 불필요 |
| **로컬 셸 (관리자 권한 실행)** | **Windows UAC 창** (`UAC.exe`로 실행) | OS 보안 창 | 소스 | 대기 탭 (PoC 코드 반영, 실측 안 함: 실제 UAC 창이 뜨므로) |
| **Vault 잠금 해제** | 저장된 비밀번호를 처음 꺼낼 때 Vault 암호 입력 | 앱 전체 모달, 입력 후 지정한 시간 동안 기억 | 소스 | 그대로 둠. 탭이 하나씩 연결되면 한 번만 뜸 |
| **sudo 비밀번호 자동 입력** (기본 플러그인 tabby-auto-sudo-password) | 원격 `sudo` 프롬프트를 감지해 저장된 비밀번호 입력. Vault 잠금 해제 창을 부를 수 있음 | — | 소스 | 연결 후에만 동작하므로 대기 탭으로 충분 |
| **탭 닫기 확인** (실행 중인 프로세스·연결) | "닫을까요?" | OS 메시지 박스 | 소스 | "교체" 열기 모드와 종료 시 뜰 수 있음. 플러그인은 Tabby 판단을 그대로 따른다 |

### 4.2 설계: 대기 탭 (Standby Tab)
Tabby 동작에만 기대지 않고 플러그인이 연결 시점을 보장한다. 대상은 SSH, Telnet, Serial, 관리자 권한 로컬 셸, 그리고 이들을 하나라도 포함한 분할 탭이다.

1. 그룹을 열 때 대상 탭은 실제 탭 대신 **자리표시 탭**으로 연다. 저장된 이름, 색, 아이콘, 고정 여부를 그대로 표시하고, 연결하지 않는다.
2. 사용자가 그 탭을 **처음 활성화**하면 같은 위치에서 실제 탭으로 바꾼다. 경로는 `TabRecoveryService.recoverTab()` → `TabsService.create()` → `addTabRaw(index)` → 자리표시 탭 닫기다.
3. 실제 탭은 곧바로 포커스를 받으므로 연결과 인증 창이 **그 탭이 보이는 상태에서만** 일어난다.
4. 인증정보가 저장돼 있으면 Tabby가 자동 로그인한다 (실측). 플러그인은 인증 과정에 끼어들지 않는다.

### 4.3 탭 섞임 방지 — 실측 결과
| 상황 | 결과 | 플러그인 조치 |
|---|---|---|
| 인증 창이 떠 있을 때 Ctrl+Tab | **전환되지 않음** (창이 없으면 정상 전환됨을 대조 확인) | 필요 없음 |
| 인증 창이 떠 있을 때 다른 탭 클릭 | 탭은 바뀌지 않고 인증 창이 **취소됨**. Tabby가 같은 탭에 다시 인증 창을 띄움 | 필요 없음. 문서에 "바깥 클릭 = 인증 취소"로 안내 |
| 분할 탭 안에 인증이 필요한 pane이 여럿 | 동시에 연결되어 인증 창이 **겹쳐** 뜸. 창마다 `user@host` 표시 | **한계로 둔다.** pane 단위 지연은 분할 탭 내부 구조를 바꿔야 해서 억지 구현에 해당한다 |
| Vault 잠금 해제 창이 동시에 두 번 | 분할 탭 안에서만 가능 (Tabby가 첫 입력 전 동시 요청을 막지 않음) | 한계로 둔다 |

---

## 5. 저장 범위 — 무엇이 복원되나

### 5.1 항목별 저장 방법

| 항목 | 저장 | 방법 / 출처 |
|---|---|---|
| 탭 순서, 활성 탭 | ✅ | 플러그인이 기록 |
| 탭 이름 (사용자 지정 이름, 이름 표시 여부, 동적 제목 끄기) | ✅ | `getFullRecoveryToken`: `tabCustomTitle`, `tabCustomTitleVisible`, `disableDynamicTitle` |
| 탭 색 / 아이콘 / 고정 | ✅ | 〃 `tabColor`, `tabIcon`, `tabPinned` |
| 분할 배치 (방향, 비율, 중첩) | ✅ | `app:split-tab` 토큰: `orientation`, `ratios`, `children` |
| 프로필 (SSH, 로컬, 시리얼, 텔넷 등) | ✅ | 토큰의 `profile`. §5.2 참고 |
| 작업 폴더 (로컬) | ✅ | 로컬 탭 토큰이 cwd를 기록 |
| 작업 폴더 (SSH) | △ | 프로필의 `rememberCwd`가 켜져 있고, 원격 셸이 OSC 1337로 cwd를 알려 줄 때만 |
| 스크롤백 (화면 내용) | △ 옵션 | `includeState: true`일 때 `savedState`. 용량이 커서 **마지막 세션에만 기본 적용**하고 저장된 그룹은 기본 꺼짐 |
| 다른 플러그인 탭 | ✅ 자동 | 그 플러그인이 `TabRecoveryProvider`를 제공하면 토큰에 포함 |
| 다른 플러그인의 **프로필 단위** 설정 | ✅ 자동 | 프로필 객체(`profile.options` 등)에 들어 있으면 토큰에 포함 |
| 다른 플러그인의 **탭 실행 중 상태** | △ 어댑터 | §5.3 |
| 원격 프로세스 상태, 환경변수 | ❌ | 불가능 (Non-goal) |
| 비밀번호, 키 암호 | ❌ (의도적) | Tabby 저장소에 맡김. 토큰에서 비밀 필드를 제거하고 저장 |

### 5.2 프로필은 "참조 + 덮어쓰기"로 저장
내장 토큰은 프로필 객체 전체를 복사본으로 저장한다. 그래서 나중에 프로필의 호스트를 바꾸면 저장된 그룹에는 옛 값이 남는다. 이를 막기 위해 다음과 같이 저장한다.
- `profileRef`(프로필 id)와 `overrides`(cwd 등 탭에서 바뀐 값)를 저장하고, 원본 복사본도 함께 보관한다.
- 열 때는 **현재 프로필 + overrides**로 만든다. 프로필이 삭제되었으면 복사본으로 열고 "원본 프로필 없음" 표시를 한다.
- 이름 없는 빠른 연결(quick connect) 탭은 참조할 프로필이 없으므로 복사본만 사용한다.

### 5.3 다른 플러그인의 탭별 설정 — 3단계
1. **자동 (P0)**: 별도 작업 없이 저장된다.
   - 자체 탭 종류와 `TabRecoveryProvider`를 가진 플러그인
   - 설정을 프로필에 저장하는 플러그인
   - 위 두 경우는 내장 복원 엔진을 그대로 쓰므로 함께 저장된다.
2. **어댑터 API (P1)**: 플러그인이 `TerminalDecorator` 등으로 탭에 붙여 메모리에만 들고 있는 상태는 Tabby에 표준 저장 API가 없다. 그래서 이 플러그인이 확장 지점을 공개한다.
   ```ts
   export abstract class TabStateContributor {
       abstract id: string                       // 예: 'tabby-highlight'
       abstract capture (tab: BaseTabComponent): Promise<any | null>
       abstract restore (tab: BaseTabComponent, data: any): Promise<void>
   }
   ```
   - 다른 플러그인 작성자가 구현하거나, 자주 쓰는 플러그인용 어댑터를 이 플러그인에 직접 넣는다.
   - 데이터는 토큰의 `x-tab-groups.contrib[id]`에 저장한다. 해당 플러그인이 없으면 무시하되 지우지 않는다.
   - **할 일**: 사용자가 실제로 쓰는 플러그인 목록을 받아 어떤 탭별 상태를 가지는지 조사하고, 어댑터 대상을 고른다.
3. **불가**: 상태를 외부에서 접근할 수 없는 곳(클로저, 비공개 필드)에만 두는 플러그인. 문서에 "미지원"으로 명시한다. 비공개 필드를 억지로 읽는 방식은 버전마다 깨지므로 하지 않는다.

---

## 6. 아키텍처

### 6.1 사용하는 Tabby 공개 API (`tabby-core`에서 export됨)
| API | 용도 |
|---|---|
| `TabRecoveryService.getFullRecoveryToken / recoverTab` | 탭 → 토큰 변환, 토큰 → 탭 복원 (핵심 엔진) |
| `AppService` (`tabs`, `activeTab`, `tabsChanged$`, `tabOpened$`, `addTabRaw`, `selectTab`, `closeTab`) | 탭 목록 관찰, 배치, 활성화 |
| `TabsService.create` | 복원 파라미터로 탭 인스턴스 생성 |
| `ProfilesService` (`getProfiles`, `getProfileGroups`, `newTabParametersForProfile`) | 프로필 참조 해석, 프로필 그룹 → 저장된 그룹 변환 |
| `ConfigProvider` / `ConfigService` | 저장된 그룹을 `config.yaml`에 저장 (동기화·암호화 적용) |
| `ToolbarButtonProvider` | 툴바 드롭다운 |
| `HotkeyProvider` / `HotkeysService` | 단축키 |
| `TabContextMenuItemProvider` | 탭 우클릭 메뉴 |
| `SelectorService` | 명령 팔레트 방식 선택 창 |
| `SettingsTabProvider` (tabby-settings) | 관리 화면 |
| `TabRecoveryProvider` | 대기 탭(`StandbyTabComponent`) 자체도 복원 가능하게 등록 |

### 6.2 모듈 구성 (M1 목표 구조)
M1 첫 단계로 PoC의 단일 서비스를 아래 구조로 나눴다 (브랜치 `m1/module-split`, 회귀 시나리오 `tools/harness/scenarios/regression-1.js` 통과). 탭 순서 추적은 `TabOrderService`로 따로 뺐다.
```
tabby-tab-groups/
├─ src/
│  ├─ index.ts                         # TabGroupsModule, provider 등록
│  ├─ config.ts                        # TabGroupsConfigProvider (설정 루트 `tabGroups:`)
│  ├─ models.ts                        # SavedGroup, GroupTab, OpenGroup, LastSession
│  ├─ services/
│  │  ├─ groupStore.service.ts         # GroupStoreService: 저장된 그룹 추가·수정·삭제, 가져오기/내보내기
│  │  ├─ groupRuntime.service.ts       # GroupRuntimeService: 열린 그룹, 탭의 소속, 합류·이탈 규칙
│  │  ├─ tabSnapshot.service.ts        # TabSnapshotService: 탭 → 복원 정보 (비밀 필드 제거, 프로필 참조)
│  │  ├─ groupOpener.service.ts        # GroupOpenerService: 그룹 열기 (추가/교체, 대기 탭, 활성 탭)
│  │  ├─ sessionRestore.service.ts     # SessionRestoreService: 마지막 세션 자동 저장·기록·시작 동작
│  │  ├─ exitGuard.service.ts          # ExitGuardService: 종료 직전 저장 (closeWindow 감싸기)
│  │  ├─ tabBarDecorator.service.ts    # TabBarDecorator: 그룹 색 막대·이름표
│  │  ├─ groupDragHandler.service.ts   # GroupDragHandler: 그룹 단위 드래그
│  │  ├─ tabOrder.service.ts           # TabOrderService: 탭 순서 추적·재배치 (moveTabToIndex 대체)
│  │  ├─ log.service.ts                # 디버그 로그 (window.__tabGroups.debugLog)
│  │  ├─ tabGroups.service.ts          # 시작점: 각 서비스 설치
│  │  └─ contributors.service.ts       # TabStateContributor 실행 (예정)
│  ├─ components/
│  │  ├─ standbyTab.component.ts       # StandbyTabComponent: 대기 탭
│  │  ├─ unrestorableTab.component.ts  # UnrestorableTabComponent: 복원 불가 탭 (예정)
│  │  └─ groupManager.component.ts     # GroupManagerComponent: 설정 화면 (예정)
│  ├─ providers/                       # 툴바, 단축키, 탭 우클릭 메뉴, 설정 탭, 복원
│  └─ api.ts                           # TabStateContributor (다른 플러그인에 공개)
└─ docs/PLAN.md
```

### 6.3 데이터 모델
```ts
interface SavedGroup {               // 저장된 그룹
    id: string
    name: string
    description?: string
    color: string
    hotkeySlot?: number              // 1~9
    openMode: 'append' | 'replace'
    tabs: GroupTab[]
    activeIndex: number
    createdAt: string
    updatedAt: string
    lastUsedAt?: string
}

interface GroupTab {
    token: RecoveryToken             // 내장 토큰 (분할 탭이면 app:split-tab 트리)
    profileRef?: string              // 단일 터미널 탭일 때 프로필 id
    overrides?: { cwd?: string }     // Tabby 프로필 기본 옵션만
    connect: 'on-activate' | 'immediate'
    contrib?: Record<string, any>    // P1: TabStateContributor 데이터
}

interface OpenGroup {                // 열린 그룹 (런타임)
    instanceId: string
    savedGroupId: string | null      // 저장된 그룹과 연결되지 않았으면 null
    name: string
    color: string
}
```
설정 (`config.yaml`의 `tabGroups:`)
| 키 | 기본값 | 기능 |
|---|---|---|
| `saved` | `[]` | 저장된 그룹 목록 |
| `restoreLastSession` | `true` | 세션 복원 (F1) |
| `saveGroupsOnExit` | `true` | 종료 시 그룹 저장 (F10) |
| `connectOnActivate` | `true` | 활성화할 때 연결 (F6) |
| `dragGroupByHead` | `true` | 그룹 이동 (F12) |
| `keepScrollback` | `false` | 마지막 세션에 스크롤백 포함 |
- 저장된 그룹(스크롤백 제외)은 `config.store.tabGroups.saved`에 저장한다.
- 마지막 세션 기록과 스크롤백은 용량이 커서 설정 파일에 넣지 않는다. 플러그인 전용 파일 또는 `localStorage`에 저장한다 (PoC에서 결정).

### 6.4 저장된 그룹 YAML 예 (가져오기/내보내기, 편집기 YAML 모드)
```yaml
name: 운영 점검
color: '#e74c3c'
hotkeySlot: 1
openMode: append
activeIndex: 0
tabs:
  - title: DB-primary
    color: '#03fccf'
    profile: prod-db-01          # 프로필 이름 또는 id
    connect: on-activate
  - title: WEB
    profile: prod-web-01
  - title: 로컬
    profile: PowerShell
    cwd: C:\work\ops
```
YAML로 작성한 탭은 열 때 프로필에서 토큰을 만든다. UI로 저장한 그룹은 토큰을 그대로 보존한다(분할 배치 포함).

---

## 7. 구현하지 않는 영역 / 한계

| 항목 | 이유 | 대안 |
|---|---|---|
| 원격 셸 프로세스·세션 상태 복원 | 앱 종료 시 연결 종료 | 없음 (지원하지 않음) |
| 탭이 열린 뒤 명령 자동 입력 | Tabby 기능이 아니며 키 입력 흉내는 부작용 위험 | 없음 (지원하지 않음) |
| 로컬 PTY 이어 쓰기 | `restoreFromPTYID`는 같은 앱 실행 안에서만 유효 | 스크롤백 복원 + cwd 복원 |
| 인증 창을 탭 내부로 옮기기 | SSH 인증 모달은 tabby-ssh 내부 구현 | 대기 탭으로 시점 제어 (§4) |
| 다른 플러그인의 비공개 상태 | 공개 API 없음 | 어댑터 API |
| 여러 창 동시 복원 | 내장 복원도 메인 창만 지원 | P2 검토 |
| 웹 버전(tabby-web) | 파일·PTY 차이 | 데스크톱 우선 |

---

## 8. 마일스톤

| 단계 | 범위 | 완료 기준 |
|---|---|---|
| **M0 PoC** (1주) | §9 검증 항목 | 각 항목 결론 기록, 설계 수정 |
| **M1 MVP** | F1, F2, F3(추가/교체), F5(툴바·팔레트·단축키 1~9), F6 대기 탭, F7 자동 단계, F9, F10 종료 시 자동 저장, F11 그룹 표시, F12 그룹 드래그 | 로컬·SSH 혼합 10개 탭 + 분할 탭 1개를 종료 후 재시작해 그대로 재현. 인증정보 없는 SSH 탭은 활성화할 때만 인증 창 표시 |
| **M2** | F4 고급(cwd, YAML, pane 편집), F7 어댑터 API, F8 | 실제 사용하는 플러그인 2개 이상의 탭별 설정 왕복 저장 |
| **M3** | 새 창 열기, 그룹 분류, 미리 연결 옵션 등 P2 | — |

---

## 9. PoC 결과 (M0, 2026-12-02)

**환경**
- 사용 중인 portable Tabby **1.0.234**를 복사해 설정을 완전히 분리한 인스턴스를 띄웠다.
- 로컬 테스트 SSH 서버(127.0.0.1:2222)를 두고 접속과 인증 시도를 시각과 함께 기록했다.
- 원격 디버깅(CDP)으로 실제 마우스·키보드 입력을 보내 검증했다.
- PoC 코드: `src/` (`tabGroups.service.ts`, `standbyTab.component.ts`, `providers.ts`). 당시 이름은 Session Sets였고 이후 Tab Groups로 바꿨다.

| # | 항목 | 결과 | 설계 반영 |
|---|---|---|---|
| 1 | 탭을 연속으로 열 때 백그라운드 SSH 탭이 연결되는가 | **안 된다.** 활성화할 때 연결을 꺼도 5개 탭 중 **활성 탭 1개만** 접속했다. 인증정보가 필요 없는 탭(auto1)도 활성화 전에는 접속하지 않았다. Tabby 1.0.234는 터미널이 처음 포커스를 받을 때 연결한다. | 대기 탭은 "Tabby 동작에 기대지 않는 보장 장치"로 유지한다(버전 변화 대비, 탭이 가벼워짐). 대신 **"즉시 연결" 옵션은 탭을 잠깐씩 활성화해야 가능**하므로 P2로 내린다. |
| 2 | 대기 탭 → 실제 탭 교체 | ✅ 같은 위치에서 바뀐다. 이름, 탭 색, 그룹 소속이 유지된다. 클릭한 탭만 접속했다(user3). | — |
| 3 | 분할 탭 안에 SSH pane 2개 | ⚠️ 분할 탭을 활성화하면 **두 pane이 동시에 접속**하고 비밀번호 창이 **2개 겹쳐** 뜬다(user2, user3). 창마다 `Password for user@host`가 표시되어 구분은 된다. | 한계로 명시한다. 개선안(P1): 분할 탭 안의 pane도 지연 pane으로 만들어 하나씩 연결 |
| 4 | 인증 창이 떠 있을 때 탭 전환 | ✅ **Ctrl+Tab이 막힌다.** 대조 실험: 창이 없을 때는 정상 전환된다. 마우스로 다른 탭을 클릭하면 탭은 바뀌지 않고 인증 창이 취소되며, Tabby가 같은 탭에 다시 인증 창을 띄운다. → **다른 탭과 섞이지 않는다.** | 별도 차단 로직이 필요 없다. 바깥 클릭 = 인증 취소라는 점만 안내한다. |
| 5 | 인증정보가 있으면 자동 로그인 | ✅ 인증 불필요 계정(auto1)은 활성화하자 인증 창 없이 바로 로그인했다. | — |
| 6 | 종료 시 그룹 자동 저장 (F10) | ✅ **켜짐**: 탭 이름 변경, 탭 제거, 외부 탭 합류가 저장된 그룹에 반영됐다. **꺼짐**: 그룹에서 탭을 뺐지만 저장된 그룹은 그대로였다. 인증 창이 떠 있는 상태에서도 종료와 저장이 됐다. | — |
| 7 | 재시작 복원 (F1) | ✅ 순서, 변경한 이름, 탭 색, 그룹 소속과 표시, 활성 탭(로컬 cmd)이 그대로 복원됐다. SSH 탭 5개는 모두 대기 탭이라 **시작 직후 SSH 접속 0건**이었다. 종료할 때마다 기록이 쌓인다(최대 5개). | — |
| 8 | 그룹 표시와 드래그 (F11, F12) | ✅ 그룹 색 막대와 첫 탭 이름표가 표시된다. 첫 탭을 끌면 그룹 전체가 이동했다. 그룹 탭을 밖으로 끌면 그룹에서 빠지고, 외부 탭을 그룹 사이에 놓으면 합류했다. | 드래그 중에는 한 탭만 보이는 한계 |
| 9 | 스크롤백 크기 | 새로 연 cmd 탭 기준 토큰 2.2KB → 스크롤백 포함 2.4KB. 기록이 길면 커진다. | 마지막 세션은 localStorage에 저장한다. 저장된 그룹에는 기본적으로 넣지 않는다. |
| 10 | 내장 탭 복원과의 충돌 | 내장 `recoverTabs`가 켜져 있으면 플러그인 복원을 건너뛰고 안내한다(코드만 구현, 실측 안 함). 사용자 설정은 현재 `recoverTabs: false` | — |

**PoC에서 발견해 수정한 문제**
- **빈 분할 탭 저장**: 분할 탭은 화면에 붙은 뒤에야 안쪽 pane을 복원한다. 그 전에 저장하면 pane 없는 탭이 저장된다. → 아직 복원 전이면 원래 토큰을 쓰도록 수정했다(`captureTab`).
- **빠른 선택 창 순서**: 그룹 이름으로 검색하면 "삭제" 항목이 먼저 잡힐 수 있었다. → 열기 항목을 위로 올리고 삭제는 확인을 받도록 수정했다.
- **package.json `author` 누락**: 없으면 Tabby가 플러그인을 로드하지 못한다.
- **API 버전 차이**: 1.0.234에는 master에 있는 `moveTabToIndex`, `restartTab`이 **없다**. 순서 변경은 `app.tabs`를 직접 재배치한 뒤 `emitTabsChanged()`로 처리하고, 탭 교체는 직접 구현했다.

**남은 확인 사항**
- 시리얼/텔넷 탭, 다른 플러그인 탭(tabby-rdp 등)의 대기 탭 왕복 저장
- 여러 창을 열었을 때의 동작 (현재 메인 창만 대상)
- Tabby 1.0.238(최신) 호환성

---

## 10. 결정이 필요한 사항

- [x] 플러그인 이름 확정: **Tab Groups** (`tabby-tab-groups`)
- [ ] 그룹 열기 기본 모드: `추가` vs `교체`
- [ ] 마지막 세션에 스크롤백을 기본 포함할지
- [ ] 어댑터 대상 플러그인 확정. 사용 중인 portable Tabby의 플러그인은 tabby-highlight, tabby-highlight-pane, tabby-save-output, tabby-server-stats, tabby-backslash-newline, tabby-rdp, terminus-cloud-settings-sync 이다. 이 중 탭별 상태를 갖는 것을 M2에서 조사한다.
- [ ] 배포 방식: npm 공개 (Tabby 플러그인 관리자에 노출) vs 사내 전용

---

## 11. 구현 현황 (v0.1.0, 2026-12-02)

| 기능 | 상태 | 비고 / 기획 대비 변경 |
|---|---|---|
| F1 세션 복원 | ✅ | 시작 동작 4가지(복원 / 지정한 그룹 / 물어보기 / 없음), 이전 세션 기록 5개 |
| F2 그룹으로 저장 | ✅ | 범위: 모든 탭 / 현재 탭 / 현재 그룹. "선택한 탭 여러 개" 대신 우클릭 → 그룹에 추가로 묶는다 |
| F3 그룹 열기 | ✅ | 추가/교체. 이미 열린 그룹은 다시 열지 않고 이동. 새 창 열기는 P2로 유지 |
| F4 그룹 관리 | ✅ | Settings → Tab Groups. YAML 편집 모드 대신 화면 편집 + JSON 가져오기/내보내기 |
| F5 실행 진입점 | ✅ | 툴바, 명령 팔레트, 단축키(메뉴·저장 2종·슬롯 1~9, 기본 키 없음), 탭 우클릭 |
| F6 인증·대화상자 | ✅ | 대기 탭 범위를 넓혔다: 일반 로컬 셸을 **제외한 모든 탭 종류** (RDP 등 다른 플러그인 탭 포함) |
| F7 다른 플러그인 상태 | ✅ | 자동 단계 + `TabStateContributor` API. 사용 중인 플러그인은 어댑터가 필요 없음 (§5.3 조사) |
| F8 가져오기/내보내기 | ✅ | YAML 대신 **JSON** (Tabby 런타임에 js-yaml을 쓸 수 있다는 보장이 없음). 프로필 그룹 → 그룹 변환 포함 |
| F9 복원 불가 탭 | ✅ | 토큰 보관, 다시 시도 |
| F10 종료 시 그룹 저장 | ✅ | |
| F11 그룹 표시 | ✅ | 우클릭으로 그룹 색 변경 추가 |
| F12 그룹 이동 | ✅ | 드래그 도중에는 한 탭만 보이는 한계 유지 |
| §5.2 프로필 참조 | ✅ | 같은 id의 현재 프로필 사용, 저장본 cwd 유지 |
| "즉시 연결" (탭별 "바로 열기", 전역 "활성화할 때 연결" 끔) | ✅ 0.7.1 | 0.7.0까지는 화면에 내놓고도 동작하지 않았다 (§9 #1, `docs/POSTMORTEM-immediate-connect.md`). 0.7.1부터 실제 탭은 보이지 않아도 연결·시작한다. 회귀 26 |
| 명령 실행 상태 표시·완료 알림 | ✅ 0.8.0 | `RunningWatchService`. 터미널이 받은 신호만 읽는다. 근거와 한계: `docs/PLAN-running-indicator.md`. 회귀 27, 27b. 알림 방식 선택은 0.9.0, 회귀 28 |
| 입력 대기·경과 시간·탭별 알림·닫기 확인, 설정 "알림" 탭 | ✅ 0.10.0 | `RunningWatchService`, `TabNotifyService`(토큰 필드 `tkNotify`), `CloseGuardService`. 회귀 29(그룹), 29b(닫기), 29c(설정·이전), 29d(그룹 없는 탭) |
| 분할 탭 pane 단위 대기 | ✖ 하지 않음 | 분할 탭 내부 구조를 바꿔야 해서 억지 구현에 해당한다 |
| 새 창으로 그룹 열기, 그룹 폴더/태그 | ⏸ P2 | |

**품질 장치**
- CI가 typecheck(Tabby 1.0.231 타입), 템플릿 정적 검사, build를 실행한다.
- 회귀 시나리오 1~4를 별도 데스크톱 Tabby 1.0.234에서 CDP로 실행한다.

## 배포 전 확인 (0.7.1부터, `docs/POSTMORTEM-immediate-connect.md`)
1. 사용자에게 동작을 약속하는 선택지·문구(연결, 시작, 저장, 복원 등)마다, 그 결과를 `assert`로 판정하는 회귀 시나리오가 있다. 문구나 툴팁이 있는지 보는 것은 판정이 아니다.
2. 새 기능의 시나리오는 기능을 뺀 코드에서 실패하는 것을 한 번 확인한다.
3. 이 문서의 한계·보류 항목(⏸, "한계", "P2", "안 된다")을 화면 선택지·문구와 대조한다. 보류한 기능은 화면에 내놓지 않는다.
4. 번역 전에 영어·한국어 원문이 실제 동작과 맞는지 확인한다. 번역 검토는 언어 품질만 본다.
5. 회귀 시나리오 결과는 `ui.js`의 종료 코드와 `PASS`/`FAIL` 줄로 판단한다.
