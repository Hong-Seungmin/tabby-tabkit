// 회귀 시나리오 27b (0.8.0): 셸 신호가 없는 로컬 cmd·PowerShell, 분할 탭, 프로그램이 직접 보내는 신호(OSC 9;4, OSC 133)
// 셸이 뜬 직후 첫 명령부터 완료로 판정되는지도 본다
const H = require('./regression-27').H
module.exports = [
  { eval: `${H} for (const t of [...s.app.tabs]) t.destroy(); Object.assign(s.cfg.runState, { showRunning: true, showDone: true, notify: false });
    const tok = (n, c, a = [], count = 1) => ({ type: 'app:split-tab', ratios: Array(count).fill(1 / count), orientation: 'h', children: Array.from({ length: count }, () => ({ type: 'app:local-tab', profile: { type: 'local', name: n, options: { command: c, args: a } }, tabTitle: n })), tabCustomTitle: n });
    const tab = (...x) => ({ token: tok(...x), connect: 'immediate' });
    s.cfg.saved = [...s.cfg.saved.filter(x => x.id !== 'r27b'), { id: 'r27b', name: 'R27b', color: '#46a758', activeIndex: 0, tabs: [tab('home', 'cmd.exe'), tab('cmd', 'cmd.exe'), tab('ps', 'powershell.exe', ['-NoProfile']), tab('split', 'cmd.exe', [], 2)], createdAt: '', updatedAt: '' }];
    await s.zone.run(() => s.opener.openGroup('r27b')); await sleep(4000); for (const n of ['cmd', 'ps', 'split', 'home']) await show(n); return s.app.tabs.map(t => mark(t.customTitle))` },
  { assert: `${H} const r = {}; await Promise.all(['cmd', 'ps', 'split'].map(async n => { key(n, n === 'ps' ? '[Threading.Thread]::Sleep(4000)\\r' : 'ping -n 5 127.0.0.1 >nul\\r'); const on = await until(() => mark(n) === 'running', 2500); await sleep(1000); const mid = mark(n); const off = await until(() => mark(n) === 'done', 7000); r[n] = { on, mid, off } })); return { ok: Object.values(r).every(v => v.on !== null && v.mid === 'running' && v.off !== null), detail: r }`, name: '로컬 cmd·PowerShell·분할 탭: 도는 동안 실행 중, 끝나면 완료' },
  { assert: `${H} await show('cmd'); await show('home'); const x = pane('cmd').frontend.xterm; const r = [];
    for (const [a, b] of [['9;4;3;0', '9;4;0;0'], ['133;C', '133;D;0']]) { x.write('\\x1b]' + a + '\\x07'); r.push(await until(() => mark('cmd') === 'running', 2500)); x.write('\\x1b]' + b + '\\x07'); r.push(await until(() => mark('cmd') === 'done', 1000)); await show('cmd'); await show('home') }
    return { ok: r.every(v => v !== null), detail: r }`, name: '프로그램·셸이 직접 보내는 신호(OSC 9;4, 133)를 따름' },
  // 신호가 섞일 때: 프롬프트를 모르는 셸에서도 셸·프로그램이 알린 상태는 조용해도 유지된다
  { assert: `${H} await show('cmd'); await show('home'); const st = () => s.running.panes.get(pane('cmd')); const x = pane('cmd').frontend.xterm; const r = [];
    for (const code of ['133;C', '9;4;3;0']) { await sleep(800); x.write('\\r\\nunknown: '); await sleep(200); st().sawPrompt = false; s.running.onEnter(st()); const guess = st().basis; x.write('\\x1b]' + code + '\\x07'); await sleep(4500); r.push([guess, mark('cmd')]); x.write('\\r\\nC:\\\\>'); r.push(await until(() => mark('cmd') === 'done', 2500)); await show('cmd'); await show('home') }
    return { ok: r[0][0] === 'silence' && r[0][1] === 'running' && r[1] !== null && r[2][0] === 'silence' && r[2][1] === 'running' && r[3] !== null, detail: r }`, name: '직접 알린 상태는 조용해도 유지되고 프롬프트가 돌아오면 끝남' },
  // 끝나자마자 다음 명령을 넣어도 따로 센다. 최소 시간은 반올림하지 않고 비교한다
  { assert: `${H} const took = []; const orig = s.running.finished; s.running.finished = function (st, ms) { if (st.pane === pane('split')) took.push(ms); return orig.call(this, st, ms) }; const real = window.Notification; let notes = 0; window.Notification = class { constructor () { notes++ } addEventListener () {} }; Object.assign(s.cfg.runState, { notify: true, notifyMinSeconds: 3 });
    const at = () => { const b = pane('split').frontend.xterm.buffer.active; return /> ?$/.test(b.getLine(b.baseY + b.cursorY).translateToString(false, 0, b.cursorX)) };
    key('split', 'ping -n 3 127.0.0.1 >nul\\r'); await sleep(500); await until(at, 6000); key('split', 'ping -n 3 127.0.0.1 >nul\\r'); await sleep(500); await until(at, 6000); await sleep(1500);
    s.running.finished = orig; s.cfg.runState.notify = false; window.Notification = real; return { ok: took.length === 2 && took.every(ms => ms > 1500 && ms < 3000) && notes === 0, detail: { took, notes } }`, name: '이어서 넣은 명령을 따로 세고 최소 시간보다 짧으면 알리지 않음' },
  { eval: `${H} for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved = s.cfg.saved.filter(g => g.id !== 'r27b'); Object.assign(s.cfg.runState, { notifyMinSeconds: 10, notifySound: true }); await s.config.save(); return 'cleaned'` },
]
