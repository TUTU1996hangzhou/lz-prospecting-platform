/**
 * 文件处理工具 — 格式化文件大小 / 类型校验 / MD5计算
 */
import { ALLOWED_FILE_TYPES, MAX_FILE_SIZE } from '../constants/project'

/** 格式化文件大小为人类可读格式（B/KB/MB/GB） */
// 格式化文件大小
export function formatFileSize(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 格式化日期时间
export function formatDateTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}/${month}/${day} ${hours}:${minutes}:${seconds}`
}

// 格式化日期
export function formatDate(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}/${month}/${day}`
}

// 验证文件类型
export function validateFileType(fileName) {
  const ext = '.' + fileName.split('.').pop().toLowerCase()
  return ALLOWED_FILE_TYPES.includes(ext)
}

// 验证文件大小
export function validateFileSize(fileSize) {
  return fileSize <= MAX_FILE_SIZE
}

// 获取文件扩展名
export function getFileExtension(fileName) {
  return '.' + fileName.split('.').pop().toLowerCase()
}

// 判断是否为图片文件
export function isImageFile(fileName) {
  const ext = getFileExtension(fileName)
  return ['.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.gif', '.webp'].includes(ext)
}

// 判断是否为PDF文件
export function isPdfFile(fileName) {
  const ext = getFileExtension(fileName)
  return ext === '.pdf'
}

// 计算文件的 SHA-256 哈希值
export async function computeSHA256(file) {
  const buffer = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// 计算文件的哈希值 (别名)
export async function computeFileHash(file) {
  return computeSHA256(file)
}

// 下载文件
export function downloadFile(blob, fileName) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

// 复制文本到剪贴板
export function copyToClipboard(text) {
  if (navigator.clipboard) {
    return navigator.clipboard.writeText(text)
  } else {
    const textarea = document.createElement('textarea')
    textarea.value = text
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    return Promise.resolve()
  }
}
