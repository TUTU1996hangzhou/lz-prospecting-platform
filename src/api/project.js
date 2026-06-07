/**
 * 项目 API 模块
 *
 * 【接口清单】20个端点，覆盖项目的完整生命周期：
 * - CRUD：getProjectList / getProjectDetail / createProject / updateProject / deleteProject
 * - 批量：batchDeleteProjects / batchArchiveProjects / batchExportProjects
 * - 统计：getProjectStatistics
 * - 导出：exportProjects / downloadProjectTemplate / importProjects
 * - 查询：getUnitList / getEventTypes / getProjectTypes
 * - 回收站：getDeletedProjects / restoreProject / permanentDeleteProject
 * - 阶段：startPhase / completePhase / updateMilestones / recordPayment
 *
 * 【Mock模式】通过 withMock() 包装器在真实API和Mock之间自动切换，无需手动判断。
 */

import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取项目列表
export const getProjectList = withMock(
  (params) => request({ url: '/api/projects', method: 'get', params }),
  mockService.mockGetProjectList
)

// 获取项目详情
export const getProjectDetail = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}`, method: 'get' }),
  mockService.mockGetProjectDetail
)

// 创建项目
export const createProject = withMock(
  (data) => request({ url: '/api/projects', method: 'post', data }),
  mockService.mockCreateProject
)

// 更新项目
export const updateProject = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}`, method: 'put', data }),
  mockService.mockUpdateProject
)

// 删除项目（软删除）
export const deleteProject = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}`, method: 'delete' }),
  mockService.mockDeleteProject
)

// 获取项目统计数据（Dashboard/Reports用）
export const getProjectStatistics = withMock(
  () => request({ url: '/api/statistics', method: 'get' }),
  mockService.mockGetProjectStatistics
)

// 导出项目列表为Excel
export const exportProjects = withMock(
  (params) => request({ url: '/api/projects/export', method: 'get', params, responseType: 'blob' }),
  mockService.mockExportProjectList
)

// 获取委托单位列表（搜索下拉用）
export const getUnitList = withMock(
  (keyword) => request({ url: '/api/units', method: 'get', params: { keyword } }),
  mockService.mockGetUnitList
)

// 获取事件类型列表
export const getEventTypes = withMock(
  () => request({ url: '/api/events/types', method: 'get' }),
  mockService.mockGetEventTypes
)

// 获取项目类型列表
export const getProjectTypes = withMock(
  () => request({ url: '/api/projects/types', method: 'get' }),
  mockService.mockGetProjectTypes
)

// 下载 Excel 导入模板（无Mock）
export function downloadProjectTemplate() {
  return request({ url: '/api/project/template', method: 'get', responseType: 'blob' })
}

// 导入 Excel 项目文件（无Mock，需FormData）
export function importProjects(formData, onUploadProgress) {
  return request({
    url: '/api/project/import', method: 'post', data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }, onUploadProgress
  })
}

// 批量删除
export const batchDeleteProjects = withMock(
  (projectIds) => request({ url: '/api/projects/batch-delete', method: 'post', data: { projectIds } }),
  mockService.mockBatchDeleteProjects
)

// 批量归档
export const batchArchiveProjects = withMock(
  (projectIds) => request({ url: '/api/projects/batch-archive', method: 'post', data: { projectIds } }),
  mockService.mockBatchArchiveProjects
)

// 批量导出
export const batchExportProjects = withMock(
  (projectIds) => request({ url: '/api/projects/batch-export', method: 'post', data: { projectIds }, responseType: 'blob' }),
  mockService.mockBatchExportProjects
)

// ===== 回收站 =====

// 获取已删除项目列表
export const getDeletedProjects = withMock(
  () => request({ url: '/api/projects/deleted', method: 'get' }),
  mockService.mockGetDeletedProjects
)

// 恢复已删除项目
export const restoreProject = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}/restore`, method: 'post' }),
  mockService.mockRestoreProject
)

// 永久删除
export const permanentDeleteProject = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}/permanent`, method: 'delete' }),
  mockService.mockPermanentDeleteProject
)

// ===== 阶段流转 =====

// 启动阶段
export const startPhase = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/start-phase`, method: 'post', data }),
  (projectId, data) => Promise.resolve({ code: 200, message: 'ok', data: { projectId, ...data } })
)

// 完成阶段
export const completePhase = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/complete-phase`, method: 'post', data }),
  (projectId, data) => Promise.resolve({ code: 200, message: 'ok', data: { projectId, ...data } })
)

// 更新里程碑
export const updateMilestones = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/milestones`, method: 'put', data }),
  (projectId, data) => Promise.resolve({ code: 200, message: 'ok', data: { projectId, ...data } })
)

// 记录收款
export const recordPayment = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/payment`, method: 'post', data }),
  (projectId, data) => Promise.resolve({ code: 200, message: 'ok', data: { projectId, ...data } })
)
