import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 登录
export function login(username, password) {
  if (USE_MOCK) {
    return mockService.mockLogin(username, password)
  }
  return request({
    url: '/api/auth/login',
    method: 'post',
    data: { username, password }
  })
}

// 退出登录
export function logout() {
  if (USE_MOCK) {
    return mockService.mockLogout()
  }
  return request({
    url: '/api/auth/logout',
    method: 'post'
  })
}

// 获取当前用户
export function getCurrentUser() {
  if (USE_MOCK) {
    return mockService.mockGetCurrentUser()
  }
  return request({
    url: '/api/auth/current',
    method: 'get'
  })
}

export default {
  login,
  logout,
  getCurrentUser
}