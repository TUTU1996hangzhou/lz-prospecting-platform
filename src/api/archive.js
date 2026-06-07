/** 归档 API 模块 — 项目归档/取消归档/归档列表 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 归档项目（检查附件）
export const archiveProject = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}/archive`, method: 'post' }),
  mockService.mockArchiveProject
)

// 获取归档项目列表
export const getArchivedProjectList = withMock(
  (params) => request({ url: '/api/projects/archived', method: 'get', params }),
  mockService.mockGetArchivedProjectList
)

// 取消归档
export const unarchiveProject = withMock(
  (projectId) => request({ url: `/api/projects/${projectId}/unarchive`, method: 'post' }),
  mockService.mockUnarchiveProject
)
