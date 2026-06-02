/**
 * 考古勘探项目管理平台 - 统一服务器
 * 
 * 同时服务：
 *   - /api/* 路由 → 后端 API (端口3002)
 *   - 其他路由   → 前端静态文件 + SPA 回退
 * 
 * 监听端口: 80 (HTTP) 和 3002 (API独立端口兼容)
 */

const express = require('express')
const { createProxyMiddleware } = require('http-proxy-middleware')
const path = require('path')
const fs = require('fs')

const FRONTEND_PORT = 80
const BACKEND_PORT = 3002
const DIST_PATH = path.join(__dirname, 'dist')

// 检查 dist 目录
if (!fs.existsSync(DIST_PATH)) {
  console.error('❌ 前端构建目录不存在: ' + DIST_PATH)
  console.error('请先运行: npm run build')
  process.exit(1)
}

const app = express()

// 代理 /api/* 到后端服务
app.use('/api', createProxyMiddleware({
  target: `http://localhost:${BACKEND_PORT}`,
  changeOrigin: true,
  on: {
    error: (err, req, res) => {
      console.error('[Proxy Error]', err.message)
      res.status(502).json({ code: 502, message: '后端服务不可用', error: err.message })
    }
  }
}))

// 代理 /uploads/* 到后端服务
app.use('/uploads', createProxyMiddleware({
  target: `http://localhost:${BACKEND_PORT}`,
  changeOrigin: true
}))

// 服务前端静态文件
app.use(express.static(DIST_PATH, {
  maxAge: '1d',
  etag: true
}))

// SPA 回退：所有未匹配路由返回 index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(DIST_PATH, 'index.html'))
})

app.listen(FRONTEND_PORT, '0.0.0.0', () => {
  console.log(`✅ 前端服务已启动: http://0.0.0.0:${FRONTEND_PORT}`)
  console.log(`✅ API 请求代理到: http://localhost:${BACKEND_PORT}`)
  console.log(`✅ 静态文件目录: ${DIST_PATH}`)
})
