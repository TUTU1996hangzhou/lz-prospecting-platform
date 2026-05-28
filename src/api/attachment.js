import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 获取附件列表
export function getAttachmentList(projectId, params) {
  if (USE_MOCK) {
    return mockService.mockGetAttachmentList(projectId, params)
  }
  return request({
    url: `/api/projects/${projectId}/attachments`,
    method: 'get',
    params
  })
}

// 上传附件
export function uploadAttachment(projectId, data, onUploadProgress) {
  if (USE_MOCK) {
    return mockService.mockUploadAttachment(projectId, data)
  }
  return request({
    url: `/api/projects/${projectId}/attachments`,
    method: 'post',
    data,
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    onUploadProgress
  })
}

// 删除附件
export function deleteAttachment(fileId) {
  if (USE_MOCK) {
    return mockService.mockDeleteAttachment(fileId)
  }
  return request({
    url: `/api/attachments/${fileId}`,
    method: 'delete'
  })
}

// 下载附件
export function downloadAttachment(fileId) {
  if (USE_MOCK) {
    return mockService.mockDownloadAttachment(fileId)
  }
  return request({
    url: `/api/attachments/${fileId}/download`,
    method: 'get',
    responseType: 'blob'
  })
}

// 批量下载附件
export function batchDownloadAttachments(projectId, data) {
  if (USE_MOCK) {
    return mockService.mockBatchDownloadAttachments(projectId, data)
  }
  return request({
    url: `/api/projects/${projectId}/attachments/batch-download`,
    method: 'post',
    data,
    responseType: 'blob'
  })
}

// 导出附件清单
export function exportAttachmentList(projectId, params) {
  if (USE_MOCK) {
    return mockService.mockExportAttachmentList(projectId, params)
  }
  return request({
    url: `/api/projects/${projectId}/attachments/export`,
    method: 'get',
    params,
    responseType: 'blob'
  })
}

// 一键归档打包下载
export function archiveAttachments(projectId, params) {
  if (USE_MOCK) {
    return mockService.mockArchiveAttachments(projectId, params)
  }
  return request({
    url: `/api/projects/${projectId}/attachments/archive`,
    method: 'get',
    params,
    responseType: 'blob'
  })
}

// 验证附件完整性 (获取服务器MD5信息)
export function verifyAttachment(fileId) {
  if (USE_MOCK) {
    return Promise.resolve({ code: 200, data: { match: true } })
  }
  return request({
    url: `/api/attachments/${fileId}/verify`,
    method: 'get'
  })
}

// 验证附件完整性 (客户端传入MD5进行比对)
export function verifyAttachmentWithClient(fileId, clientMD5, clientSize) {
  if (USE_MOCK) {
    return Promise.resolve({ code: 200, data: { match: true } })
  }
  return request({
    url: `/api/attachments/${fileId}/verify`,
    method: 'post',
    data: { clientMD5, clientSize }
  })
}
