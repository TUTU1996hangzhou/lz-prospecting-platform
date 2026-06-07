/** 操作日志 API 模块 — 审计追踪 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取操作日志列表
export const getOperationLogs = withMock(
  (params) => request({ url: '/api/operation-logs', method: 'get', params }),
  mockService.mockGetOperationLogs
)
