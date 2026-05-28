import request from './request'
import { USE_MOCK } from './index'
import mockService from './mockService'

// 获取通讯录列表
export function getAddressBookList(params) {
  if (USE_MOCK) {
    return mockService.mockGetAddressBookList(params)
  }
  return request({
    url: '/api/address-book',
    method: 'get',
    params
  })
}

// 添加联系人
export function addContact(data) {
  if (USE_MOCK) {
    return mockService.mockAddContact(data)
  }
  return request({
    url: '/api/address-book',
    method: 'post',
    data
  })
}

// 更新联系人
export function updateContact(id, data) {
  if (USE_MOCK) {
    return mockService.mockUpdateContact(id, data)
  }
  return request({
    url: `/api/address-book/${id}`,
    method: 'put',
    data
  })
}

// 删除联系人
export function deleteContact(id) {
  if (USE_MOCK) {
    return mockService.mockDeleteContact(id)
  }
  return request({
    url: `/api/address-book/${id}`,
    method: 'delete'
  })
}

// 批量导入联系人（文本）
export function importContacts(data) {
  if (USE_MOCK) {
    return mockService.mockImportContacts(data)
  }
  return request({
    url: '/api/address-book/import',
    method: 'post',
    data
  })
}

// 批量导入联系人（Excel文件上传）
export function importContactsExcel(formData, onUploadProgress) {
  return request({
    url: '/api/address-book/import/excel',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress
  })
}