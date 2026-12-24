/**
 * 탭바 그룹 표시.
 *
 * 구조: 그룹 이름표는 탭(tab-header) 안이 아니라 탭바 위의 별도 레이어(#tabkit-overlay)에 그린다.
 * 그룹 첫 탭 앞에는 이름표 너비만큼 자리를 비워 두고(margin), 레이어가 그 자리에 이름표를 놓는다.
 * 그래서 첫 탭은 다른 탭과 똑같이 동작하고, 이름표는 그룹 전체를 대표한다.
 * - 그룹 탭: 그룹 색 상단 막대 + 옅은 배경, 그룹 끝 간격
 * - 접힌 그룹: 모든 탭을 숨기고 이름표만 남긴다
 */
export const GROUP_STYLE = `
app-root .tabs > tab-header.tg-in-group {
    position: relative;
    box-shadow: inset 0 3px 0 var(--tg-color);
    background-image: linear-gradient(to bottom, color-mix(in srgb, var(--tg-color) 14%, transparent), transparent 70%);
}
/* 이름표 자리 (가로 탭바) */
app-root .tabs > tab-header.tg-group-start {
    margin-left: var(--tg-label-w, 0px) !important;
}
/* 이름표 자리 (세로 탭바) */
app-root .tabs.tk-vertical > tab-header.tg-group-start {
    margin-left: 0 !important;
    margin-top: var(--tg-label-h, 0px) !important;
}
/* 그룹 끝: 마지막 탭 오른쪽(세로 탭바는 아래쪽)에 그룹 색 얇은 선, 다음 탭과 간격 */
app-root .tabs > tab-header.tg-group-end {
    margin-right: 6px;
    box-shadow: inset 0 3px 0 var(--tg-color), inset -2px 0 0 var(--tg-color);
}
app-root .tabs.tk-vertical > tab-header.tg-group-end {
    margin-right: 0;
    margin-bottom: 6px;
    box-shadow: inset 0 3px 0 var(--tg-color), inset 0 -2px 0 var(--tg-color);
}
/* 접힌 그룹: 첫 탭은 투명하게 이름표 크기로 남겨 이름표 자리가 되고, 나머지 탭은 폭 0으로 숨긴다.
   - 첫 탭이 실제 크기를 가지므로 Tabby 탭 드래그가 접힌 그룹을 한 칸으로 보고 지나갈 수 있다.
   - 나머지 탭을 display:none으로 숨기면 화면 위치가 모두 0이 되고, Tabby 드래그(CDK)는 탭을 화면 위치로
     정렬해 순서를 정하므로 숨은 탭이 맨 앞으로 몰려 엉뚱한 탭이 옮겨진다. 그래서 제자리에 폭 0으로 남긴다 */
app-root .tabs > tab-header.tg-hidden {
    flex: 0 0 0 !important;
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
}
app-root .tabs.tk-vertical > tab-header.tg-hidden {
    width: auto !important;
    max-width: none !important;
    height: 0 !important;
    min-height: 0 !important;
    max-height: 0 !important;
}
app-root .tabs > tab-header.tg-collapsed-head {
    flex: 0 0 var(--tg-label-w, 0px) !important;
    width: var(--tg-label-w, 0px) !important;
    min-width: var(--tg-label-w, 0px) !important;
    max-width: var(--tg-label-w, 0px) !important;
    margin-left: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    overflow: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
}
app-root .tabs.tk-vertical > tab-header.tg-collapsed-head {
    flex: 0 0 var(--tg-label-h, 0px) !important;
    width: auto !important;
    min-width: 0 !important;
    max-width: none !important;
    margin-top: 0 !important;
    height: var(--tg-label-h, 0px) !important;
    min-height: var(--tg-label-h, 0px) !important;
    max-height: var(--tg-label-h, 0px) !important;
}
/* 명령 실행 상태: 고리(실행 중)와 체크(완료). 탭이 좁아도 잘리지 않도록 이름 안이 아니라 탭 맨 앞에 둔다 */
@keyframes tk-spin {
    to { transform: rotate(360deg); }
}
app-root .tabs > tab-header.tk-running::before,
#tabkit-overlay .tk-run-running {
    content: '';
    display: inline-block;
    flex: none;
    align-self: center;
    box-sizing: border-box;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    vertical-align: -1px;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: tk-spin 1.1s linear infinite;
}
app-root .tabs > tab-header.tk-done::before {
    content: '✓';
    flex: none;
    align-self: center;
    width: 10px;
    margin-right: 6px;
    font-weight: bold;
    color: #3fb950;
}
app-root .tabs > tab-header.tk-waiting::before {
    content: '?';
    flex: none;
    align-self: center;
    width: 10px;
    margin-right: 6px;
    text-align: center;
    font-weight: bold;
    color: #f0b429;
}
/* 걸린 시간: 이름 바로 뒤. 이름이 길면 이름만 줄고 시간은 남는다. 좁은 탭에서는 장식기가 값을 뺀다 */
app-root .tabs > tab-header[data-tk-elapsed]::after {
    content: attr(data-tk-elapsed);
    flex: none;
    align-self: center;
    margin-top: 1px;
    opacity: .75;
    font-variant-numeric: tabular-nums;
}
app-root .tabs > tab-header[data-tk-elapsed] .name {
    flex: 0 1 auto;
}
/* Tabby는 이름 영역을 잡아야 탭을 끌 수 있다. 줄어든 이름 대신 탭 전체를 이름의 영역으로 덮어 끌 곳을 남긴다 */
app-root .tabs > tab-header[data-tk-elapsed] .name::after {
    content: '';
    position: absolute;
    inset: 0;
}
#tabkit-overlay .tk-run {
    margin-right: 0;
}
#tabkit-overlay .tk-run-waiting::before {
    content: '?';
    padding: 0 5px;
    border-radius: 3px;
    background: rgba(0, 0, 0, .55);
    color: #ffcc4d;
}
#tabkit-overlay .tk-run-done::before {
    content: '✓';
    padding: 0 4px;
    border-radius: 3px;
    background: rgba(0, 0, 0, .55);
    color: #5fe07a;
}
/* 애니메이션을 끈 환경: 돌지 않는 점 */
@media (prefers-reduced-motion: reduce) {
    app-root .tabs > tab-header.tk-running::before,
    #tabkit-overlay .tk-run-running {
        animation: none;
        width: 8px;
        height: 8px;
        border: 0;
        background: currentColor;
    }
}
/* Tabby 창 안의 완료 알림 팝업 */
#tabkit-popups {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 2000;
    display: flex;
    flex-direction: column;
    gap: 8px;
    pointer-events: none;
}
#tabkit-popups .tk-popup {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 300px;
    box-sizing: border-box;
    padding: 10px 12px;
    border-radius: 6px;
    border-left: 3px solid #3fb950;
    background: rgba(30, 30, 36, .97);
    color: #ddd;
    font-size: 13px;
    line-height: 1.4;
    box-shadow: 0 4px 16px rgba(0, 0, 0, .45);
    pointer-events: auto;
    cursor: pointer;
    user-select: none;
}
#tabkit-popups .tk-popup-mark {
    color: #3fb950;
    font-weight: bold;
}
#tabkit-popups .tk-popup-waiting {
    border-left-color: #f0b429;
}
#tabkit-popups .tk-popup-waiting .tk-popup-mark {
    color: #f0b429;
}
#tabkit-popups .tk-popup-text {
    white-space: pre-line;
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
}
#tabkit-popups .tk-popup-title {
    font-weight: bold;
}
#tabkit-popups .tk-popup-close {
    padding: 0 4px;
    font-size: 16px;
    line-height: 1.1;
    opacity: .6;
}
#tabkit-popups .tk-popup-close:hover {
    opacity: 1;
}
/* 그룹 이동 미리보기 */
app-root .tabs > tab-header.tk-shift {
    transition: transform 150ms ease;
}
app-root .tabs > tab-header.tk-drag-src {
    transition: none !important;
    z-index: 20;
    opacity: .85;
}

/* 터미널 툴바 이름: 원래 이름은 숨기고 TabKit이 넣은 이름을 보인다 */
terminal-toolbar strong.tk-toolbar-orig {
    display: none !important;
}
terminal-toolbar strong.tk-toolbar-name {
    user-select: text;
    cursor: text;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
/* 툴바 서버 정보: 이름 뒤에 한 줄로. 넘치면 줄바꿈하지 않고 잘라 끝을 흐리게 한다 (전체 값은 툴팁) */
terminal-toolbar .content.tk-has-info {
    min-width: 0;
}
terminal-toolbar .content.tk-has-info > strong.me-auto {
    margin-right: 0 !important;
    /* 좁아지면 정보가 먼저 줄고, 그다음 이름이 줄어든다. 버튼은 그대로 둔다 */
    flex: 0 50 auto;
    min-width: 60px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
terminal-toolbar .content > .tk-info {
    display: flex;
    flex: 0 100000 auto;
    min-width: 0;
    margin-right: auto;
    margin-left: 10px;
    gap: 6px;
    overflow: hidden;
    white-space: nowrap;
    font-size: 11px;
    align-items: center;
    cursor: default;
}
terminal-toolbar .content > .tk-info.tk-overflow {
    -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
    mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
}
terminal-toolbar .tk-info .tk-chip {
    flex: 0 0 auto;
    padding: 0 6px;
    border-radius: 3px;
    background: rgba(128, 128, 128, .18);
    line-height: 18px;
}
terminal-toolbar .tk-info .tk-chip b {
    font-weight: normal;
    opacity: .65;
}
terminal-toolbar .tk-info .tk-chip.tk-err {
    color: #e0605a;
}
/* 서버 정보 툴팁 (값이 바뀌어도 닫히지 않도록 직접 띄운다) */
.tk-info-tip {
    position: fixed;
    z-index: 10000;
    pointer-events: none;
    white-space: pre;
    font-size: 12px;
    line-height: 1.5;
    padding: 6px 9px;
    border-radius: 4px;
    background: rgba(20, 20, 24, .96);
    color: #ddd;
    box-shadow: 0 3px 12px rgba(0, 0, 0, .4);
    max-width: 80vw;
    overflow: hidden;
}
terminal-toolbar .tk-info .tk-chip.tk-state {
    background: rgba(224, 96, 90, .18);
    font-weight: bold;
}
terminal-toolbar .tk-info .tk-chip.tk-stale {
    opacity: .45;
}
/* 툴바 이름 바로 바꾸기 입력칸 */
terminal-toolbar input.tk-toolbar-input {
    font: inherit;
    font-weight: bold;
    color: inherit;
    background: rgba(0, 0, 0, .35);
    border: 1px solid var(--bs-primary, #4c8bf5);
    border-radius: 3px;
    padding: 0 4px;
    min-width: 160px;
    max-width: 50%;
    outline: none;
}

/* 이름표 레이어 */
#tabkit-overlay {
    position: fixed;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    z-index: 1000;
    pointer-events: none;
}
#tabkit-overlay .tk-label {
    position: fixed;
    display: flex;
    align-items: center;
    gap: 5px;
    box-sizing: border-box;
    max-width: 180px;
    padding: 0 10px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: .2px;
    color: #111;
    background: var(--tg-color);
    border-radius: 6px 0 0 0;
    pointer-events: auto;
    cursor: grab;
    user-select: none;
    transition: transform 150ms ease;
}
#tabkit-overlay .tk-label:hover {
    filter: brightness(1.12);
}
/* 접힌 그룹: 이름표가 그룹 전체이므로 오른쪽에 그룹 끝 선을 둔다 */
#tabkit-overlay .tk-label.tk-collapsed {
    border-radius: 6px 6px 0 0;
    box-shadow: inset -2px 0 0 rgba(0, 0, 0, .35);
}
#tabkit-overlay .tk-label.tk-dragging {
    transition: none;
    cursor: grabbing;
    box-shadow: 0 4px 14px rgba(0, 0, 0, .45);
    z-index: 2;
}
#tabkit-overlay .tk-label .tk-dead {
    padding: 0 4px;
    border-radius: 3px;
    background: rgba(0, 0, 0, .55);
    color: #ffcc4d;
    font-size: 10px;
}
#tabkit-overlay .tk-label .tk-arrow {
    font-size: 9px;
    opacity: .75;
}
`
