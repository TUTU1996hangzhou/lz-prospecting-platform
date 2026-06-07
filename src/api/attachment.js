/**
 * 附件 API 模块 — 上传/下载/删除/验证/归档打包
 * 支持图片压缩、MD5校验、批量下载、一键归档
 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取附件列表
export const getAttachmentList = withMock(
  (projectId, params) => request({ url: `/api/projects/${projectId}/attachments`, method: 'get', params }),
  mockService.mockGetAttachmentList
)

// 上传附件
export const uploadAttachment = withMock(
  (projectId, data, onUploadProgress) => request({
    url: `/api/projects/${projectId}/attachments`, method: 'post', data,
    headers: { 'Content-Type': 'multipart/form-data' }, onUploadProgress
  }),
  mockService.mockUploadAttachment
)

// 删除附件
export const deleteAttachment = withMock(
  (fileId) => request({ url: `/api/attachments/${fileId}`, method: 'delete' }),
  mockService.mockDeleteAttachment
)

// 下载附件
export const downloadAttachment = withMock(
  (fileId) => request({ url: `/api/attachments/${fileId}/download`, method: 'get', responseType: 'blob' }),
  mockService.mockDownloadAttachment
)

// 批量下载附件
export const batchDownloadAttachments = withMock(
  (projectId, data) => request({ url: `/api/projects/${projectId}/attachments/batch-download`, method: 'post', data, responseType: 'blob' }),
  mockService.mockBatchDownloadAttachments
)

// 导出附件清单
export const exportAttachmentList = withMock(
  (projectId, params) => request({ url: `/api/projects/${projectId}/attachments/export`, method: 'get', params, responseType: 'blob' }),
  mockService.mockExportAttachmentList
)

// 一键归档打包下载
export const archiveAttachments = withMock(
  (projectId, params) => request({ url: `/api/projects/${projectId}/attachments/archive`, method: 'get', params, responseType: 'blob' }),
  mockService.mockArchiveAttachments
)

// 验证附件完整性（服务端校验）
export const verifyAttachment = withMock(
  (fileId) => request({ url: `/api/attachments/${fileId}/verify`, method: 'get' }),
  () => Promise.resolve({ code: 200, data: { match: true } })
)

// 验证附件完整性（客户端传入MD5）
export const verifyAttachmentWithClient = withMock(
  (fileId, clientMD5, clientSize) => request({ url: `/api/attachments/${fileId}/verify`, method: 'post', data: { clientMD5, clientSize } }),
  () => Promise.resolve({ code: 200, data: { match: true } })
)
