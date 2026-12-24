// 회귀 시나리오 29c (0.10.0): 알림 설정 탭의 구성과 이전 버전 설정 옮기기
const H = require('./regression-27').H + `
const root = () => document.querySelector('tabkit-settings');
const heads = () => [...root().querySelectorAll('h5')].map(e => e.innerText.trim());
const titles = () => [...root().querySelectorAll('.form-line .title')].map(e => e.innerText.trim());`
module.exports = [
  { assert: `${H} const raw = s.config._store.tabkit; raw.runState = { ...raw.runState, notifyMethod: 'tabby', notifySound: false, notifyVolume: 30, notify: true }; await s.migration.migrateConfig(); const n = { ...raw.notifications }; const left = Object.keys(raw.runState).filter(k => /Method|Sound|Volume/.test(k)); const kept = raw.runState.notify; Object.assign(s.cfg.notifications, { method: 'system', sound: true, volume: 50 }); s.cfg.runState.notify = false; await s.config.save(); return { ok: n.method === 'tabby' && n.sound === false && n.volume === 30 && !left.length && kept === true, detail: { n, left, kept } }`, name: '0.9.0의 알림 방식·소리·크기가 새 위치로 옮겨짐' },
  { key: 'Escape' }, { eval: `${H} for (const t of [...s.app.tabs]) t.destroy(); await sleep(500); return 'ready'` },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { assert: `${H} const nav = [...root().querySelectorAll('a.nav-link')].map(e => e.innerText.trim()); const general = heads(); return { ok: nav.join() === '일반,탭 그룹,알림,툴바' && !general.some(x => /명령/.test(x)), detail: { nav, general } }`, name: '설정 탭 순서, 일반 탭에는 명령 상태가 없음' },
  { click: { js: "[...document.querySelectorAll('tabkit-settings a.nav-link')].find(e => e.innerText.trim() === '알림')" } }, { wait: 600 },
  { assert: `${H} const a = titles(); const sel = root().querySelector('select'); sel.value = 'tabby'; sel.dispatchEvent(new Event('change')); await sleep(400); const b = titles(); return { ok: heads().join() === '공통,명령 상태' && !a.includes('알림 소리') && b.length === a.length + 2 && s.cfg.notifications.method === 'tabby', detail: { heads: heads(), b } }`, name: '알림 탭: 공통 아래 명령 상태, 소리는 Tabby 팝업일 때만' },
]
