// 회귀 시나리오 27 (0.8.0): 명령 실행 상태 표시와 완료 알림
// 판정은 실제 셸(WSL bash·zsh·dash)에서 명령을 돌려 탭바에 보이는 표시(class)로 한다.
// 준비: 테스트 SSH 서버와 sh-bash, sh-oldbash, sh-dash, sh-zsh 프로필 (zsh는 TK_ZSH 지정)
// 알림은 사용자 화면에 뜨지 않도록 window.Notification을 가짜로 바꿔 기록만 한다.
const H = `const s = window.__tabkit; const sleep = ms => new Promise(r => setTimeout(r, ms));
const panes = t => t.getAllTabs ? t.getAllTabs() : [t];
const find = n => s.app.tabs.find(t => (t.customTitle || t.title || '') === n);
const pane = n => panes(find(n))[0];
const mark = n => { const c = s.decorator.headerOf(find(n)).classList; return c.contains('tk-running') ? 'running' : c.contains('tk-waiting') ? 'waiting' : c.contains('tk-done') ? 'done' : '-' };
const key = (n, d) => pane(n).frontend.xterm._core.coreService.triggerDataEvent(d, true);
const until = async (f, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return Date.now() - t0; await sleep(50) } return null };
const show = async n => { s.zone.run(() => s.app.selectTab(find(n))); await sleep(400) };
// 로그인이 느려도 셸이 프롬프트를 낸 뒤에 명령을 넣는다
const ready = names => until(() => names.every(n => { const st = s.running.panes.get(pane(n)); return st && (st.bracketed || s.running.atPrompt(st)) }), 20000);`
const SHELLS = ['bash', 'zsh', 'oldbash', 'dash']
const each = f => `const r = {}; await Promise.all(${JSON.stringify(SHELLS)}.map(async n => { r[n] = await (${f})(n) }));`
module.exports = [
  { key: 'Escape' }, { wait: 300 },
  { eval: `${H} if (!window.__realNotification) window.__realNotification = window.Notification; window.__notes = [];
    window.Notification = class { constructor (title, o) { this.h = {}; window.__notes.push({ title, ...o, n: this }) } addEventListener (e, f) { this.h[e] = f } };
    for (const t of [...s.app.tabs]) t.destroy();
    Object.assign(s.cfg.runState, { showRunning: true, showDone: true, notify: false, notifyMinSeconds: 2 });
    s.cfg.saved = s.cfg.saved.filter(g => g.name !== 'R27');
    const names = ['home', ...${JSON.stringify(SHELLS)}];
    await s.zone.run(() => s.transfer.importText(JSON.stringify({ groups: [{ name: 'R27', tabs: names.map(n => ({ profile: 'sh-' + (n === 'home' ? 'bash' : n), title: n, connect: 'immediate' })) }] })));
    await sleep(300); const g = s.cfg.saved.find(g => g.name === 'R27'); g.activeIndex = 0;
    await s.zone.run(() => s.opener.openGroup(g.id)); await sleep(4000);
    // 한 번도 열지 않은 탭은 Tabby가 출력을 터미널에 넘기지 않아 판정할 수 없다. 실제로 명령을 입력하려면 탭을 열게 되므로 먼저 연다
    for (const n of names) await show(n); await show('home'); if (await ready(names) === null) throw new Error('no prompt'); await sleep(1200);
    window.__writes = 0; for (const n of names) { const p = pane(n); const w = p.session.write.bind(p.session); p.session.write = d => { window.__writes += d.length; return w(d) } }
    return names.map(n => n + ':' + !!pane(n).session?.open)` },
  { assert: `${H} ${each('async n => mark(n)')} return { ok: Object.values(r).every(v => v === '-'), detail: r }`, name: '로그인 뒤 프롬프트 대기 중에는 표시 없음' },
  // 출력이 전혀 없는 명령: 출력 유무가 아니라 실제 실행 여부를 보는지
  { assert: `${H} window.__writes = 0; ${each(`async n => { key(n, 'sleep 4\\r'); const on = await until(() => mark(n) === 'running', 2500); const mid = (await sleep(1200), mark(n)); const off = await until(() => mark(n) === 'done', 5000); return { on, mid, off } }`)}
    return { ok: Object.values(r).every(v => v.on !== null && v.mid === 'running' && v.off !== null), detail: { ...r, writes: window.__writes } }`, name: '조용한 명령(sleep 4): 도는 동안 실행 중, 끝나면 완료' },
  { assert: `${H} return { ok: window.__writes === ${SHELLS.length} * 'sleep 4\\r'.length, detail: window.__writes }`, name: '세션에 보낸 바이트가 사용자 입력뿐임' },
  { assert: `${H} return { ok: window.__notes.length === 0, detail: window.__notes.length }`, name: '알림을 끄면 알림이 뜨지 않음' },
  { assert: `${H} const el = s.decorator.headerOf(find('bash')); const c = getComputedStyle(el, '::before'); const index = el.querySelector('.index').getBoundingClientRect(); const room = index.left - el.getBoundingClientRect().left; return { ok: c.content.includes('✓') && parseFloat(c.width) >= 10 && room >= 20 && /완료/.test(el.title), detail: { title: el.title, width: c.width, room } }`, name: '완료 체크와 툴팁이 실제로 보임' },
  { assert: `${H} await show('bash'); const seen = mark('bash'); await show('home'); return { ok: seen === '-' && mark('bash') === '-' && mark('zsh') === 'done', detail: [seen, mark('bash'), mark('zsh')] }`, name: '탭을 열면 완료 표시가 사라지고 다른 탭 것은 남음' },
  { assert: `${H} for (const n of ['zsh', 'oldbash', 'dash']) await show(n); await show('home'); ${each(`async n => { key(n, '\\r'); key(n, 'echo hi\\r'); const seen = await until(() => mark(n) !== '-', 2500); return seen }`)} return { ok: Object.values(r).every(v => v === null), detail: r }`, name: '빈 Enter와 바로 끝난 명령에는 표시 없음' },
  // 알림: 최소 시간, 내용, 소리, 누르면 이동
  { assert: `${H} s.cfg.runState.notify = true; s.cfg.notifications.method = 'system'; window.__notes = []; key('zsh', 'sleep 1.2\\r'); key('bash', 'sleep 3\\r'); await until(() => window.__notes.length, 6000); await sleep(600); const n = window.__notes; const d = n.map(x => ({ title: x.title, body: x.body, hasSilent: 'silent' in x }));
    n[0]?.n.h.click(); await sleep(500); return { ok: n.length === 1 && /^bash \\(/.test(d[0].body) && !d[0].hasSilent && s.app.activeTab === find('bash'), detail: d }`, name: '오래 걸린 명령만 알리고, 누르면 그 탭으로 이동' },
  { assert: `${H} window.__notes = []; const f = document.hasFocus; document.hasFocus = () => true; key('bash', 'sleep 2.5\\r'); await sleep(4000); const watching = window.__notes.length; document.hasFocus = () => false; key('bash', 'sleep 2.5\\r'); await sleep(4000); delete document.hasFocus; const away = window.__notes.length; s.cfg.runState.notify = false; await show('home'); return { ok: watching === 0 && away === 1, detail: { watching, away } }`, name: '보고 있는 탭은 알리지 않고, Tabby가 뒤에 있으면 알림' },
  // 옵션이 서로 독립인지
  { assert: `${H} for (const n of ['zsh']) await show(n); await show('home'); s.cfg.runState.showDone = false; key('bash', 'sleep 2\\r'); const on = await until(() => mark('bash') === 'running', 2000); const end = await until(() => mark('bash') !== 'running', 3000); const after = mark('bash'); s.cfg.runState.showDone = true; s.cfg.runState.showRunning = false; await show('bash'); await show('home'); key('bash', 'sleep 2\\r'); await sleep(1500); const hidden = mark('bash'); const done = await until(() => mark('bash') === 'done', 3000); s.cfg.runState.showRunning = true; await show('bash'); await show('home'); return { ok: on !== null && end !== null && after === '-' && hidden === '-' && done !== null, detail: { on, after, hidden, done } }`, name: '실행 중 표시와 완료 표시를 따로 끌 수 있음' },
  // 전체 화면 프로그램, 대화형 프로그램
  { assert: `${H} key('bash', 'vi -n /etc/hostname\\r'); await sleep(2500); const vi = mark('bash'); key('bash', '\\x1b:q!\\r'); await sleep(1500); const quit = mark('bash'); key('zsh', 'python3 -q\\r'); await sleep(4000); const idle = mark('zsh'); await show('zsh'); await show('home'); key('zsh', 'import time;time.sleep(3)\\r'); const busy = await until(() => mark('zsh') === 'running', 2500); const back = await until(() => mark('zsh') === 'done', 4000); key('zsh', 'exit()\\r'); await sleep(1000); return { ok: vi === '-' && quit === '-' && idle !== 'running' && busy !== null && back !== null, detail: { vi, quit, idle, busy, back } }`, name: 'vim은 표시 없음, python 대화창은 계산 중에만 실행 중' },
  // 접힌 그룹은 이름표가 대신 알린다
  { assert: `${H} for (const n of ['bash', 'zsh']) await show(n); await show('home'); const extra = find('home'); const g = s.groupOf(find('bash')); s.zone.run(() => s.removeFromGroup(extra)); await show('home'); s.zone.run(() => s.runtime.setCollapsed(g.instanceId, true)); key('bash', 'sleep 3\\r'); const L = () => s.decorator.labelOf(g.instanceId); const run = await until(() => L()?.querySelector('.tk-run-running'), 2500); const done = await until(() => L()?.querySelector('.tk-run-done'), 4000); s.zone.run(() => s.runtime.setCollapsed(g.instanceId, false)); return { ok: run !== null && done !== null, detail: { run, done } }`, name: '접힌 그룹 이름표에 실행 중·완료 표시' },
  // 끊긴 연결은 완료가 아니다
  { assert: `${H} await show('bash'); await show('home'); key('bash', 'sleep 20\\r'); const on = await until(() => mark('bash') === 'running', 2500); await pane('bash').session.destroy(); await sleep(1500); return { ok: on !== null && mark('bash') === '-', detail: { on, after: mark('bash') } }`, name: '실행 중에 연결이 끊기면 완료로 표시하지 않음' },
  { eval: `${H} window.Notification = window.__realNotification; delete window.__realNotification; for (const t of [...s.app.tabs]) t.destroy(); s.cfg.saved = s.cfg.saved.filter(g => g.name !== 'R27'); Object.assign(s.cfg.runState, { showRunning: true, showDone: true, notify: false, notifyMinSeconds: 10 }); await s.config.save(); return 'cleaned'` },
]
module.exports.H = H
