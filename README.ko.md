<h1 align="center">TabKit for Tabby</h1>

<p align="center">
  <b><a href="https://tabby.sh">Tabby</a> 터미널의 탭 관리 플러그인</b><br>
  탭 그룹 · 세션 복원 · 작업 공간 · 자동 그룹 배정 · 똑똑한 SSH 툴바
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tabby-tabkit"><img src="https://img.shields.io/npm/v/tabby-tabkit?color=0090ff" alt="npm version"></a>
  <a href="https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/tabby-tabkit" alt="license"></a>
  <img src="https://img.shields.io/badge/Tabby-1.0.234%2B-46a758" alt="Tabby 1.0.234+">
  <img src="https://img.shields.io/badge/languages-10-8e4ec6" alt="10 languages">
</p>

<p align="center"><a href="https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/README.md">English</a> | <b>한국어</b></p>

![탭 그룹과 서버 정보가 보이는 SSH 툴바](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-tabbar.png)

SSH 세션을 여러 개 열어 두고 일한다면 TabKit이 정리해 줍니다. 색 있는 이름표로 그룹을 묶고, 지금 안 보는 그룹은 접어 두고, 묶음 전체를 클릭 한 번으로 다시 엽니다. 어떤 연결이 끊겼는지, 서버 상태가 어떤지도 한눈에 보입니다.

> 스크린샷은 영어 화면입니다. 실제 화면은 Tabby 언어 설정을 따라 한국어로 보입니다.

## 기능

| | |
|---|---|
| 🗂️ **탭 그룹** | 탭바에 색 있는 그룹 이름표가 붙습니다. 클릭하면 접고 펼치며, 끌면 그룹 전체가 움직입니다. 그룹을 저장해 두고 클릭 한 번이나 단축키(슬롯 1~9)로 다시 엽니다. |
| ♻️ **세션 복원** | 탭 순서, 이름, 색, 분할 배치, 그룹, 활성 탭을 끄기 전 그대로 다시 엽니다. 최근 5개 세션은 기록으로 남습니다. |
| 💼 **작업 공간** | 지금 열린 탭과 그룹 전체를 이름 붙여 저장해 두고("일일 점검", "배포 작업") 언제든 그 상태로 돌아갑니다. |
| 🧭 **자동 그룹 배정** | 호스트, 사용자@호스트, 프로필 이름, 프로필 그룹, 탭 이름에 대한 정규식 규칙으로 새 탭을 알맞은 그룹에 넣습니다. |
| ⚠️ **끊긴 연결 표시** | 그룹 이름표에 끊긴 연결 수(⚠2)가 보이고, 그룹 단위로 다시 연결하거나 닫습니다. |
| ⏳ **명령 실행 상태** | 명령이 도는 탭에 고리가 돌고, 답을 기다리면 노란 `?`, 끝나면 초록색 체크로 바뀝니다. 경과 시간은 `web-1(3m)`처럼 보입니다. 알림(시스템 또는 Tabby 팝업)은 탭마다 켜고 끌 수 있고, 실행 중인 탭을 닫으려 하면 먼저 묻습니다. 서버에 아무것도 설치하지 않고 SSH에서도 됩니다. |
| 🏷️ **툴바 이름** | `root@10.0.0.1:22` 대신 알아보기 쉬운 이름을 프로필별·pane별로 붙이고, 우클릭으로 접속 정보를 원하는 형식으로 복사합니다. |
| 📈 **서버 정보** | 직접 정한 명령(부하, 메모리, 디스크 등)을 SSH 서버에서 돌려 결과를 툴바에 보이고, 터미널마다 연결 유지 시간도 보입니다. 터미널에는 아무것도 입력하지 않습니다. |
| 🔐 **활성화할 때 연결** | 인증이 필요한 탭은 처음 열어 볼 때 연결합니다. 서버 10대짜리 그룹을 열어도 비밀번호 창 10개가 한꺼번에 뜨지 않습니다. |
| 🌐 **10개 언어** | English, 한국어, 日本語, 简体中文, 繁體中文, Deutsch, Français, Español, Русский, Português. Tabby 언어 설정을 따르고, 그 밖의 언어는 영어로 보입니다. |

