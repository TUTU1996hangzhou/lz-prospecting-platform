/**
 * 认证 API 模块 — 登录/登出/获取当前用户/刷新Token
 * 通过 withMock() 在真实JWT和后端Mock之间切换
 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 登录
export const login = withMock(
  (username, password) => request({ url: '/api/auth/login', method: 'post', data: { username, password } }),
  mockService.mockLogin
)

// 退出登录
export const logout = withMock(
  () => request({ url: '/api/auth/logout', method: 'post' }),
  mockService.mockLogout
)

// 获取当前用户
export const getCurrentUser = withMock(
  () => request({ url: '/api/auth/current', method: 'get' }),
  mockService.mockGetCurrentUser
)

// 刷新 access token（无Mock，直接调用真实API）
export function refreshToken(refreshToken) {
  return request({
    url: '/api/auth/refresh',
    method: 'post',
    data: { refreshToken }
  })
}
