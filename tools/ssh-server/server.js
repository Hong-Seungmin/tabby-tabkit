// PoC용 로컬 SSH 서버 (127.0.0.1:2222). 접속·인증 시도를 events.log에 시각과 함께 기록한다.
// user* 계정: 비밀번호 'poc' 필요 / auto* 계정: 인증 없이 통과 (인증정보가 저장된 상황 재현)
const fs = require('fs'), path = require('path')
const { Server, utils } = require('ssh2')
// sh-<종류> 계정: 인증 없이 통과하고 WSL의 진짜 셸을 띄운다 (명령 실행 상태 시험용, 회귀 27)
//   sh-bash: 기본 bash / sh-oldbash: 붙여넣기 모드를 끈 bash(5.0 이하처럼 신호 없음) / sh-dash / sh-zsh: TK_ZSH(=zsh 경로), TK_ZDOTDIR
//   환경 변수와 임시 프로세스로만 바꾼다. WSL의 셸 설정 파일은 건드리지 않는다
const { spawn } = require('child_process')
const SHELLS = {
  bash: 'exec bash -i',
  oldbash: `printf 'set enable-bracketed-paste off\\n' > /tmp/tk-inputrc; INPUTRC=/tmp/tk-inputrc exec bash -i`,
  dash: 'exec sh -i',
  zsh: `ZDOTDIR=${process.env.TK_ZDOTDIR || '/nonexistent'} exec ${process.env.TK_ZSH || 'zsh'} -i`,
}
function realShell (ch, kind) {
  const inner = `stty rows 30 cols 110; cd /tmp; export TERM=xterm-256color HISTFILE=/dev/null; ${SHELLS[kind]}`
  const p = spawn('wsl.exe', ['-e', 'script', '-qfc', inner, '/dev/null'], { env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
  p.stdout.on('data', d => ch.write(d))
  p.stderr.on('data', d => ch.write(d))
  ch.on('data', d => { log('input', { kind, bytes: d.length }); p.stdin.write(d) })
  ch.on('close', () => p.kill())
  p.on('close', () => { ch.exit(0); ch.end() })
}
// 호스트 키는 저장소에 넣지 않는다. 없으면 처음 실행할 때 만든다 (.gitignore 대상)
const KEY = path.join(__dirname, 'hostkey')
if (!fs.existsSync(KEY)) fs.writeFileSync(KEY, utils.generateKeyPairSync('ed25519').private)
const LOG = path.join(__dirname, 'events.log')
const log = (ev, d = {}) => { const line = JSON.stringify({ t: Date.now(), ev, ...d }); console.log(line); fs.appendFileSync(LOG, line + '\n') }
let n = 0
new Server({ hostKeys: [fs.readFileSync(KEY)] }, client => {
  const id = ++n
  let user = ''
  log('tcp-connect', { id })
  client.on('authentication', ctx => {
    log('auth-attempt', { id, user: ctx.username, method: ctx.method })
    user = ctx.username
    if (/^(auto|sh-)/.test(ctx.username)) return ctx.accept()
    if (ctx.method === 'password' && ctx.password === 'poc') return ctx.accept()
    if (ctx.method === 'keyboard-interactive') {
      return ctx.prompt([{ prompt: 'Password: ', echo: false }], answers => answers[0] === 'poc' ? ctx.accept() : ctx.reject())
    }
    ctx.reject(['password', 'keyboard-interactive'])
  }).on('ready', () => {
    log('auth-ok', { id })
    client.on('session', accept => {
      const session = accept()
      // 툴바 서버 정보용 실행 채널: 받은 명령을 WSL의 sh에서 그대로 돌린다
      session.on('exec', (accept, reject, info) => {
        log('exec', { id, user, command: info.command.slice(0, 80) })
        const ch = accept()
        const p = spawn('wsl.exe', ['-e', 'sh', '-c', info.command], { env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
        p.stdout.on('data', d => ch.write(d))
        p.stderr.on('data', d => ch.stderr.write(d))
        ch.on('data', d => p.stdin.write(d)).on('end', () => p.stdin.end()).on('close', () => p.kill())
        p.stdin.on('error', () => {})
        p.on('close', code => { ch.exit(code ?? 1); ch.end() })
      })
      session.on('pty', a => a && a())
      session.on('window-change', a => a && a())
      session.on('env', a => a && a())
      session.on('shell', accept => {
        const ch = accept()
        log('shell', { id, user })
        const kind = user.replace('sh-', '')
        if (user.startsWith('sh-') && SHELLS[kind]) return realShell(ch, kind)
        ch.write(`poc ssh session #${id}\r\n$ `)
        ch.on('data', d => ch.write(d.toString().replace(/\r/g, '\r\n$ ')))
      })
    })
  }).on('close', () => log('close', { id })).on('error', e => log('error', { id, msg: e.message }))
}).listen(2222, '127.0.0.1', () => log('listening', { port: 2222 }))
