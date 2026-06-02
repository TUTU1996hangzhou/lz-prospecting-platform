// Mock API服务 - 模拟后端接口
import {
  mockProjectList,
  mockAttachmentList,
  mockUnitList,
  mockEventTypes,
  mockAddressBook,
  mockUsers
} from './mock'
import { PROJECT_TYPES } from '../constants/project'

// 模拟延迟
const delay = (ms = 300) => new Promise(resolve => setTimeout(resolve, ms))

// 模拟API响应
const mockResponse = (data, message = 'success', code = 200) => ({
  code,
  message,
  data
})

// 模拟文件存储 - 用于存储上传的文件内容
const mockFileStorage = new Map()

// 项目列表API
export const mockGetProjectList = async (params = {}) => {
  await delay()

  let result = [...mockProjectList]

  // 默认排除已归档项目（除非明确指定包含）
  if (params.includeArchived !== true) {
    result = result.filter(item => !item.isArchived)
  }

  // 筛选
  if (params.keyword) {
    result = result.filter(item =>
      item.name.toLowerCase().includes(params.keyword.toLowerCase())
    )
  }

  if (params.type) {
    result = result.filter(item => item.type === params.type)
  }

  if (params.status !== undefined && params.status !== 'all') {
    const isNormal = params.status === 'true'
    result = result.filter(item => item.status === isNormal)
  }

  if (params.personnel) {
    // 按领队名称筛选
    result = result.filter(item =>
      item.teamLeader?.includes(params.personnel)
    )
  }

  if (params.entrustingUnit) {
    // 按委托单位筛选
    result = result.filter(item =>
      item.entrustingUnit?.toLowerCase().includes(params.entrustingUnit.toLowerCase())
    )
  }

  // 分页
  const page = params.page || 1
  const pageSize = params.pageSize || 20
  const total = result.length
  const pages = Math.ceil(total / pageSize)
  const start = (page - 1) * pageSize
  const end = start + pageSize

  return mockResponse({
    records: result.slice(start, end),
    total,
    pages,
    page,
    pageSize
  })
}

// 获取项目详情API
export const mockGetProjectDetail = async (projectId) => {
  await delay()
  const project = mockProjectList.find(p => p.projectId === projectId)
  if (project) {
    return mockResponse(project)
  }
  return mockResponse(null, '项目不存在', 404)
}

// 创建项目API
export const mockCreateProject = async (data) => {
  await delay()
  const newProject = {
    projectId: `PRJ${Date.now()}`,
    ...data,
    status: true,
    progress: 0,
    formatCommissionTime: new Date().toISOString().split('T')[0]
  }
  return mockResponse(newProject, '创建成功')
}

// 更新项目API
export const mockUpdateProject = async (projectId, data) => {
  await delay()
  const index = mockProjectList.findIndex(p => p.projectId === projectId)
  if (index > -1) {
    mockProjectList[index] = { ...mockProjectList[index], ...data }
    return mockResponse(mockProjectList[index], '更新成功')
  }
  return mockResponse(null, '项目不存在', 404)
}

// 删除项目API
export const mockDeleteProject = async (projectId) => {
  await delay()
  return mockResponse(null, '删除成功')
}

// 批量删除项目API
export const mockBatchDeleteProjects = async (projectIds) => {
  await delay()
  if (!Array.isArray(projectIds) || projectIds.length === 0) {
    return mockResponse(null, '请选择要删除的项目', 400)
  }
  return mockResponse({ deletedCount: projectIds.length }, `成功删除 ${projectIds.length} 个项目`)
}

// 批量归档项目API
export const mockBatchArchiveProjects = async (projectIds) => {
  await delay()
  if (!Array.isArray(projectIds) || projectIds.length === 0) {
    return mockResponse(null, '请选择要归档的项目', 400)
  }
  return mockResponse({ archivedCount: projectIds.length }, `成功归档 ${projectIds.length} 个项目`)
}

// 批量导出项目API
export const mockBatchExportProjects = async (projectIds) => {
  await delay()
  if (!Array.isArray(projectIds) || projectIds.length === 0) {
    return mockResponse(null, '请选择要导出的项目', 400)
  }
  const projects = mockProjectList.filter(p => projectIds.includes(p.projectId))
  const csvContent = JSON.stringify(projects, null, 2)
  return mockResponse({ data: csvContent, count: projects.length }, `成功导出 ${projects.length} 个项目`)
}

// 获取项目统计API
export const mockGetProjectStatistics = async () => {
  await delay()
  return mockResponse({
    total: mockProjectList.length,
    normal: mockProjectList.filter(p => p.status).length,
    abnormal: mockProjectList.filter(p => !p.status).length,
    byType: PROJECT_TYPES.map(type => ({
      type: type.name,
      count: mockProjectList.filter(p => p.type === type.id).length
    }))
  })
}

