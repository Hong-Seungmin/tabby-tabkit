// 회귀 시나리오 28 (0.9.0): 완료 알림 방식(시스템 알림 / Tabby 팝업), 포커스 유지, 소리 크기
// 테스트 Tabby는 --mute-audio로 띄운다 (사용자 스피커로 소리가 나지 않도록). 소리는 파형과 재생 횟수로 판정한다.
const H = require('./regression-27').H + `
const popups = () => [...document.querySelectorAll('#tabkit-popups .tk-popup')];
const run = async (n, sec) => { key(n, 'ping -n ' + (sec + 1) + ' 127.0.0.1 >nul\\r'); await until(() => mark(n) === 'running', 2500); return until(() => mark(n) === 'done', 8000) };
const focused = () => document.activeElement === pane('home').frontend.xterm.textarea;`
module.exports = [
  { eval: `${H} for (const t of [...s.app.tabs]) t.destroy(); window.__save = { N: window.Notification, A: window.AudioContext, F: document.hasFocus, b: s.notifier.hostWindow.bringToFront };
    window.__notes = []; window.Notification = class { constructor (title, o) { window.__notes.push({ title, ...o }) } addEventListener () {} };
    window.__sounds = 0; window.AudioContext = class extends window.__save.A { constructor () { super(); window.__sounds++ } };
    window.__front = 0; s.notifier.hostWindow.bringToFront = () => { window.__front++ }; document.hasFocus = () => true;
    Object.assign(s.cfg.runState, { showRunning: true, showDone: true, notify: true, notifyMinSeconds: 1 }); Object.assign(s.cfg.notifications, { method: 'tabby', sound: true, volume: 50 });
    const tab = n => ({ token: { type: 'app:split-tab', ratios: [1], orientation: 'h', children: [{ type: 'app:local-tab', profile: { type: 'local', name: n, options: { command: 'cmd.exe', args: [] } }, tabTitle: n }], tabCustomTitle: n }, connect: 'immediate' });
    s.cfg.saved = [...s.cfg.saved.filter(x => x.id !== 'r28'), { id: 'r28', name: 'R28', color: '#46a758', activeIndex: 0, tabs: ['home', 'a', 'b'].map(tab), createdAt: '', updatedAt: '' }];
    await s.zone.run(() => s.opener.openGroup('r28')); await sleep(2500); for (const n of ['a', 'b', 'home']) await show(n); await sleep(800); return 'ready'` },
  { click: '.content-tab-active .xterm-screen, split-tab.active .xterm-screen, .xterm-screen' },
  { eval: `${H} pane('home').frontend.xterm.focus(); window.__typed = ''; pane('home').frontend.input$.subscribe(d => { window.__typed += d.toString() }); return focused()` },
  { type: 'ab' },
  { eval: `${H} key('a', 'ping -n 3 127.0.0.1 >nul\\r'); await until(() => popups().length, 6000); return popups().length` },
  { type: 'cd' },
  { assert: `${H} return { ok: popups().length === 1 && /^a \\(/.test(popups()[0].querySelector('.tk-popup-text').lastChild.textContent) && focused() && window.__typed === 'abcd' && s.app.activeTab === find('home') && window.__front === 0, detail: { focused: focused(), typed: window.__typed, front: window.__front } }`, name: '팝업이 떠도 포커스와 탭이 그대로이고 이어서 친 글자가 모두 들어감' },
  { assert: `${H} return { ok: window.__sounds === 1 && window.__notes.length === 0, detail: { sounds: window.__sounds, system: window.__notes.length } }`, name: 'Tabby 팝업은 자체 소리만 내고 시스템 알림은 띄우지 않음' },
  { click: '#tabkit-popups .tk-popup-close' }, { type: 'e' },
  { assert: `${H} return { ok: popups().length === 0 && focused() && window.__typed === 'abcde' && s.app.activeTab === find('home'), detail: window.__typed }`, name: '×로 닫아도 포커스가 터미널에 남음' },
  { eval: `${H} await show('a'); await show('home'); return run('a', 2)` },
  { click: '#tabkit-popups .tk-popup' }, { wait: 500 },
  { assert: `${H} return { ok: s.app.activeTab === find('a') && popups().length === 0 && window.__front === 1, detail: window.__front }`, name: '팝업을 누르면 그 탭으로 이동' },
  { assert: `${H} await show('home'); document.hasFocus = () => false; await run('b', 2); await sleep(9000); const away = popups().length; document.hasFocus = () => true; const gone = await until(() => !popups().length, 10000); return { ok: away === 1 && gone > 6000, detail: { away, gone } }`, name: 'Tabby가 뒤에 있는 동안 팝업이 남고, 돌아온 뒤 사라짐' },
  { assert: `${H} await show('b'); await show('home'); window.__sounds = 0; s.cfg.notifications.sound = false; await run('b', 2); const off = [popups().length, window.__sounds]; s.cfg.notifications.sound = true; s.cfg.notifications.method = 'system'; await show('b'); await show('home'); const closed = popups().length; await run('b', 2); const n = window.__notes; return { ok: off[0] === 1 && off[1] === 0 && closed === 0 && n.length === 1 && !('silent' in n[0]) && window.__sounds === 0 && popups().length === 0, detail: { off, closed, n, sounds: window.__sounds } }`, name: '소리 끄기, 시스템 알림은 자체 소리 없이 OS 설정을 따름' },
  { assert: `${H} const peak = async v => { const c = new OfflineAudioContext(1, 44100, 44100); s.notifier.chime(c, v); const d = (await c.startRendering()).getChannelData(0); return +Math.max(...Array.from(d, Math.abs).filter((_, i) => i % 3 === 0)).toFixed(3) }; const p = []; for (const v of [0, 20, 50, 100]) p.push(await peak(v)); window.__sounds = 0; s.cfg.notifications.volume = 0; s.notifier.previewSound(); return { ok: p[0] === 0 && p[1] > 0 && p[2] > p[1] * 3 && p[3] > p[2] * 3 && p[3] <= 1 && window.__sounds === 0, detail: p }`, name: '크기 조절이 실제 파형 크기를 바꾸고, 0이면 소리 없음' },
  { eval: `${H} const v = window.__save; window.Notification = v.N; window.AudioContext = v.A; delete document.hasFocus; s.notifier.hostWindow.bringToFront = v.b; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved = s.cfg.saved.filter(g => g.id !== 'r28'); Object.assign(s.cfg.runState, { notify: false, notifyMinSeconds: 10 }); Object.assign(s.cfg.notifications, { method: 'system', sound: true, volume: 50 }); await s.config.save(); return 'cleaned'` },
]
