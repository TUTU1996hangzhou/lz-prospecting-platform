/** 用户 API 模块 — 用户CRUD + 密码重置（管理员功能） */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取用户列表
export const getUserList = withMock(
  (params) => request({ url: '/api/users', method: 'get', params }),
  mockService.mockGetUserList
)

// 获取用户详情
export const getUserDetail = withMock(
  (id) => request({ url: `/api/users/${id}`, method: 'get' }),
  mockService.mockGetUserDetail
)

// 创建用户
export const createUser = withMock(
  (data) => request({ url: '/api/users', method: 'post', data }),
  mockService.mockCreateUser
)

// 更新用户
export const updateUser = withMock(
  (id, data) => request({ url: `/api/users/${id}`, method: 'put', data }),
  mockService.mockUpdateUser
)

// 删除用户
export const deleteUser = withMock(
  (id) => request({ url: `/api/users/${id}`, method: 'delete' }),
  mockService.mockDeleteUser
)

// 重置密码
export const resetPassword = withMock(
  (id) => request({ url: `/api/users/${id}/reset-password`, method: 'post' }),
  mockService.mockResetPassword
)