// 获取联络单位列表API
export const mockGetUnitList = async (keyword = '') => {
  await delay(200)
  let result = [...mockUnitList]
  if (keyword) {
    result = result.filter(unit =>
      unit.toLowerCase().includes(keyword.toLowerCase())
    )
  }
  return mockResponse(result)
}

// 获取事件类型列表API
export const mockGetEventTypes = async () => {
  await delay(200)
  return mockResponse(mockEventTypes)
}

// 获取项目类型列表API
export const mockGetProjectTypes = async () => {
  await delay(200)
  return mockResponse(PROJECT_TYPES)
}

// 获取附件列表API
export const mockGetAttachmentList = async (projectId, params) => {
  await delay()
  const attachments = mockAttachmentList(projectId)
  return mockResponse(attachments)
}

// 上传附件API
export const mockUploadAttachment = async (projectId, formData) => {
  await delay(800)
  const file = formData.get('file')
  const fileId = `FILE_${Date.now()}`

  // 读取文件的ArrayBuffer并存储
  const arrayBuffer = await file.arrayBuffer()
  mockFileStorage.set(fileId, {
    content: arrayBuffer,
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream'
  })

  const newFile = {
    fileId: fileId,
    fileName: file.name,
    fileSize: file.size,
    uploadTime: new Date().toISOString(),
    uploadUser: '当前用户',
    downloadUrl: `/api/v1/files/download/${fileId}`
  }
  return mockResponse(newFile, '上传成功')
}

// 删除附件API
export const mockDeleteAttachment = async (fileId) => {
  await delay(300)
  return mockResponse(null, '删除成功')
}

// 下载附件API
export const mockDownloadAttachment = async (fileId) => {
  await delay(500)
  // 从模拟存储中获取文件内容
  const storedFile = mockFileStorage.get(fileId)
  if (storedFile) {
    const blob = new Blob([storedFile.content], { type: storedFile.type })
    return blob
  }
  // 如果文件不存在，返回空blob
  return new Blob([], { type: 'application/octet-stream' })
}

