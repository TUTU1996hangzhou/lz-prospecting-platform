import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 获取用户列表
export function getUserList(params) {
  if (USE_MOCK) {
    return mockService.mockGetUserList(params)
  }
  return request({
    url: '/api/users',
    method: 'get',
    params
  })
}

// 获取用户详情
export function getUserDetail(id) {
  if (USE_MOCK) {
    return mockService.mockGetUserDetail(id)
  }
  return request({
    url: `/api/users/${id}`,
    method: 'get'
  })
}

// 创建用户
export function createUser(data) {
  if (USE_MOCK) {
    return mockService.mockCreateUser(data)
  }
  return request({
    url: '/api/users',
    method: 'post',
    data
  })
}

// 更新用户
export function updateUser(id, data) {
  if (USE_MOCK) {
    return mockService.mockUpdateUser(id, data)
  }
  return request({
    url: `/api/users/${id}`,
    method: 'put',
    data
  })
}

// 删除用户
export function deleteUser(id) {
  if (USE_MOCK) {
    return mockService.mockDeleteUser(id)
  }
  return request({
    url: `/api/users/${id}`,
    method: 'delete'
  })
}

// 重置密码
export function resetPassword(id) {
  if (USE_MOCK) {
    return mockService.mockResetPassword(id)
  }
  return request({
    url: `/api/users/${id}/reset-password`,
    method: 'post'
  })
}

export default {
  getUserList,
  getUserDetail,
  createUser,
  updateUser,
  deleteUser,
  resetPassword
}