import axios from 'axios'
import { ElMessage } from 'element-plus'
import { API_BASE_URL } from './index'

// 创建axios实例
const request = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 政务外网弱网环境，30秒超时
  headers: {
    'Content-Type': 'application/json;charset=utf-8'
  }
})

// 是否正在刷新 token
let isRefreshing = false
// 等待 token 刷新的请求队列
let refreshSubscribers = []

function onTokenRefreshed(newToken) {
  refreshSubscribers.forEach(cb => cb(newToken))
  refreshSubscribers = []
}

function addRefreshSubscriber(cb) {
  refreshSubscribers.push(cb)
}

// 请求拦截器
request.interceptors.request.use(
  config => {
    // 登录接口不需要 token
    if (config.url.includes('/auth/login')) {
      return config
    }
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

// 响应拦截器
request.interceptors.response.use(
  response => {
    // blob 响应直接返回（如文件下载）
    if (response.config.responseType === 'blob') {
      return response.data
    }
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

    // 登录接口的 401 不尝试刷新 token
    if (status === 401 && originalRequest.url.includes('/auth/login')) {
      return Promise.reject(new Error(error.response?.data?.message || '用户名或密码错误'))
    }

    if (status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // 有其他请求正在刷新 token，排队等待
        return new Promise(resolve => {
          addRefreshSubscriber(newToken => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            originalRequest._retry = true
            resolve(request(originalRequest))
          })
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        // 动态导入避免循环依赖
        const { useAuthStore } = await import('../stores/auth')
        const authStore = useAuthStore()
        const newToken = await authStore.refreshAccessToken()
        onTokenRefreshed(newToken)
        isRefreshing = false
        originalRequest.headers.Authorization = `Bearer ${newToken}`
        return request(originalRequest)
      } catch (refreshError) {
        isRefreshing = false
        refreshSubscribers = []
        // refresh 也失败了，跳转到登录页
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