// 导出附件清单API
export const mockExportAttachmentList = async (projectId, params) => {
  await delay(800)
  const blob = new Blob(['Mock Excel Content'], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  return blob
}

// 一键归档API
export const mockArchiveAttachments = async (projectId, params) => {
  await delay(1000)
  const blob = new Blob(['Mock ZIP Content'], { type: 'application/zip' })
  return blob
}

// 事件列表Mock数据 - 对应项目流程
const mockEventData = {
  'PRJ001': [
    { eventId: 'EVT001', event: '合同签订', progress: null, remark: '合同已签订，共6份', createTime: '2026-05-15 10:30:00', createUser: '李明' },
    { eventId: 'EVT002', event: '现场踏勘', progress: null, remark: '地势平坦，无明显障碍物，符合进场条件', createTime: '2026-05-10 14:20:00', createUser: '李明' },
    { eventId: 'EVT003', event: '进场勘探', progress: 80, remark: '已完成勘探区域80%', createTime: '2026-05-20 09:00:00', createUser: '李明' },
    { eventId: 'EVT004', event: '项目结款', paymentAmount: 500000, remark: '首期款项50万元已到账', createTime: '2026-05-01 16:00:00', createUser: '系统' }
  ],
  'PRJ002': [
    { eventId: 'EVT005', event: '报告提交', progress: null, remark: '勘探报告已提交，等待审核', createTime: '2026-05-18 11:00:00', createUser: '张伟' },
    { eventId: 'EVT006', event: '报告二审', progress: null, remark: '二审通过', createTime: '2026-05-10 15:30:00', createUser: '张伟' }
  ],
  'PRJ003': [
    { eventId: 'EVT007', event: '异常提醒', progress: null, remark: '因天气原因导致勘探进度延误', createTime: '2026-05-22 08:00:00', createUser: '系统' }
  ]
}

// 获取事件列表
export const mockGetEventList = async (projectId) => {
  await delay()
  const events = mockEventData[projectId] || []
  return mockResponse(events)
}

// 添加事件
export const mockAddEvent = async (projectId, data) => {
  await delay()
  const newEvent = {
    eventId: `EVT${Date.now()}`,
    ...data,
    createTime: new Date().toISOString().replace('T', ' ').substring(0, 19),
    createUser: '当前用户'
  }
  if (!mockEventData[projectId]) {
    mockEventData[projectId] = []
  }
  mockEventData[projectId].unshift(newEvent)
  return mockResponse(newEvent, '添加成功')
}

// 删除事件
export const mockDeleteEvent = async (eventId) => {
  await delay()
  return mockResponse(null, '删除成功')
}

// 通讯录列表
export const mockGetAddressBookList = async (params = {}) => {
  await delay()
  let result = [...mockAddressBook]

  // 按姓名或单位搜索
  if (params.keyword) {
    const keyword = params.keyword.toLowerCase()
    result = result.filter(item =>
      item.name.toLowerCase().includes(keyword) ||
      item.unit.toLowerCase().includes(keyword) ||
      item.phone?.includes(keyword)
    )
  }

  return mockResponse(result)
}

// 添加联系人
export const mockAddContact = async (data) => {
  await delay()
  const newContact = {
    id: `CNT${Date.now()}`,
    ...data
  }
  mockAddressBook.unshift(newContact)
  return mockResponse(newContact, '添加成功')
}

// 更新联系人
export const mockUpdateContact = async (id, data) => {
  await delay()
  const index = mockAddressBook.findIndex(c => c.id === id)
  if (index > -1) {
    mockAddressBook[index] = { ...mockAddressBook[index], ...data }
  }
  return mockResponse(mockAddressBook[index], '更新成功')
}

// 删除联系人
export const mockDeleteContact = async (id) => {
  await delay()
  const index = mockAddressBook.findIndex(c => c.id === id)
  if (index > -1) {
    mockAddressBook.splice(index, 1)
  }
  return mockResponse(null, '删除成功')
}

// 批量导入联系人
export const mockImportContacts = async (contacts) => {
  await delay(800)
  const imported = contacts.map(c => ({
    id: `CNT${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    ...c
  }))
  mockAddressBook.unshift(...imported)
  return mockResponse({ count: imported.length }, '导入成功')
}

// ============ 认证相关 ============

// 模拟登录
export const mockLogin = async (username, password) => {
  await delay(500)
  const user = mockUsers.find(u => u.username === username && u.password === password)
  if (user) {
    const token = `MOCK_TOKEN_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const { password: _, ...userInfo } = user
    return mockResponse({
      token,
      user: userInfo,
      expiresIn: 7 * 24 * 60 * 60 * 1000 // 7天
    }, '登录成功')
  }
  return mockResponse(null, '用户名或密码错误', 401)
}

// 模拟获取当前用户
export const mockGetCurrentUser = async () => {
  await delay(200)
  const token = localStorage.getItem('accessToken')
  const userStr = localStorage.getItem('userInfo')
  if (token && userStr) {
    try {
      const user = JSON.parse(userStr)
      return mockResponse(user)
    } catch {
      return mockResponse(null, '用户信息无效', 401)
    }
  }
  return mockResponse(null, '未登录', 401)
}

// 模拟退出登录
export const mockLogout = async () => {
  await delay(200)
  return mockResponse(null, '退出成功')
}

// ============ 用户管理相关 ============

// 获取用户列表
export const mockGetUserList = async (params = {}) => {
  await delay()
  let result = [...mockUsers]

  // 关键词筛选
  if (params.keyword) {
    const keyword = params.keyword.toLowerCase()
    result = result.filter(u =>
      u.username.toLowerCase().includes(keyword) ||
      u.name.toLowerCase().includes(keyword) ||
      u.phone?.includes(keyword)
    )
  }

  // 角色筛选
  if (params.role && params.role !== 'ALL') {
    result = result.filter(u => u.role === params.role)
  }

  // 状态筛选
  if (params.status && params.status !== 'ALL') {
    const isActive = params.status === 'true'
    result = result.filter(u => u.status === isActive)
  }

  // 分页
  const page = params.page || 1
  const pageSize = params.pageSize || 20
  const total = result.length
  const pages = Math.ceil(total / pageSize)
  const start = (page - 1) * pageSize
  const end = start + pageSize

  return mockResponse({
    records: result.slice(start, end),
    total,
    pages,
    page,
    pageSize
  })
}

// 获取用户详情
export const mockGetUserDetail = async (id) => {
  await delay()
  const user = mockUsers.find(u => u.id === id)
  if (user) {
    const { password: _, ...userInfo } = user
    return mockResponse(userInfo)
  }
  return mockResponse(null, '用户不存在', 404)
}

// 创建用户
export const mockCreateUser = async (data) => {
  await delay()
  const newUser = {
    id: `USR${Date.now()}`,
    ...data,
    status: true,
    createTime: new Date().toISOString().replace('T', ' ').substring(0, 19)
  }
  mockUsers.unshift(newUser)
  const { password: _, ...userInfo } = newUser
  return mockResponse(userInfo, '创建成功')
}

// 更新用户
export const mockUpdateUser = async (id, data) => {
  await delay()
  const index = mockUsers.findIndex(u => u.id === id)
  if (index > -1) {
    mockUsers[index] = { ...mockUsers[index], ...data }
    const { password: _, ...userInfo } = mockUsers[index]
    return mockResponse(userInfo, '更新成功')
  }
  return mockResponse(null, '用户不存在', 404)
}

// 删除用户
export const mockDeleteUser = async (id) => {
  await delay()
  const index = mockUsers.findIndex(u => u.id === id)
  if (index > -1) {
    mockUsers.splice(index, 1)
  }
  return mockResponse(null, '删除成功')
}

// 重置密码
export const mockResetPassword = async (id) => {
  await delay()
  const user = mockUsers.find(u => u.id === id)
  if (user) {
    user.password = '123456'
    return mockResponse({ password: '123456' }, '密码已重置为123456')
  }
  return mockResponse(null, '用户不存在', 404)
}

// ============ 项目归档相关 ============

// 归档项目（检查附件）
export const mockArchiveProject = async (projectId) => {
  await delay(800)
  const project = mockProjectList.find(p => p.projectId === projectId)
  if (!project) {
    return mockResponse(null, '项目不存在', 404)
  }

  if (project.isArchived) {
    return mockResponse(null, '该项目已归档', 400)
  }

  // 检查施工进度是否为100%
  if (project.constructionProgress?.surveyProgress < 100) {
    return mockResponse(null, `施工进度未完成，当前${project.constructionProgress?.surveyProgress || 0}%，无法归档`, 400)
  }

  // 检查附件是否齐全（这里简化处理，实际应该检查每种材料类型是否有附件）
  const attachments = mockAttachmentList(projectId)
  const incompleteMaterials = attachments.filter(a => !a.files || a.files.length === 0)

  if (incompleteMaterials.length > 0) {
    return mockResponse({
      canArchive: false,
      missingMaterials: incompleteMaterials.map(m => m.materialTypeName),
      message: `附件不齐全，缺少 ${incompleteMaterials.length} 项材料`
    }, '附件不齐全，无法归档', 400)
  }

  // 执行归档
  project.isArchived = true
  project.archivedTime = new Date().toISOString().replace('T', ' ').substring(0, 19)
  project.archiveAttachmentCheck = true

  return mockResponse({
    canArchive: true,
    archivedTime: project.archivedTime,
    message: '归档成功'
  }, '归档成功')
}

// 获取归档项目列表
export const mockGetArchivedProjectList = async (params = {}) => {
  await delay()
  let result = mockProjectList.filter(p => p.isArchived)

  // 关键词筛选
  if (params.keyword) {
    const keyword = params.keyword.toLowerCase()
    result = result.filter(p => p.name.toLowerCase().includes(keyword))
  }

  // 分页
  const page = params.page || 1
  const pageSize = params.pageSize || 20
  const total = result.length
  const pages = Math.ceil(total / pageSize)
  const start = (page - 1) * pageSize
  const end = start + pageSize

  return mockResponse({
    records: result.slice(start, end),
    total,
    pages,
    page,
    pageSize
  })
}

// 取消归档
export const mockUnarchiveProject = async (projectId) => {
  await delay(500)
  const project = mockProjectList.find(p => p.projectId === projectId)
  if (!project) {
    return mockResponse(null, '项目不存在', 404)
  }

  if (!project.isArchived) {
    return mockResponse(null, '该项目未归档', 400)
  }

  project.isArchived = false
  project.archivedTime = null

  return mockResponse(null, '取消归档成功')
}

export default {
  mockGetProjectList,
  mockGetProjectDetail,
  mockCreateProject,
  mockUpdateProject,
  mockDeleteProject,
  mockBatchDeleteProjects,
  mockBatchArchiveProjects,
  mockBatchExportProjects,
  mockGetProjectStatistics,
  mockGetUnitList,
  mockGetEventTypes,
  mockGetProjectTypes,
  mockGetAttachmentList,
  mockUploadAttachment,
  mockDeleteAttachment,
  mockDownloadAttachment,
  mockExportAttachmentList,
  mockArchiveAttachments,
  mockGetEventList,
  mockAddEvent,
  mockDeleteEvent,
  mockGetAddressBookList,
  mockAddContact,
  mockUpdateContact,
  mockDeleteContact,
  mockImportContacts,
  mockLogin,
  mockGetCurrentUser,
  mockLogout,
  mockGetUserList,
  mockGetUserDetail,
  mockCreateUser,
  mockUpdateUser,
  mockDeleteUser,
  mockResetPassword,
  mockArchiveProject,
  mockGetArchivedProjectList,
  mockUnarchiveProject
}
