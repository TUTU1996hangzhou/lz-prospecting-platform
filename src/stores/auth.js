import { defineStore } from 'pinia'
import { login as loginApi, logout as logoutApi, refreshToken as refreshTokenApi } from '../api/auth'

/**
 * 认证状态管理
 * 统一管理用户登录态、token、用户信息
 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    // Access Token（短期，2小时）
    accessToken: localStorage.getItem('accessToken') || '',
    // Refresh Token（长期，7天）
    refreshToken: localStorage.getItem('refreshToken') || '',
    // 登录时间戳
    loginTime: (() => { const t = parseInt(localStorage.getItem('loginTime')); return isNaN(t) ? 0 : t })(),
    // 用户信息
    userInfo: null,
    // 是否已初始化（防止重复从 localStorage 解析）
    initialized: false
  }),

  getters: {
    /** 是否已登录 */
    isLoggedIn: (state) => !!state.accessToken && !!state.userInfo,

    /** 用户角色 */
    userRole: (state) => state.userInfo?.role || '',

    /** 是否管理员 */
    isAdmin: (state) => state.userInfo?.role === 'ADMIN',

    /** Access Token 是否过期（2小时有效期） */
    isAccessTokenExpired: (state) => {
      if (!state.loginTime) return true
      return Date.now() - state.loginTime > 2 * 60 * 60 * 1000
    },

    /** Refresh Token 是否过期（7天有效期） */
    isRefreshTokenExpired: (state) => {
      if (!state.loginTime) return true
      return Date.now() - state.loginTime > 7 * 24 * 60 * 60 * 1000
    }
  },

  actions: {
    /** 从 localStorage 恢复用户信息 */
    restoreFromStorage() {
      if (this.initialized) return
      try {
        const userInfo = localStorage.getItem('userInfo')
        if (userInfo) {
          this.userInfo = JSON.parse(userInfo)
        }
      } catch {
        this.userInfo = null
      }
      this.initialized = true
    },

    /** 登录 */
    async login(username, password) {
      const res = await loginApi(username, password)
      const data = res.data || res

      // 存储 token 和用户信息（兼容 mock 和真实 API 的字段名差异）
      this.accessToken = data.token
      this.refreshToken = data.refreshToken || ''
      this.loginTime = Date.now()
      const userData = data.user || data.userInfo || null
      this.userInfo = userData
      this.initialized = true

      // 持久化到 localStorage
      localStorage.setItem('accessToken', data.token)
      localStorage.setItem('loginTime', String(Date.now()))
      if (data.refreshToken) {
        localStorage.setItem('refreshToken', data.refreshToken)
      }
      if (userData) {
        localStorage.setItem('userInfo', JSON.stringify(userData))
      }

      return data
    },

    /** 退出登录 */
    async logout() {
      try {
        await logoutApi()
      } catch {
        // 退出时忽略 API 错误
      }

      // 清空状态
      this.accessToken = ''
      this.refreshToken = ''
      this.loginTime = 0
      this.userInfo = null

      // 清空 localStorage
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('userInfo')
      localStorage.removeItem('loginTime')
    },

    /** 刷新 Access Token */
    async refreshAccessToken() {
      if (!this.refreshToken || this.isRefreshTokenExpired) {
        this.logout()
        throw new Error('登录已过期，请重新登录')
      }
      try {
        const res = await refreshTokenApi(this.refreshToken)
        const data = res.data || res
        this.accessToken = data.token
        this.loginTime = Date.now()
        localStorage.setItem('accessToken', data.token)
        localStorage.setItem('loginTime', String(Date.now()))
        return data.token
      } catch (error) {
        // refresh token 也失效了
        this.logout()
        throw new Error('登录已过期，请重新登录')
      }
    },

    /** 检查权限 */
    hasRole(roles) {
      if (!roles || roles.length === 0) return true
      return roles.includes(this.userRole)
    }
  }
})
