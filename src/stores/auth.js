/**
 * 认证状态管理 (Pinia Store)
 *
 * 【这个文件管什么】
 * - 用户登录/登出
 * - JWT Token（AccessToken 短期 + RefreshToken 长期）的存储和刷新
 * - 用户信息（角色、姓名）的持久化
 *
 * 【Token 双保险机制】
 * ┌──────────────┬─────────────┬──────────────────────┐
 * │   Token 类型  │   有效期     │       用途           │
 * ├──────────────┼─────────────┼──────────────────────┤
 * │ accessToken  │   2 小时    │ 每次请求附带，验证身份  │
 * │ refreshToken │   7 天      │ accessToken过期后换新的 │
 * └──────────────┴─────────────┴──────────────────────┘
 *
 * 这样设计的好处：即使 accessToken 被盗，2小时后就失效了，损失有限。
 * refreshToken 只在刷新时使用，平时不传输，更安全。
 *
 * 【持久化策略】
 * Token 存在 localStorage 中，关闭浏览器后不丢失，下次打开自动恢复登录态。
 */

import { defineStore } from 'pinia'
import { login as loginApi, logout as logoutApi, refreshToken as refreshTokenApi } from '../api/auth'

export const useAuthStore = defineStore('auth', {
  // ===== 状态（响应式数据） =====
  state: () => ({
    /** 短期 Token，每次 API 请求都带在 Authorization 头里 */
    accessToken: localStorage.getItem('accessToken') || '',
    /** 长期 Token，只用来换新的 accessToken，平时不传输 */
    refreshToken: localStorage.getItem('refreshToken') || '',
    /** 登录时间戳，用来判断 Token 是否过期 */
    loginTime: (() => {
      const t = parseInt(localStorage.getItem('loginTime'))
      return isNaN(t) ? 0 : t
    })(),
    /** 当前登录用户的信息（姓名、角色、电话等） */
    userInfo: null,
    /** 是否已从 localStorage 恢复过（防止重复解析） */
    initialized: false
  }),

  // ===== 计算属性（派生状态） =====
  getters: {
    /** 是否已登录：有 Token + 有用户信息 */
    isLoggedIn: (state) => !!state.accessToken && !!state.userInfo,

    /** 用户角色（ADMIN 或 USER） */
    userRole: (state) => state.userInfo?.role || '',

    /** 是否是系统管理员 */
    isAdmin: (state) => state.userInfo?.role === 'ADMIN',

    /** Access Token 是否过期（2小时） */
    isAccessTokenExpired: (state) => {
      if (!state.loginTime) return true
      return Date.now() - state.loginTime > 2 * 60 * 60 * 1000
    },

    /** Refresh Token 是否过期（7天） */
    isRefreshTokenExpired: (state) => {
      if (!state.loginTime) return true
      return Date.now() - state.loginTime > 7 * 24 * 60 * 60 * 1000
    }
  },

  // ===== 动作（修改状态的方法） =====
  actions: {
    /**
     * 从 localStorage 恢复登录态
     * 应用启动时调用，避免刷新页面后丢失登录状态
     */
    restoreFromStorage() {
      if (this.initialized) return  // 已经恢复过了，不重复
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

    /**
     * 登录
     * 1. 调用后端 API 验证用户名密码
     * 2. 拿到 JWT Token 对（accessToken + refreshToken）
     * 3. 持久化到 localStorage
     */
    async login(username, password) {
      const res = await loginApi(username, password)
      const data = res.data || res

      // 兼容新旧API：新JWT返回 accessToken，旧mock返回 token
      const token = data.accessToken || data.token
      const refresh = data.refreshToken || ''
      const userData = data.user || data.userInfo || null

      // 更新内存状态
      this.accessToken = token
      this.refreshToken = refresh
      this.loginTime = Date.now()
      this.userInfo = userData
      this.initialized = true

      // 持久化到 localStorage（关浏览器不丢）
      localStorage.setItem('accessToken', token)
      localStorage.setItem('loginTime', String(Date.now()))
      if (refresh) localStorage.setItem('refreshToken', refresh)
      if (userData) localStorage.setItem('userInfo', JSON.stringify(userData))

      return data
    },

    /**
     * 登出
     * 清除所有 Token 和用户信息，跳回登录页
     */
    async logout() {
      try { await logoutApi() } catch { /* 登出失败不影响清除本地状态 */ }

      this.accessToken = ''
      this.refreshToken = ''
      this.loginTime = 0
      this.userInfo = null
      this.initialized = false

      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('userInfo')
      localStorage.removeItem('loginTime')
    },

    /**
     * 静默刷新 Access Token
     *
     * 【什么时候调用】
     * - axios 拦截器检测到 401 时
     * - 路由守卫检测到 accessToken 过期时
     *
     * 【流程】
     * refreshToken → POST /api/auth/refresh → 新 accessToken → 更新 localStorage
     */
    async refreshAccessToken() {
      if (!this.refreshToken || this.isRefreshTokenExpired) {
        this.logout()
        throw new Error('登录已过期，请重新登录')
      }
      try {
        const res = await refreshTokenApi(this.refreshToken)
        const data = res.data || res
        const newToken = data.accessToken || data.token
        this.accessToken = newToken
        this.loginTime = Date.now()
        localStorage.setItem('accessToken', newToken)
        localStorage.setItem('loginTime', String(Date.now()))
        return newToken
      } catch (error) {
        this.logout()
        throw new Error('登录已过期，请重新登录')
      }
    },

    /**
     * 角色权限检查
     * @param {string[]} roles - 允许的角色列表，如 ['ADMIN']
     */
    hasRole(roles) {
      if (!roles || roles.length === 0) return true  // 没限制 = 所有人可访问
      return roles.includes(this.userRole)
    }
  }
})
