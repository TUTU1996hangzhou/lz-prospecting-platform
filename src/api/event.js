/** 事件 API 模块 — 项目大事记CRUD */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取事件列表
export const getEventList = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}/events`, method: 'get' }),
  mockService.mockGetEventList
)

// 添加事件
export const addEvent = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/events`, method: 'post', data }),
  mockService.mockAddEvent
)

// 删除事件
export const deleteEvent = withMock(
  (eventId) => request({ url: `/api/events/${eventId}`, method: 'delete' }),
  mockService.mockDeleteEvent
)

// 获取事件类型
export const getEventTypes = withMock(
  () => request({ url: '/api/events/types', method: 'get' }),
  mockService.mockGetEventTypes
)
