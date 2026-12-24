// 회귀 시나리오 29d (0.10.0): 그룹에 없는 탭에서도 29의 기능이 모두 되는지. 탭은 사용자처럼 프로필로 연다
const H = require('./regression-27').H + `
const notes = () => window.__notes; const N = ['home', 'a', 'b'];
const item = async n => (await s.contextMenu.getItems(find(n), true))[0].submenu.find(i => i.label === '이 탭 알림');
const toggle = async n => { (await item(n)).click(); await sleep(400) };
const time = n => getComputedStyle(s.decorator.headerOf(find(n)), '::after').content.replace(/"/g, '');
const free = () => s.app.tabs.every(t => !s.runtime.groupOf(t)) && !document.querySelector('#tabkit-overlay .tk-label');
const modals = () => document.querySelectorAll('ngb-modal-window').length;
const pick = async text => { [...document.querySelectorAll('ngb-modal-window .list-group-item')].find(x => x.innerText.includes(text))?.click(); await sleep(700) };
const x = n => s.decorator.headerOf(find(n)).querySelector('.buttons button:last-child').click();
const names = () => s.app.tabs.map(t => t.customTitle).join();
const clear = async () => { for (const t of [...s.app.tabs]) t.destroy(); await sleep(500) };
const wide = () => s.app.tabs.forEach(t => { s.decorator.headerOf(t).style.flex = '0 0 150px' });`
module.exports = [
  { eval: `${H} await clear(); window.__real = window.Notification; window.__notes = [];
    window.Notification = class { constructor (title, o) { window.__notes.push({ title, body: o.body }) } addEventListener () {} };
    Object.assign(s.cfg.runState, { showRunning: true, showWaiting: true, showDone: true, showElapsed: true, notify: false, notifyWaiting: true, notifyMinSeconds: 1, confirmClose: true }); s.cfg.notifications.method = 'system'; s.cfg.connectOnActivate = true;
    const ps = s.transfer.profiles; const all = await ps.getProfiles();
    for (const [n, p] of [['home', 'sh-bash'], ['a', 'sh-bash'], ['b', 'sh-dash']]) { await s.zone.run(() => ps.openNewTabForProfile(all.find(q => q.name === p))); s.app.tabs[s.app.tabs.length - 1].customTitle = n; await sleep(2000) }
    for (const n of ['a', 'b', 'home']) await show(n); if (await ready(N) === null) throw new Error('no prompt'); await sleep(800); wide(); return names()` },
  { assert: `${H} const before = (await item('a')).checked; await toggle('a'); return { ok: free() && names() === 'home,a,b' && before === false && (await item('a')).checked && !(await item('b')).checked, detail: { free: free(), names: names() } }`, name: '그룹 없는 탭: 우클릭으로 알림을 켬' },
  { assert: `${H} for (const n of ['a', 'b']) key(n, 'printf "Continue? [Y/n] "; read x; sleep 2\\r'); await until(() => mark('a') === 'waiting' && mark('b') === 'waiting', 6000); await sleep(1500); const w = [mark('a'), mark('b'), time('a')]; const n1 = notes().length; key('a', 'y\\r'); key('b', 'y\\r'); const run = await until(() => mark('a') === 'running' && mark('b') === 'running', 2000); const done = await until(() => mark('a') === 'done' && mark('b') === 'done', 6000); const end = time('a');
    return { ok: w[0] === 'waiting' && w[1] === 'waiting' && /^\\(\\d+s\\)$/.test(w[2]) && n1 === 1 && run !== null && done !== null && /^\\(\\d+s\\)$/.test(end) && notes().map(n => n.title).join() === '입력 대기 중,명령 완료' && notes().every(n => /^a/.test(n.body)), detail: { w, run, done, end, notes: notes() } }`, name: '그룹 없는 탭: 입력 대기 → 실행 중 → 완료, 경과 시간, 켠 탭만 알림' },
  { assert: `${H} for (const n of ['a', 'b']) await show(n); await show('home'); window.__notes = []; s.cfg.runState.notify = true; await toggle('a'); const on = N.map(n => s.tabNotify.isOn(find(n))); for (const n of ['a', 'b']) key(n, 'sleep 2\\r'); await until(() => mark('a') === 'running' && mark('b') === 'running', 3000); await until(() => mark('a') === 'done' && mark('b') === 'done', 6000); await sleep(300); const got = notes().map(n => n.body); await toggle('a'); s.cfg.runState.notify = false; return { ok: on.join() === 'true,false,true' && got.length === 1 && /^b/.test(got[0]), detail: { on, got } }`, name: '그룹 없는 탭: 기본값을 켜고 한 탭만 끄면 그 탭만 조용함' },
  // 표시가 있는 탭을 실제로 끌어 옮긴다. 넓혀 둔 탭은 탭바를 넘쳐 버튼에 가릴 수 있어 원래 너비로 돌린다
  { eval: `${H} key('b', 'sleep 30\\r'); await until(() => mark('b') === 'running', 3000); const e = time('b'); s.app.tabs.forEach(t => { s.decorator.headerOf(t).style.flex = '' }); await sleep(500); return e` },
  { drag: { from: 2, to: 1, side: 'before' } }, { wait: 800 },
  { assert: `${H} return { ok: names() === 'home,b,a' && mark('b') === 'running' && free(), detail: [names(), mark('b')] }`, name: '그룹 없는 탭: 끌어 옮겨도 표시가 따라감' },
  { assert: `${H} key('a', 'sleep 30\\r'); await until(() => mark('a') === 'running', 3000); x('a'); await sleep(600); const one = modals(); await pick('취소'); const kept = names(); s.app.closeTab(find('a'), true); s.app.closeTab(find('b'), true); await sleep(600); const two = modals(); await pick('취소'); await sleep(300); const p = s.app.closeAllTabs(); await sleep(600); const quit = modals(); await pick('취소'); const r = await p; return { ok: one === 1 && kept === 'home,b,a' && two === 1 && quit === 1 && r === false && names() === kept && modals() === 0, detail: { one, kept, two, quit, r } }`, name: '그룹 없는 탭: ×, 여러 탭 닫기, 종료 모두 한 번 묻고 취소됨' },
  { assert: `${H} x('b'); await sleep(600); await pick('그래도 닫기'); await sleep(600); return { ok: names() === 'home,a' && modals() === 0, detail: names() }`, name: '그룹 없는 탭: 그래도 닫기를 고르면 닫힘' },
  // 세션 복원·작업 공간이 쓰는 경로. a는 켜 두고 저장한다
  { assert: `${H} if (!s.tabNotify.overrideOf(find('a'))) await toggle('a'); const session = JSON.parse(JSON.stringify(await s.sessionRestore.captureSession('test'))); await clear(); await s.zone.run(() => s.sessionRestore.openSession(session)); await sleep(1500); const kind = find('a').constructor.name; const on = ['home', 'a'].map(n => s.tabNotify.isOn(find(n))); await show('a'); await sleep(3000); const live = find('a').constructor.name !== 'StandbyTabComponent' && s.tabNotify.isOn(find('a')); return { ok: free() && on.join() === 'false,true' && live, detail: { kind, on, live, free: free() } }`, name: '그룹 없는 탭: 세션을 저장했다 복원해도 탭별 알림이 남음' },
  { eval: `${H} window.Notification = window.__real; s.cfg.runState.confirmClose = true; Object.assign(s.cfg.runState, { notify: false, notifyMinSeconds: 10 }); await clear(); await s.config.save(); return 'cleaned'` },
]
