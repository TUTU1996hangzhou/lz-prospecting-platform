import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 获取事件列表
export function getEventList(projectId) {
  if (USE_MOCK) {
    return mockService.mockGetEventList(projectId)
  }
  return request({
    url: `/api/projects/${projectId}/events`,
    method: 'get'
  })
}

// 添加事件
export function addEvent(projectId, data) {
  if (USE_MOCK) {
    return mockService.mockAddEvent(projectId, data)
  }
  return request({
    url: `/api/projects/${projectId}/events`,
    method: 'post',
    data
  })
}

// 删除事件
export function deleteEvent(eventId) {
  if (USE_MOCK) {
    return mockService.mockDeleteEvent(eventId)
  }
  return request({
    url: `/api/events/${eventId}`,
    method: 'delete'
  })
}

// 获取事件类型
export function getEventTypes() {
  if (USE_MOCK) {
    return mockService.mockGetEventTypes()
  }
  return request({
    url: '/api/events/types',
    method: 'get'
  })
}
