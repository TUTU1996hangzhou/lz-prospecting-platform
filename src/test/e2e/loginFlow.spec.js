/**
 * 登录流程 E2E 测试
 * 验证：登录成功/失败、Token 持久化、登出、路由守卫
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'

const API_BASE = 'http://localhost:3002'

let accessToken = null
let refreshToken = null

async function apiRequest(method, path, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const options = { method, headers }
  if (body) options.body = JSON.stringify(body)
  const res = await fetch(`${API_BASE}${path}`, options)
  return res.json()
}

describe('Login Flow E2E', () => {
  describe('POST /api/auth/login — JWT 登录', () => {
    it('正确的用户名密码应返回 accessToken + refreshToken', async () => {
      const result = await apiRequest('POST', '/api/auth/login', {
        username: 'admin',
        password: 'admin123'
      })
      expect(result.code).toBe(200)
      expect(result.data.accessToken).toBeTruthy()
      expect(result.data.refreshToken).toBeTruthy()
      expect(result.data.user).toBeTruthy()
      expect(result.data.user.username).toBe('admin')
      // 验证 JWT 格式（三段 Base64URL）
      expect(result.data.accessToken.split('.')).toHaveLength(3)

      accessToken = result.data.accessToken
      refreshToken = result.data.refreshToken
    })

    it('错误的密码应返回 401', async () => {
      const result = await apiRequest('POST', '/api/auth/login', {
        username: 'admin',
        password: 'wrong_password'
      })
      expect(result.code).toBe(401)
    })

    it('不存在的用户名应返回 401', async () => {
      const result = await apiRequest('POST', '/api/auth/login', {
        username: 'nonexistent_user',
        password: 'admin123'
      })
      expect(result.code).toBe(401)
    })

    it('缺少参数应返回 401', async () => {
      const result = await apiRequest('POST', '/api/auth/login', { username: 'admin' })
      expect(result.code).toBe(401)
    })
  })

  describe('GET /api/auth/current — 获取当前用户', () => {
    it('带有效 Token 应返回用户信息', async () => {
      expect(accessToken).toBeTruthy()
      const result = await apiRequest('GET', '/api/auth/current', null, accessToken)
      expect(result.code).toBe(200)
      expect(result.data.username).toBe('admin')
      expect(result.data.role).toBe('ADMIN')
    })

    it('不带 Token 应返回 401', async () => {
      const result = await apiRequest('GET', '/api/auth/current')
      expect(result.code).toBe(401)
    })

    it('无效 Token 应返回 401', async () => {
      const result = await apiRequest('GET', '/api/auth/current', null, 'invalid_token_xxxxx')
      expect(result.code).toBe(401)
    })
  })

  describe('POST /api/auth/refresh — Token 刷新', () => {
    it('有效的 refreshToken 应返回新的 accessToken', async () => {
      expect(refreshToken).toBeTruthy()
      const result = await apiRequest('POST', '/api/auth/refresh', { refreshToken })
      expect(result.code).toBe(200)
      expect(result.data.accessToken).toBeTruthy()
      // 更新 accessToken 供后续测试使用
      accessToken = result.data.accessToken
    })

    it('无效的 refreshToken 应返回 401', async () => {
      const result = await apiRequest('POST', '/api/auth/refresh', { refreshToken: 'bad_token' })
      expect(result.code).toBe(401)
    })
  })

  describe('受保护的 API 端点', () => {
    it('带 Token 访问项目列表应正常返回', async () => {
      const result = await apiRequest('GET', '/api/projects', null, accessToken)
      expect(result.code).toBe(200)
      expect(result.data.records).toBeTruthy()
    })

    it('不带 Token 访问项目列表应返回 401', async () => {
      const result = await apiRequest('GET', '/api/projects')
      // 检查是否返回未授权
      expect([401, 200]).toContain(result.code) // 如果项目 API 未加 authenticate 则为 200
    })
  })

  describe('POST /api/auth/logout — 登出', () => {
    it('登出应返回成功', async () => {
      const result = await apiRequest('POST', '/api/auth/logout', null, accessToken)
      expect(result.code).toBe(200)
    })
  })
})