## 화면

**빠른 메뉴**: 툴바의 TabKit 버튼으로 저장된 그룹, 작업 공간, 이전 세션을 엽니다.

![저장된 그룹·작업 공간·이전 세션이 보이는 TabKit 메뉴](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-menu.png)

**이름표를 끌어 그룹 이동**: 다른 그룹은 덩어리로 비켜서며 놓일 자리를 미리 보여 줍니다(Esc 취소).

![Tools 그룹을 Staging 앞으로 끄는 중](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-group-drag.png)

**끊긴 연결**: 그룹 이름표의 ⚠ 수와 툴바의 "연결 끊김 · 13초 전".

![끊긴 연결 수가 보이는 그룹 이름표](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-dropped.png)

<table>
  <tr>
    <td width="50%"><b>설정 → TabKit → 일반</b><br>시작할 때, 작업 공간, 이전 세션 기록</td>
    <td width="50%"><b>자동 그룹 배정</b><br>규칙마다 지금 열린 탭 중 맞는 수를 보여 줍니다</td>
  </tr>
  <tr>
    <td><img src="https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-settings-general.png" alt="일반 설정"></td>
    <td><img src="https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-auto-group.png" alt="자동 그룹 배정 규칙"></td>
  </tr>
</table>

**서버 정보 설정**: 서버마다 실행 채널을 하나만 열고, 그 서버에 연결된 터미널들이 함께 씁니다.

