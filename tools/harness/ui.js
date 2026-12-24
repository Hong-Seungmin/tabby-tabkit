// usage: node ui.js '<json actions>'   actions: {click:"css"|{text:"..."}} {type:"txt"} {key:"Enter"} {wait:ms} {eval:"js"}
;(async () => {
  const actions = require(require("path").resolve(process.argv[2]))
  const targets = await (await fetch(`http://127.0.0.1:${process.env.TABBY_CDP_PORT || 9334}/json`)).json()
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.onopen = r)
  let id = 0; const pending = {}
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending[d.id]) { pending[d.id](d); delete pending[d.id] } }
  const send = (method, params) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value
  const failures = []
  for (const a of actions) {
    if (a.click) {
      const q = a.click.js ? `(${a.click.js})` : typeof a.click === 'string'
        ? `document.querySelector(${JSON.stringify(a.click)})`
        : `[...document.querySelectorAll(${JSON.stringify(a.click.sel || 'button, .list-group-item, a, tab-header, .dropdown-item')})].find(e => e.innerText && e.innerText.replace(/\\s+/g,'').includes(${JSON.stringify(a.click.text.replace(/\s+/g, ''))}))`
      const r = await ev(`(() => { const e = ${q}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return [b.x + b.width/2, b.y + b.height/2] })()`)
      if (!r) { console.log('NOT FOUND', JSON.stringify(a.click)); continue }
      const button = a.right ? 'right' : 'left'
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button, clickCount: 1 })
      console.log('clicked', JSON.stringify(a.click), r.map(Math.round).join(','))
    } else if (a.type) {
      await send('Input.insertText', { text: a.type })
    } else if (a.key) {
      const map = { Enter: [13, '\r'], Escape: [27, ''], Tab: [9, ''], PageDown: [34, ''], Backspace: [8, ''] }
      const [code, text] = map[a.key] || [0, '']
      const mods = a.mods || 0
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: a.key, code: a.code || a.key, windowsVirtualKeyCode: code, modifiers: mods })
      if (text) await send('Input.dispatchKeyEvent', { type: 'char', text, key: a.key, modifiers: mods })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: a.key, code: a.code || a.key, windowsVirtualKeyCode: code, modifiers: mods })
    } else if (a.dragEl) {
      // 임의의 요소를 다른 요소 위치로 끈다 (설정 목록 등). to.edge: 'top' | 'bottom'
      const center = async (js, scroll) => ev(`(() => { const e = (${js}); if (!e) return null; ${scroll ? "e.scrollIntoView({ block: 'center' });" : ''} const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.height, b.width] })()`)
      // 출발점으로 한 번만 스크롤한 뒤, 스크롤 없이 두 좌표를 잰다 (재는 도중 화면이 움직이면 좌표가 어긋난다)
      await center(a.dragEl.from, true)
      const t = await center(a.dragEl.to, false), f = await center(a.dragEl.from, false)
      if (!f || !t) { console.log('DRAG ELEMENT NOT FOUND'); continue }
      let dxOverride = null
      if (a.dragEl.dxEval) {
        // 끌 거리(px)를 페이지에서 계산 (드래그 기준 비율 시험용)
        dxOverride = await ev(`(() => { ${a.dragEl.dxEval} })()`)
      }
      const tx = dxOverride !== null ? f[0] + dxOverride : a.dragEl.axis === 'x' ? (a.dragEl.edge === 'left' ? t[0] - t[3] * 0.4 : t[0] + t[3] * 0.4) : t[0], ty = a.dragEl.axis === 'x' ? f[1] : (a.dragEl.edge === 'top' ? t[1] - t[2] * 0.4 : t[1] + t[2] * 0.4)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f[0], y: f[1] })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: f[0], y: f[1], button: 'left', clickCount: 1 })
      for (let i = 1; i <= 15; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: f[0] + (tx - f[0]) * i / 15, y: f[1] + (ty - f[1]) * i / 15, button: 'left', buttons: 1 })
        await new Promise(r => setTimeout(r, 40))
      }
      await new Promise(r => setTimeout(r, 250))
      if (a.dragEl.midEval) {
        // 놓기 전 상태(미리보기) 확인
        console.log('MID:', JSON.stringify(await ev(`(async () => { ${a.dragEl.midEval} })()`)))
      }
      if (a.dragEl.midShot) {
        // 놓기 전 화면 캡처 (미리보기 확인용)
        const shot = await send('Page.captureScreenshot', { format: 'png' })
        require('fs').writeFileSync(a.dragEl.midShot, Buffer.from(shot.result.data, 'base64'))
        console.log('MID SHOT:', a.dragEl.midShot)
      }
      if (a.dragEl.cancel) {
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tx, y: ty, button: 'left', clickCount: 1 })
      console.log('dragged element')
    } else if (a.drag) {
      const rects = await ev("[...document.querySelectorAll('app-root .tabs > tab-header')].map(h => { const b = h.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })")
      const f = rects[a.drag.from], t = rects[a.drag.to]
      if (!f || !t) { console.log('DRAG TARGET NOT FOUND', a.drag.from, a.drag.to); continue }
      let sx = f[0] + f[2] / 2, sy = f[1] + f[3] / 2
      if (a.drag.byChip) {
        // 그룹 이름표(탭바 위 레이어)를 잡고 끈다
        const c = await ev(`(() => { const s = window.__tabkit; const g = s.groupOf(s.app.tabs[${a.drag.from}]); const chip = g && s.decorator.labelOf(g.instanceId); if (!chip) return null; const b = chip.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })()`)
        if (!c) { console.log('CHIP NOT FOUND', a.drag.from); continue }
        sx = c[0]; sy = c[1]
      }
      const tx = a.drag.side === 'after' ? t[0] + t[2] * 0.85 : t[0] + t[2] * 0.15
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1 })
      const steps = 15
      for (let i = 1; i <= steps; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx + (tx - sx) * i / steps, y: sy, button: 'left', buttons: 1 })
        await new Promise(r => setTimeout(r, 40))
      }
      await new Promise(r => setTimeout(r, 200))
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tx, y: sy, button: 'left', clickCount: 1 })
      console.log('dragged', a.drag.from, '->', a.drag.to, a.drag.side)
    } else if (a.modals) {
      console.log('modals:', JSON.stringify(await ev("[...document.querySelectorAll('ngb-modal-window')].map(m => m.innerText.replace(/\\s+/g, ' ').slice(0, 90))")))
    } else if (a.wait) {
      await new Promise(r => setTimeout(r, a.wait))
    } else if (a.eval) {
      const res = await send('Runtime.evaluate', { expression: `(async () => { ${a.eval} })()`, awaitPromise: true, returnByValue: true })
      if (res.result?.exceptionDetails) {
        console.log('STEP FAILED:', (res.result.exceptionDetails.exception?.description || res.result.exceptionDetails.text || '').split('\n')[0])
        ws.close(); process.exit(1)
      }
      console.log(JSON.stringify(res.result?.result?.value))
    } else if (a.assert) {
      // 기대 동작을 기계적으로 판정한다. 코드는 { ok: boolean, detail?: any }를 돌려준다.
      // 판정 기준은 사용자가 겪는 결과(실제 연결, 실제 입력 등)로 잡는다. 탭 종류·문구 같은 내부 상태만 보지 않는다.
      const res = await send('Runtime.evaluate', { expression: `(async () => { ${a.assert} })()`, awaitPromise: true, returnByValue: true })
      const v = res.result?.result?.value
      const ok = !res.result?.exceptionDetails && v?.ok === true
      if (ok) {
        console.log(`PASS: ${a.name}`, JSON.stringify(v.detail ?? ''))
      } else {
        failures.push(a.name)
        console.log(`FAIL: ${a.name}`, JSON.stringify(res.result?.exceptionDetails?.exception?.description ?? v))
      }
    }
  }
  if (failures.length) {
    console.log(`ASSERTIONS FAILED (${failures.length}): ${failures.join(' / ')}`)
  }
  ws.close(); process.exit(failures.length ? 1 : 0)
})()
