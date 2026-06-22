/**
 * 数据交换 API 模块
 *
 * 导出 Excel / ZIP、导入预览 / 执行、电子归档
 */
import request from './request'

// ===== 导出 =====

/** 导出为 Excel */
export function exportExcel(data) {
  return request({
    url: '/api/export/excel',
    method: 'post',
    data,
    responseType: 'blob'
  })
}

/** 导出为 ZIP */
export function exportZip(data) {
  return request({
    url: '/api/export/zip',
    method: 'post',
    data,
    responseType: 'blob'
  })
}

// ===== 导入 =====

/** 导入预览：上传 Excel 返回冲突检测结果 */
export function importPreview(file) {
  const formData = new FormData()
  formData.append('file', file)
  return request({
    url: '/api/import/preview',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

/** 导入执行：上传 Excel + 决策，执行合并 */
export function importExecute(file, decisions) {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('decisions', JSON.stringify(decisions))
  return request({
    url: '/api/import/execute',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// ===== 电子归档 =====

/** 电子归档到指定文件夹 */
export function archiveToFolder(projectId, targetPath, materialTypes) {
  return request({
    url: `/api/projects/${projectId}/archive-to-folder`,
    method: 'post',
    data: { targetPath, materialTypes }
  })
}