![서버 정보 설정](https://raw.githubusercontent.com/Hong-Seungmin/tabby-tabkit/main/docs/screenshot-server-info.png)

## 설치

**Tabby에서**: Settings → Plugins에서 `tabkit`을 검색해 설치하고 Tabby를 다시 시작합니다.

<details>
<summary>직접 설치</summary>

1. `npm install --legacy-peer-deps && npm run build`
2. 이 폴더를 Tabby 플러그인 폴더에 `tabby-tabkit`이라는 이름으로 복사합니다.
   - 설치형: `%APPDATA%\tabby\plugins\node_modules\tabby-tabkit`
   - portable: `<Tabby 폴더>\data\plugins\node_modules\tabby-tabkit`
   - 필요한 것은 `package.json`과 `dist/`뿐입니다.
3. Tabby를 다시 시작합니다.

</details>

> Tabby 1.0.234 이상(데스크톱)이 필요합니다.
> 0.2.0 이하의 이름은 **Tab Groups**(`tabby-tab-groups`)였습니다. TabKit을 설치하면 저장된 그룹·설정·세션 기록·단축키가 자동으로 옮겨집니다. 옛 플러그인 폴더는 지워 주세요.

## 빠르게 시작하기

1. 탭 우클릭 → **TabKit → 새 그룹 만들기…**로 이름과 색을 정합니다.
2. 탭을 더 넣습니다. 우클릭 → TabKit → **그룹에 추가**, 또는 그룹의 탭 사이로 탭을 끌어 넣습니다.
3. 우클릭 → TabKit → **그룹 상태 저장**. 다음부터는 툴바의 TabKit 버튼, 명령 팔레트, 단축키로 엽니다.
4. 필요하면 설정 → TabKit에서 **시작할 때** 동작, **자동 그룹 배정** 규칙, SSH 탭의 **서버 정보**를 켭니다.

## 사용법

| 하고 싶은 것 | 방법 |
|---|---|
| 그룹 만들기 | 탭 우클릭 → **TabKit → 새 그룹 만들기…** |
| 그룹에 넣기·빼기 | 우클릭 → TabKit → 그룹에 추가 / 이 탭을 그룹에서 빼기, 또는 탭을 그룹 안팎으로 끌기 |
| 그룹 상태 저장 | 우클릭 → TabKit → 그룹 상태 저장 (종료할 때 자동 저장도 가능) |
| 접기·펼치기 | **그룹 이름표 클릭**, 우클릭 메뉴, 단축키. 접으면 이름표만 남습니다 |
| 그룹 전체 이동 | **이름표를 끌기**. 탭을 끌면 그 탭만 움직입니다 |
| 그룹·세션 열기 | 툴바의 TabKit 버튼, 우클릭 → TabKit → 저장된 그룹 열기, 명령 팔레트, 단축키 슬롯 1~9. 이미 열린 그룹은 다시 열지 않고 그 그룹으로 이동합니다 |
| 작업 공간 | TabKit 버튼 → **지금 상태를 작업 공간으로 저장…**. 같은 메뉴, 명령 팔레트, 시작할 때 "물어보기"에서 엽니다 |
| 끊긴 연결 다시 연결 | 이름표의 ⚠N 확인 → 탭 우클릭 → TabKit → **끊긴 연결 N개 다시 연결** (또는 닫기) |
| 접속 정보 복사 | 툴바의 이름 우클릭 → **복사: …** |
| 툴바 이름 바꾸기 | 툴바의 이름 우클릭 → **이름 바꾸기** (Enter 적용, Esc 취소, 비우면 자동 이름) |
| 그룹 제거 | 우클릭 → TabKit → 그룹 제거 (탭은 그대로 둠), 또는 "그룹의 탭 N개 모두 닫기…" (확인 후 닫음) |

<details>
<summary><b>설정 자세히</b> (설정 → TabKit)</summary>

**일반**
- **시작할 때**: 마지막 세션 복원 / 지정한 그룹 열기(토글로 고르고 ⠿를 끌어 순서 지정) / 물어보기 / 아무것도 하지 않음.
  - Tabby 기본 설정 **Restore terminal tabs on app start**가 켜져 있으면 탭은 Tabby가 복원합니다. 이때 TabKit은 그룹(이름·색·접힘)만 다시 지정하고, 이 설정은 비활성화로 보입니다.
- **알림** 탭 → **명령 상태**: 실행 중·입력 대기·완료 표시, 경과 시간, 실행 중인 탭·그룹·Tabby를 닫기 전 확인을 각각 켜고 끕니다.
  - 알림은 기본으로 꺼져 있습니다. 설정에서 기본값을 켜거나, 탭 우클릭 → TabKit → **이 탭 알림**으로 탭마다 정합니다. 정한 값은 그룹·세션·작업 공간에 함께 저장됩니다. 완료 알림은 최소 실행 시간 이상 걸린 명령만 옵니다.
  - 탭이 좁아 이름이 가려질 정도면 경과 시간을 숨깁니다.
  - 알림은 시스템 알림(소리는 운영체제 설정을 따름)과 Tabby 창 안의 팝업(자체 소리, 크기 조절) 중에서 고릅니다. 어느 쪽도 입력 중인 포커스를 가져가지 않습니다.
  - 터미널이 이미 받은 내용만 읽습니다. bash 5.1 이상·zsh·fish가 보내는 프롬프트 신호, OSC 133/633, OSC 9;4를 봅니다. 그 밖의 셸은 Enter를 누른 뒤 프롬프트가 다시 나오는지로 봅니다.
  - 표시하지 않는 것: tmux·screen 안의 명령, vim 같은 전체 화면 프로그램, 한 번도 열지 않은 탭. 질문과 비밀번호 입력은 흔히 쓰는 문구만 알아보고, 나머지는 실행 중으로 봅니다. 신호가 없고 프롬프트 모양도 특이한 셸은 출력이 이어지는 동안만 고리가 보입니다.
- **작업 공간**: 열기, 지금 상태로 덮어쓰기, 이름 바꾸기, 삭제. 직접 지울 때까지 남고, 비밀번호를 뺀 채 `config.yaml`에 저장됩니다. 열면 지금 탭 뒤에 더하고 이미 열린 그룹은 건너뜁니다.
- **이전 세션 기록**: 종료할 때의 상태를 최근 5개까지 남깁니다. 같은 상태로 다시 종료하면 시각만 갱신합니다.
- **가져오기·내보내기**: 저장된 그룹을 JSON(파일·클립보드)으로 주고받고, 프로필 그룹으로 그룹을 만듭니다.

**탭 그룹**
- 종료 시 그룹 상태 저장, 활성화할 때 연결, 이름표로 그룹 이동.
- 저장된 그룹: 색·이름·즐겨찾기·복제·삭제, ⠿를 끌어 순서(= 단축키 슬롯) 변경. 탭별 이름·색·연결 방식·순서. 이름·색을 바꾸면 열린 그룹에도 바로 적용됩니다.
- **자동 그룹 배정**: 규칙마다 호스트, 사용자@호스트, 프로필 이름, 프로필 그룹, 탭 이름 중 하나를 정규식(대소문자 무시)으로 봅니다. 위에서부터 처음 맞는 규칙 하나만 씁니다. 그 이름의 그룹이 열려 있지 않으면 같은 이름의 저장된 그룹을 열거나 새 그룹을 만듭니다. 복원되는 탭, 그룹을 열 때의 탭, 이미 그룹에 든 탭은 건드리지 않고, 잘못된 정규식은 빨갛게 표시하고 무시합니다.

**툴바**
- **툴바 이름 바꾸기**(켜기/끄기). 기본 이름: Tabby 원래 이름 / 프로필 이름 / 탭 이름 / 프로필 이름 (사용자@호스트) / 탭 이름 - 호스트 / 사용자 지정. 변수: `{name}` `{title}` `{group}` `{user}` `{host}` `{port}`.
- 프로필별 이름이 기본 이름보다 우선하고, 우클릭 → 이름 바꾸기로 정한 이름(pane마다)이 가장 우선합니다. 탭 상태가 저장되면 다음 실행에도 유지됩니다.
- Tabby 화면 구조는 바꾸지 않습니다. 원래 이름을 숨기고 그 자리에 새 이름을 보이며, 마우스를 올리면 원래 이름이 보입니다.
- **우클릭 → 복사** 형식: `{host}`, `{user}@{host}`, `{host}:{port}`, `{user}@{host}:{port}`, `ssh {user}@{host} -p {port}`, 사용자 지정, 프로필별 형식.
- **서버 정보**(기본 꺼짐):
  - 항목마다 이름, 명령(파이프·따옴표 그대로), 적용할 프로필을 정합니다. "예시 넣기"로 리눅스용 부하·메모리·디스크·가동 시간 명령을 넣을 수 있습니다.
  - 명령은 이미 연결된 SSH 연결에 별도 실행 채널을 열어 돌립니다(server-stats 플러그인과 같은 방식). 터미널 화면이나 서버의 셸 기록에 남지 않습니다.
  - **채널 pool**: 사용자@호스트:포트마다 채널을 하나만 열고, 그 서버에 연결된 터미널들이 함께 씁니다. 채널은 서버에서 "명령 실행 → 갱신 주기만큼 쉼"을 반복하므로 매번 새로 열지 않습니다. 보이는 서버만 채널을 유지하고, 안 보이면 30초 뒤 닫습니다.
  - 명령마다 시간 제한이 있고(서버에 `timeout`이 있을 때), 실패하면 빨갛게 보입니다.
  - 터미널마다 **연결 유지 시간**, 그리고 **끊김 감지**: 연결이 끊기면 "연결 끊김 · 5분 전", 연결은 살아 보이는데 서버가 응답하지 않으면 "응답 없음". 마지막 값은 흐리게 둡니다.
  - 항상 한 줄로 보입니다. 툴바가 좁으면 정보가 먼저 줄고 그다음 이름이 줄며, 버튼은 그대로입니다. 전체 값은 마우스를 올리면 보입니다.
  - 명령은 서버에서 그대로 실행되므로, 오래 걸리거나 서버 상태를 바꾸는 명령은 넣지 마세요.

</details>

<details>
<summary><b>단축키</b></summary>

Settings → Hotkeys에서 "TabKit"을 검색합니다. 기본 키는 비어 있습니다.
- 메뉴 열기 · 모든 탭을 그룹으로 저장 · 현재 그룹 저장 · 현재 그룹 접기/펼치기 · 1~9번 그룹 열기

단축키 이름은 Tabby를 시작할 때의 언어로 보입니다. 언어를 바꾼 뒤에는 Tabby를 다시 시작해 주세요.
</details>

<details>
<summary><b>인증과 비밀번호</b></summary>

- 인증정보가 Tabby(Vault·비밀번호 저장소)에 있으면 자동으로 로그인합니다.
- 없으면 **그 탭을 활성화할 때** Tabby 인증 창이 뜹니다. 인증 창이 떠 있는 동안에는 탭 전환이 막히고, 창 밖을 클릭하면 취소되었다가 같은 탭에 다시 뜹니다.
- TabKit은 비밀번호를 저장하지 않습니다. 저장 내용과 내보내기 파일에서 `password`·`passphrase` 필드를 지웁니다.
</details>

<details>
<summary><b>가져오기 형식</b></summary>

```json
{
  "groups": [
    {
      "name": "운영 점검",
      "tabs": [
        { "profile": "prod-db-01", "title": "DB", "color": "#e5484d" },
        { "profile": "prod-web-01" }
      ]
    }
  ]
}
```
</details>

## 하지 않는 것

- 원격 셸의 실행 상태(실행 중이던 프로그램, 환경변수) 복원: 앱을 끄면 연결이 끊기므로 불가능합니다.
- 탭이 열린 뒤 명령 자동 입력: 키 입력을 흉내 내면 인증 전에 입력되거나 두 번 실행될 수 있어 하지 않습니다.
- 분할 탭 안에 인증이 필요한 pane이 여러 개 있으면 인증 창이 차례로 뜹니다. 창마다 `user@host`가 표시됩니다.

## 다른 플러그인 개발자용

Tabby 복원 토큰 밖에 탭별 상태를 두는 플러그인은 `TabStateContributor`를 구현하면 TabKit이 함께 저장하고 복원합니다.

```ts
import { TabStateContributor } from 'tabby-tabkit'

@Injectable()
export class MyContributor extends TabStateContributor {
    id = 'my-plugin'
    async capture (tab) { return { enabled: tab['myState'] } }
    async restore (tab, data) { tab['myState'] = data.enabled }
}
// NgModule providers: { provide: TabStateContributor, useClass: MyContributor, multi: true }
```

## 번역

글자는 `src/i18n/`에 있습니다. `en.ts`가 기준으로 모든 키를 갖고, 다른 파일은 `{자리표시}`와 HTML 태그를 그대로 둔 채 번역합니다. 복수형은 `키|one`, `키|few`, `키|many`(`Intl.PluralRules`로 고름)이고, 그냥 키는 "other" 형태입니다. 번역이 빠진 키는 영어로 보이며, `npm run check:i18n`이 모든 번역을 검사합니다. 원어민의 수정 제안을 환영합니다.

## 개발

```bash
npm install --legacy-peer-deps
npm run check        # typecheck + 템플릿 검사 + 번역 검사 + 빌드
```

- `tools/check/templates.js`: 컴포넌트 템플릿을 미리 파싱합니다. Tabby는 템플릿을 실행 시점에 컴파일하므로 템플릿 오류 하나가 Tabby 시작을 막습니다.
- `tools/check/i18n.js`: 번역 목록을 검사합니다.
- `tools/harness/`: 테스트용 Tabby를 **별도 Windows 데스크톱**에서 띄우고 CDP로만 조작하는 회귀 테스트입니다. 작업 화면과 마우스·키보드를 건드리지 않습니다.
- `tools/ssh-server/`: 접속·인증 시도를 기록하는 로컬 SSH 서버(127.0.0.1:2222)입니다.
- 테스트용 Tabby는 설정에 `enableAutomaticUpdates: false`를 넣어야 합니다. 넣지 않으면 종료할 때 대기 중인 업데이트 설치 파일이 실행됩니다.

기획·설계 문서: [docs/PLAN.md](https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/docs/PLAN.md) · 변경 내역: [CHANGELOG.md](https://github.com/Hong-Seungmin/tabby-tabkit/blob/main/CHANGELOG.md)

## 라이선스

MIT
