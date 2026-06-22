/**
 * 良渚考古勘探管理平台 — Electron 窗口启动器
 * 启动后端并在独立窗口中显示前端界面
 */
const { app, BrowserWindow } = require('electron')
const { spawn } = require('child_process')
const path = require('path')
const http = require('http')

const PORT = 3002
const URL = `http://localhost:${PORT}`

// 把 Electron 缓存目录设到项目里，避免系统 AppData 权限问题
app.setPath('cache', path.join(__dirname, '.electron-cache'))

// 启动后端
const backend = spawn('node', ['index.js'], {
  cwd: path.join(__dirname, 'backend', 'src'),
  stdio: 'ignore',
  windowsHide: true
})

// 等待后端就绪后创建窗口
function waitAndOpen(retries = 30) {
  http.get(`${URL}/api/health`, (res) => {
    if (res.statusCode === 200) {
      const win = new BrowserWindow({
        width: 1400, height: 900,
        minWidth: 1024, minHeight: 680,
        title: '良渚考古勘探管理平台',
        show: false
      })
      // 清除 HTTP 缓存，防止旧的无 Content-Type 响应被复用
      win.webContents.session.clearCache()
      win.once('ready-to-show', () => win.show())
      win.loadURL(URL)
      win.on('closed', () => {
        backend.kill()
        app.quit()
      })
    } else {
      retry()
    }
  }).on('error', () => {
    if (retries-- > 0) setTimeout(() => waitAndOpen(retries), 1000)
    else { app.quit() }
  })
}

app.on('ready', () => waitAndOpen())
app.on('before-quit', () => backend.kill())
