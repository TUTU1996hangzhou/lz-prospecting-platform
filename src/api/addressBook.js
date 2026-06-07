/** 通讯录 API 模块 — 联系人CRUD + Excel批量导入 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取通讯录列表
export const getAddressBookList = withMock(
  (params) => request({ url: '/api/address-book', method: 'get', params }),
  mockService.mockGetAddressBookList
)

// 添加联系人
export const addContact = withMock(
  (data) => request({ url: '/api/address-book', method: 'post', data }),
  mockService.mockAddContact
)

// 更新联系人
export const updateContact = withMock(
  (id, data) => request({ url: `/api/address-book/${id}`, method: 'put', data }),
  mockService.mockUpdateContact
)

// 删除联系人
export const deleteContact = withMock(
  (id) => request({ url: `/api/address-book/${id}`, method: 'delete' }),
  mockService.mockDeleteContact
)

// 批量导入联系人（文本）
export const importContacts = withMock(
  (data) => request({ url: '/api/address-book/import', method: 'post', data }),
  mockService.mockImportContacts
)

// 批量导入联系人（Excel文件上传，无Mock）
export function importContactsExcel(formData, onUploadProgress) {
  return request({
    url: '/api/address-book/import/excel',
    method: 'post',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress
  })
}
