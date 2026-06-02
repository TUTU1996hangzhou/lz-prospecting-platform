import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 获取项目列表
export function getProjectList(params) {
  if (USE_MOCK) {
    return mockService.mockGetProjectList(params)
  }
  return request({
    url: '/api/projects',
    method: 'get',
    params
  })
}

// 获取项目详情
export function getProjectDetail(projectId) {
  if (USE_MOCK) {
    return mockService.mockGetProjectDetail(projectId)
  }
  return request({
    url: `/api/projects/${projectId}`,
    method: 'get'
  })
}

// 创建项目
export function createProject(data) {
  if (USE_MOCK) {
    return mockService.mockCreateProject(data)
  }
  return request({
    url: '/api/projects',
    method: 'post',
    data
  })
}

// 更新项目
export function updateProject(projectId, data) {
  if (USE_MOCK) {
    return mockService.mockUpdateProject(projectId, data)
  }
  return request({
    url: `/api/projects/${projectId}`,
    method: 'put',
    data
  })
}

// 删除项目
export function deleteProject(projectId) {
  if (USE_MOCK) {
    return mockService.mockDeleteProject(projectId)
  }
  return request({
    url: `/api/projects/${projectId}`,
    method: 'delete'
  })
}

// 获取项目统计
export function getProjectStatistics() {
  if (USE_MOCK) {
    return mockService.mockGetProjectStatistics()
  }
  return request({
    url: '/api/projects/statistics/summary',
    method: 'get'
  })
}

// 导出项目列表
export function exportProjects(params) {
  if (USE_MOCK) {
    return mockService.mockExportProjectList(params)
  }
  return request({
    url: '/api/projects/export',
    method: 'get',
    params,
    responseType: 'blob'
  })
}

// 获取联络单位列表
export function getUnitList(keyword) {
  if (USE_MOCK) {
    return mockService.mockGetUnitList(keyword)
  }
  return request({
    url: '/api/units',
    method: 'get',
    params: { keyword }
  })
}

// 获取事件类型列表
export function getEventTypes() {
  if (USE_MOCK) {
    return mockService.mockGetEventTypes()
  }
  return request({
    url: '/api/events/types',
    method: 'get'
  })
}

// 获取项目类型列表
export function getProjectTypes() {
  if (USE_MOCK) {
    return mockService.mockGetProjectTypes()
  }
  return request({
    url: '/api/projects/types',
    method: 'get'
  })
}

// 下载项目导入模板
export function downloadProjectTemplate() {
  return request({
    url: '/api/project/template',
    method: 'get',
    responseType: 'blob'
  })
}

// 导入项目（Excel文件上传）
export function importProjects(formData, onUploadProgress) {
  return request({
    url: '/api/project/import',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress
  })
}

// 批量删除项目
export function batchDeleteProjects(projectIds) {
  if (USE_MOCK) {
    return mockService.mockBatchDeleteProjects(projectIds)
  }
  return request({
    url: '/api/projects/batch-delete',
    method: 'post',
    data: { projectIds }
  })
}

// 批量归档项目
export function batchArchiveProjects(projectIds) {
  if (USE_MOCK) {
    return mockService.mockBatchArchiveProjects(projectIds)
  }
  return request({
    url: '/api/projects/batch-archive',
    method: 'post',
    data: { projectIds }
  })
}

// 批量导出项目
export function batchExportProjects(projectIds) {
  if (USE_MOCK) {
    return mockService.mockBatchExportProjects(projectIds)
  }
  return request({
    url: '/api/projects/batch-export',
    method: 'post',
    data: { projectIds },
    responseType: 'blob'
  })
}