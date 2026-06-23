/**
 * API 全局配置
 *
 * 【这个文件的作用】
 * 统一管理前后端通信的地址、超时时间，以及 Mock 模式的开关。
 * 所有 API 模块（project.js、auth.js 等）都从这里获取配置。
 *
 * 【开发 vs 生产】
 * - 开发环境（npm run dev）：前端跑 localhost:5173，/api 请求通过 Vite 代理转发到 localhost:3002
 *   所以 API_BASE_URL 为空字符串（''），axios 发相对路径即可
 * - 生产环境（服务器部署）：前端静态文件在 IIS 端口 80，需要直接连后端 3002 端口
 *   所以 API_BASE_URL = http://服务器IP:3002
 */

// 切换开关：true = 用本地 Mock 数据离线开发，false = 连接真实后端 API
export const USE_MOCK = false

// 后端地址：开发环境走 Vite 代理（空字符串），Electron/生产环境直接连后端
const isDev = import.meta.env.DEV
const isElectron = typeof window !== 'undefined' && window.electronAPI?.isElectron
const hostname = typeof window !== 'undefined' ? (window.location.hostname || 'localhost') : 'localhost'
export const API_BASE_URL = isDev ? '' : `http://${hostname}:3002`

// 请求超时：30秒（考虑到政务外网弱网环境）
export const API_TIMEOUT = 30000

/**
 * Mock 开关包装器
 *
 * 【为什么需要这个函数】
 * 之前每个 API 模块的每个函数里都写了这样的代码：
 *   if (USE_MOCK) { return mockService.xxx() }
 *   return request({ url: '/api/xxx', method: 'get' })
 *
 * 10 个 API 模块 × 平均 7 个函数 = 70+ 处重复的 if 判断。
 * 现在用 withMock 包装后，每个 API 函数只需一行：
 *   export const getXxx = withMock(真实调用函数, Mock模拟函数)
 *
 * @param {Function} realFn - 真实 API 调用（如 () => request({...})）
 * @param {Function} mockFn - Mock 服务的同名函数
 * @returns {Function} 包装函数：USE_MOCK=true 时走 mock，否则走真实 API
 */
export function withMock(realFn, mockFn) {
  return (...args) => {
    if (USE_MOCK) return mockFn(...args)
    return realFn(...args)
  }
}
