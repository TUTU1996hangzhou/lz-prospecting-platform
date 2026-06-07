/**
 * Axios 请求实例 + 拦截器
 *
 * 【这个文件的核心职责】
 * 1. 创建统一的 axios 实例（baseURL、超时时间）
 * 2. 请求拦截器：自动从 localStorage 取出 JWT Token，附加到 Authorization 头
 * 3. 响应拦截器：检测 401（Token 过期），自动静默刷新 Token，重放失败的请求
 *
 * 【Token 刷新队列机制】
 * 假设用户打开了看板页面，页面同时发起了 3 个 API 请求（项目列表 + 统计 + 字典）。
 * 如果这 3 个请求同时返回 401（Token 刚好在同一秒过期），我们不想刷新 3 次 Token。
 *
 * 解决方案：
 * - 第 1 个 401 请求触发 Token 刷新（isRefreshing = true）
 * - 第 2、3 个请求发现正在刷新中，不重复刷新，而是加入等待队列
 * - Token 刷新成功后，队列中的请求拿到新 Token 自动重发
 *
 * 这就是 isRefreshing + refreshSubscribers 的作用。
 */

import axios from 'axios'
import { ElMessage } from 'element-plus'
import { API_BASE_URL } from './index'

// ===== 1. 创建 axios 实例 =====
const request = axios.create({
  baseURL: API_BASE_URL,          // 后端地址（开发环境为空，生产环境为 http://IP:3002）
  timeout: 30000,                 // 30秒超时（政务外网可能较慢）
  headers: {
    'Content-Type': 'application/json;charset=utf-8'
  }
})

// ===== 2. Token 刷新队列 =====
let isRefreshing = false            // 是否正在刷新 Token（防止并发刷新）
let refreshSubscribers = []         // 等待新 Token 的请求队列

/** Token 刷新完成后，通知所有排队请求重试 */
function onTokenRefreshed(newToken) {
  refreshSubscribers.forEach(cb => cb(newToken))
  refreshSubscribers = []
}

/** 将一个请求加入等待队列 */
function addRefreshSubscriber(cb) {
  refreshSubscribers.push(cb)
}

// ===== 3. 请求拦截器：自动加 JWT Token =====
request.interceptors.request.use(
  config => {
    // 登录接口不需要 Token（还没有 Token 呢）
    if (config.url.includes('/auth/login')) {
      return config
    }
    // 从 localStorage 取出 accessToken，附加到请求头
    const token = window.localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  error => {
    console.error('请求错误:', error)
    return Promise.reject(error)
  }
)

// ===== 4. 响应拦截器：处理 401 + 自动刷新 =====
request.interceptors.response.use(
  response => {
    // 文件下载的响应是 blob（二进制），直接返回原始数据
    if (response.config.responseType === 'blob') {
      return response.data
    }
    // 普通 JSON 响应：检查业务状态码
    const res = response.data
    if (res.code !== 200) {
      ElMessage.error(res.message || '请求失败')
      return Promise.reject(new Error(res.message || '请求失败'))
    }
    return res
  },
  async error => {
    const status = error.response?.status
    const originalRequest = error.config

    // 登录接口的 401 不需要刷新（密码错误就是错误，没必要刷新 Token）
    if (status === 401 && originalRequest.url.includes('/auth/login')) {
      return Promise.reject(new Error(error.response?.data?.message || '用户名或密码错误'))
    }

    // 其他接口返回 401（Token 过期了）
    if (status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // 场景：其他请求已经在刷新 Token 了，我排队等
        return new Promise(resolve => {
          addRefreshSubscriber(newToken => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            originalRequest._retry = true
            resolve(request(originalRequest))
          })
        })
      }

      // 场景：我是第一个遇到 401 的请求，我来负责刷新
      originalRequest._retry = true
      isRefreshing = true

      try {
        // 动态导入 auth store（避免循环依赖：request.js ↔ auth.js）
        const { useAuthStore } = await import('../stores/auth')
        const authStore = useAuthStore()
        const newToken = await authStore.refreshAccessToken()
        onTokenRefreshed(newToken)   // 通知排队的请求
        isRefreshing = false
        originalRequest.headers.Authorization = `Bearer ${newToken}`
        return request(originalRequest)  // 用新 Token 重试
      } catch (refreshError) {
        // Refresh Token 也过期了 → 彻底登出
        isRefreshing = false
        refreshSubscribers = []
        window.localStorage.removeItem('accessToken')
        window.localStorage.removeItem('refreshToken')
        window.localStorage.removeItem('userInfo')
        window.localStorage.removeItem('loginTime')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      }
    }

    console.error('响应错误:', error)
    ElMessage.error(error.message || '网络错误')
    return Promise.reject(error)
  }
)

export default request
