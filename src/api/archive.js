import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 归档项目（检查附件）
export function archiveProject(projectId) {
  if (USE_MOCK) {
    return mockService.mockArchiveProject(projectId)
  }
  return request({
    url: `/api/projects/${projectId}/archive`,
    method: 'post'
  })
}

// 获取归档项目列表
export function getArchivedProjectList(params) {
  if (USE_MOCK) {
    return mockService.mockGetArchivedProjectList(params)
  }
  return request({
    url: '/api/projects/archived',
    method: 'get',
    params
  })
}

// 取消归档
export function unarchiveProject(projectId) {
  if (USE_MOCK) {
    return mockService.mockUnarchiveProject(projectId)
  }
  return request({
    url: `/api/projects/${projectId}/unarchive`,
    method: 'post'
  })
}

export default {
  archiveProject,
  getArchivedProjectList,
  unarchiveProject
}