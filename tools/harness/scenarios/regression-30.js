// 회귀 시나리오 30 (0.10.1): 서버 정보 예시 이름은 화면 언어와 상관없이 영문, 이전에 넣은 예시는 한 번만 바꾼다
const H = "const s = window.__tabkit; const sleep = ms => new Promise(r => setTimeout(r, ms)); const info = s.cfg.toolbar.info; const labels = () => info.items.map(i => i.label).join();"
module.exports = [
  { key: 'Escape' },
  { eval: `${H} window.__info = JSON.parse(JSON.stringify({ items: info.items, enabled: info.enabled, lang: s.config.store.language })); for (const t of [...s.app.tabs]) t.destroy(); info.items = []; info.enabled = true; s.config.store.language = 'ko-KR'; await s.config.save(); await sleep(500); return 'ready'` },
  { click: { js: "[...document.querySelectorAll('button.btn-tab-bar')].pop()" } }, { wait: 1500 },
  { click: { sel: 'a, .nav-link, button', text: 'TabKit' } }, { wait: 1000 },
  { click: { js: "[...document.querySelectorAll('tabkit-settings a.nav-link')].find(e => e.innerText.trim() === '툴바')" } }, { wait: 600 },
  { click: { js: "[...document.querySelectorAll('tabkit-settings button')].find(e => e.innerText.trim() === '예시 넣기')" } }, { wait: 600 },
  { assert: `${H} return { ok: labels() === 'Load,Memory,Disk,Uptime', detail: labels() }`, name: '한국어 화면에서 예시를 넣어도 영문 이름' },
  { assert: `${H} const it = (label, command) => ({ enabled: true, label, command, profileId: '' }); info.items = [it('부하', "cut -d' ' -f1-3 /proc/loadavg"), it('메모리', 'free -g | tail -1'), it('ディスク', 'df -h /'), it('가동', 'uptime -p'), it('메모리', 'cat /my/own'), it('내 부하', 'cat /proc/loadavg')]; info.englishLabels = false; await s.migration.migrateConfig(); const first = labels(); const command = info.items[1].command; info.items = [it('부하', 'cat /proc/loadavg')]; await s.migration.migrateConfig(); const second = labels(); return { ok: first === 'Load,Memory,Disk,Uptime,메모리,내 부하' && command === 'free -g | tail -1' && second === '부하', detail: { first, second } }`, name: '이전에 넣은 예시만 영문으로, 직접 정한 이름과 명령은 그대로, 한 번만' },
  { eval: `${H} info.items = window.__info.items; info.enabled = window.__info.enabled; s.config.store.language = window.__info.lang; await s.config.save(); return 'cleaned'` },
]
