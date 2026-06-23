/**
 * 良渚考古勘探管理平台 — 单机版启动器
 * 启动后端服务 + 打开浏览器
 */
const { spawn, exec } = require('child_process')
const path = require('path')
const http = require('http')

const BACKEND_DIR = path.join(__dirname, 'backend', 'src')
const PORT = 3002
const URL = `http://localhost:${PORT}`

console.log('════════════════════════════════════')
console.log('  良渚考古勘探管理平台 v1.0')
console.log('════════════════════════════════════')
console.log('')

// 启动后端
console.log('启动后端服务...')
const backend = spawn('node', ['index.js'], {
  cwd: BACKEND_DIR,
  stdio: 'inherit',
  windowsHide: false
})

backend.on('error', (err) => {
  console.error('后端启动失败:', err.message)
  console.log('请确认 Node.js 已安装并可用')
  process.exit(1)
})

// 等待后端就绪后打开浏览器
function waitAndOpen(retries = 30) {
  http.get(`${URL}/api/health`, (res) => {
    if (res.statusCode === 200) {
      console.log('')
      console.log(`✅ 服务已启动: ${URL}`)
      console.log('正在打开浏览器...')

      // 打开默认浏览器
      const cmd = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open'
      exec(`${cmd} ${URL}`)

      console.log('')
      console.log('按 Ctrl+C 停止服务')
    } else {
      retry()
    }
  }).on('error', () => {
    retry()
  })

  function retry() {
    if (retries-- > 0) {
      setTimeout(() => waitAndOpen(retries), 1000)
    } else {
      console.error('后端启动超时，请检查端口 3002 是否被占用')
      process.exit(1)
    }
  }
}

waitAndOpen()

// 退出时清理
process.on('SIGINT', () => {
  console.log('\n停止服务...')
  backend.kill()
  process.exit(0)
})
