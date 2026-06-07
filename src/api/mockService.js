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
  const index = mockProjectList.findIndex(p => p.projectId === projectId)
  if (index > -1) {
    const project = mockProjectList.splice(index, 1)[0]
    project.is_deleted = 1
    project.deleted_at = new Date().toISOString()
    mockDeletedProjects.push(project)
  }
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
  const phaseNames = { 1: '合同签订', 2: '现场踏勘', 3: '进场勘探', 4: '报告审核', 5: '结款归档' }
  const phaseColors = { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#10B981' }
  const phaseCounts = {}
  mockProjectList.forEach(p => {
    const phase = p.processPhase || 1
    phaseCounts[phase] = (phaseCounts[phase] || 0) + 1
  })
  const phaseStats = Object.entries(phaseNames).map(([id, name]) => ({
    name,
    count: phaseCounts[parseInt(id)] || 0,
    color: phaseColors[parseInt(id)]
  }))
  return mockResponse({
    total: mockProjectList.length,
    normal: mockProjectList.filter(p => p.status).length,
    abnormal: mockProjectList.filter(p => !p.status).length,
    phaseStats,
    byType: PROJECT_TYPES.map(type => ({
      type: type.name,
      count: mockProjectList.filter(p => p.type === type.id).length
    }))
  })
}

// 获取联络单位列表API
export const mockExportProjectList = async (params = {}) => {
  await delay(500)
  const blob = new Blob(['Mock Excel Content'], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  return blob
}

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
    return mockResponse(mockAddressBook[index], '更新成功')
  }
  return mockResponse(null, '联系人不存在', 404)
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

// ============ 回收站相关 ============

// 模拟已删除项目数据
const mockDeletedProjects = []

// 获取已删除项目列表
export const mockGetDeletedProjects = async () => {
  await delay()
  return mockResponse([...mockDeletedProjects])
}

// 恢复已删除项目
export const mockRestoreProject = async (projectId) => {
  await delay()
  const index = mockDeletedProjects.findIndex(p => p.id === projectId || p.projectId === projectId)
  if (index > -1) {
    const project = mockDeletedProjects.splice(index, 1)[0]
    project.is_deleted = 0
    project.deleted_at = null
    mockProjectList.unshift(project)
    return mockResponse(null, '项目已恢复')
  }
  return mockResponse(null, '项目不存在', 404)
}

// 永久删除项目
export const mockPermanentDeleteProject = async (projectId) => {
  await delay()
  const index = mockDeletedProjects.findIndex(p => p.id === projectId || p.projectId === projectId)
  if (index > -1) {
    mockDeletedProjects.splice(index, 1)
    return mockResponse(null, '项目已永久删除')
  }
  return mockResponse(null, '项目不存在', 404)
}

// ============ 字典管理相关 ============

const mockDictionaries = {
  '项目类型': [
    { id: 'D001', label: '考古勘探项目', value: '考古勘探项目', sortOrder: 0 },
    { id: 'D002', label: '考古发掘项目', value: '考古发掘项目', sortOrder: 1 },
    { id: 'D003', label: '文物评估项目', value: '文物评估项目', sortOrder: 2 },
    { id: 'D003B', label: '文物保护项目', value: '文物保护项目', sortOrder: 3 },
    { id: 'D003C', label: '田野调查项目', value: '田野调查项目', sortOrder: 4 },
    { id: 'D004', label: '其他项目', value: '其他项目', sortOrder: 5 }
  ],
  '项目阶段': [
    { id: 'D039', label: '合同待签订', value: '1', sortOrder: 0 },
    { id: 'D040', label: '踏勘待进行', value: '2', sortOrder: 1 },
    { id: 'D041', label: '踏勘已完成', value: '3', sortOrder: 2 },
    { id: 'D042', label: '进场待审批', value: '4', sortOrder: 3 },
    { id: 'D043', label: '勘探进行中', value: '5', sortOrder: 4 },
    { id: 'D044', label: '勘探已完成', value: '6', sortOrder: 5 },
    { id: 'D045', label: '报告待审核', value: '7', sortOrder: 6 },
    { id: 'D046', label: '报告已审批', value: '8', sortOrder: 7 },
    { id: 'D047', label: '结款待完成', value: '9', sortOrder: 8 },
    { id: 'D048', label: '已归档', value: '10', sortOrder: 9 }
  ],
  '项目状态': [
    { id: 'D048A', label: '进行中', value: 'normal', sortOrder: 0 },
    { id: 'D048B', label: '已完成', value: 'completed', sortOrder: 1 },
    { id: 'D048C', label: '已归档', value: 'archived', sortOrder: 2 }
  ],
  '勘探状态': [
    { id: 'D005', label: '准备进场', value: '准备进场', sortOrder: 0 },
    { id: 'D006', label: '进行中', value: '进行中', sortOrder: 1 },
    { id: 'D007', label: '暂停', value: '暂停', sortOrder: 2 },
    { id: 'D008', label: '已完成', value: '已完成', sortOrder: 3 }
  ],
  '勘探方式': [
    { id: 'D049', label: '物探', value: '物探', sortOrder: 0 },
    { id: 'D050', label: '钻探', value: '钻探', sortOrder: 1 },
    { id: 'D051', label: '坑探', value: '坑探', sortOrder: 2 },
    { id: 'D052', label: '槽探', value: '槽探', sortOrder: 3 },
    { id: 'D053', label: '综合勘探', value: '综合勘探', sortOrder: 4 },
    { id: 'D054', label: '遥感勘探', value: '遥感勘探', sortOrder: 5 }
  ],
  '区域类型': [
    { id: 'D009', label: '遗产区', value: '遗产区', sortOrder: 0 },
    { id: 'D010', label: '缓冲区', value: '缓冲区', sortOrder: 1 },
    { id: 'D011', label: '建设控制地带', value: '建设控制地带', sortOrder: 2 },
    { id: 'D011B', label: '一般保护区', value: '一般保护区', sortOrder: 3 },
    { id: 'D012', label: '其他区域', value: '其他区域', sortOrder: 4 }
  ],
  '联系人类型': [
    { id: 'D013', label: '委托单位', value: '委托单位', sortOrder: 0 },
    { id: 'D014', label: '地方文保部门', value: '地方文保部门', sortOrder: 1 },
    { id: 'D015', label: '第三方单位', value: '第三方单位', sortOrder: 2 },
    { id: 'D016', label: '建设单位', value: '建设单位', sortOrder: 3 },
    { id: 'D016B', label: '监理单位', value: '监理单位', sortOrder: 4 }
  ],
  '紧急程度': [
    { id: 'D017', label: '普通', value: '普通', sortOrder: 0 },
    { id: 'D018', label: '紧急', value: '紧急', sortOrder: 1 },
    { id: 'D019', label: '特急', value: '特急', sortOrder: 2 }
  ],
  '行政区域': [
    { id: 'D020', label: '浙江省/杭州市', value: '浙江省/杭州市', sortOrder: 0 },
    { id: 'D021', label: '浙江省/宁波市', value: '浙江省/宁波市', sortOrder: 1 },
    { id: 'D022', label: '浙江省/温州市', value: '浙江省/温州市', sortOrder: 2 },
    { id: 'D023', label: '浙江省/嘉兴市', value: '浙江省/嘉兴市', sortOrder: 3 },
    { id: 'D024', label: '浙江省/湖州市', value: '浙江省/湖州市', sortOrder: 4 },
    { id: 'D025', label: '浙江省/绍兴市', value: '浙江省/绍兴市', sortOrder: 5 },
    { id: 'D026', label: '浙江省/金华市', value: '浙江省/金华市', sortOrder: 6 },
    { id: 'D027', label: '浙江省/衢州市', value: '浙江省/衢州市', sortOrder: 7 },
    { id: 'D028', label: '浙江省/台州市', value: '浙江省/台州市', sortOrder: 8 },
    { id: 'D029', label: '浙江省/丽水市', value: '浙江省/丽水市', sortOrder: 9 },
    { id: 'D030', label: '金华市/婺城区', value: '金华市/婺城区', sortOrder: 10 },
    { id: 'D031', label: '金华市/金东区', value: '金华市/金东区', sortOrder: 11 },
    { id: 'D032', label: '金华市/兰溪市', value: '金华市/兰溪市', sortOrder: 12 },
    { id: 'D033', label: '金华市/义乌市', value: '金华市/义乌市', sortOrder: 13 },
    { id: 'D034', label: '金华市/东阳市', value: '金华市/东阳市', sortOrder: 14 },
    { id: 'D035', label: '金华市/永康市', value: '金华市/永康市', sortOrder: 15 },
    { id: 'D036', label: '金华市/浦江县', value: '金华市/浦江县', sortOrder: 16 },
    { id: 'D037', label: '金华市/武义县', value: '金华市/武义县', sortOrder: 17 },
    { id: 'D038', label: '金华市/磐安县', value: '金华市/磐安县', sortOrder: 18 }
  ],
  '用地性质': [
    { id: 'D060', label: '住宅用地', value: '住宅用地', sortOrder: 0 },
    { id: 'D061', label: '商业用地', value: '商业用地', sortOrder: 1 },
    { id: 'D062', label: '工业用地', value: '工业用地', sortOrder: 2 },
    { id: 'D063', label: '公共服务用地', value: '公共服务用地', sortOrder: 3 },
    { id: 'D064', label: '交通用地', value: '交通用地', sortOrder: 4 },
    { id: 'D065', label: '农业用地', value: '农业用地', sortOrder: 5 },
    { id: 'D066', label: '未利用地', value: '未利用地', sortOrder: 6 }
  ],
  '经费来源': [
    { id: 'D070', label: '政府拨款', value: '政府拨款', sortOrder: 0 },
    { id: 'D071', label: '企业出资', value: '企业出资', sortOrder: 1 },
    { id: 'D072', label: '自筹资金', value: '自筹资金', sortOrder: 2 },
    { id: 'D073', label: '专项基金', value: '专项基金', sortOrder: 3 },
    { id: 'D074', label: '联合出资', value: '联合出资', sortOrder: 4 }
  ],
  '证件类型': [
    { id: 'D080', label: '身份证', value: '身份证', sortOrder: 0 },
    { id: 'D081', label: '营业执照', value: '营业执照', sortOrder: 1 },
    { id: 'D082', label: '资质证书', value: '资质证书', sortOrder: 2 },
    { id: 'D083', label: '考古许可证', value: '考古许可证', sortOrder: 3 },
    { id: 'D084', label: '勘探资质证', value: '勘探资质证', sortOrder: 4 }
  ],
  '年代分类': [
    { id: 'D090', label: '史前时期', value: '史前时期', sortOrder: 0 },
    { id: 'D091', label: '夏商周', value: '夏商周', sortOrder: 1 },
    { id: 'D092', label: '秦汉', value: '秦汉', sortOrder: 2 },
    { id: 'D093', label: '魏晋南北朝', value: '魏晋南北朝', sortOrder: 3 },
    { id: 'D094', label: '隋唐五代', value: '隋唐五代', sortOrder: 4 },
    { id: 'D095', label: '宋元', value: '宋元', sortOrder: 5 },
    { id: 'D096', label: '明清', value: '明清', sortOrder: 6 },
    { id: 'D097', label: '近现代', value: '近现代', sortOrder: 7 }
  ],
  '文物保护级别': [
    { id: 'D100', label: '全国重点文物保护单位', value: '全国重点文物保护单位', sortOrder: 0 },
    { id: 'D101', label: '省级文物保护单位', value: '省级文物保护单位', sortOrder: 1 },
    { id: 'D102', label: '市级文物保护单位', value: '市级文物保护单位', sortOrder: 2 },
    { id: 'D103', label: '县级文物保护单位', value: '县级文物保护单位', sortOrder: 3 },
    { id: 'D104', label: '未定级', value: '未定级', sortOrder: 4 }
  ],
  '地形地貌': [
    { id: 'D110', label: '平原', value: '平原', sortOrder: 0 },
    { id: 'D111', label: '丘陵', value: '丘陵', sortOrder: 1 },
    { id: 'D112', label: '山地', value: '山地', sortOrder: 2 },
    { id: 'D113', label: '河谷', value: '河谷', sortOrder: 3 },
    { id: 'D114', label: '台地', value: '台地', sortOrder: 4 },
    { id: 'D115', label: '盆地', value: '盆地', sortOrder: 5 }
  ],
  '勘探设备': [
    { id: 'D120', label: '探地雷达', value: '探地雷达', sortOrder: 0 },
    { id: 'D121', label: '磁力仪', value: '磁力仪', sortOrder: 1 },
    { id: 'D122', label: '电阻率仪', value: '电阻率仪', sortOrder: 2 },
    { id: 'D123', label: '钻机', value: '钻机', sortOrder: 3 },
    { id: 'D124', label: '全站仪', value: '全站仪', sortOrder: 4 },
    { id: 'D125', label: 'RTK定位仪', value: 'RTK定位仪', sortOrder: 5 },
    { id: 'D126', label: '无人机', value: '无人机', sortOrder: 6 },
    { id: 'D127', label: '三维扫描仪', value: '三维扫描仪', sortOrder: 7 }
  ]
}

export const mockGetDictionaries = async () => {
  await delay()
  return mockResponse({ ...mockDictionaries })
}

export const mockGetDictionaryByType = async (dictType) => {
  await delay()
  return mockResponse(mockDictionaries[dictType] || [])
}

export const mockAddDictionaryItem = async (data) => {
  await delay()
  const { dictType, label, value } = data
  if (!mockDictionaries[dictType]) mockDictionaries[dictType] = []
  const newItem = { id: `D${Date.now()}`, label, value, sortOrder: mockDictionaries[dictType].length }
  mockDictionaries[dictType].push(newItem)
  return mockResponse(newItem, '添加成功')
}

export const mockUpdateDictionaryItem = async (id, data) => {
  await delay()
  for (const items of Object.values(mockDictionaries)) {
    const item = items.find(i => i.id === id)
    if (item) {
      item.label = data.label
      item.value = data.value
      return mockResponse(item, '更新成功')
    }
  }
  return mockResponse(null, '字典项不存在', 404)
}

export const mockDeleteDictionaryItem = async (id) => {
  await delay()
  for (const [type, items] of Object.entries(mockDictionaries)) {
    const index = items.findIndex(i => i.id === id)
    if (index > -1) {
      items.splice(index, 1)
      return mockResponse(null, '删除成功')
    }
  }
  return mockResponse(null, '字典项不存在', 404)
}

export const mockUpdateDictionarySort = async (dictType, items) => {
  await delay()
  if (mockDictionaries[dictType]) {
    mockDictionaries[dictType] = items.map((item, i) => ({ ...item, sortOrder: i }))
  }
  return mockResponse(null, '排序更新成功')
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
  mockExportProjectList,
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
  mockUnarchiveProject,
  mockGetDeletedProjects,
  mockRestoreProject,
  mockPermanentDeleteProject,
  mockGetDictionaries,
  mockGetDictionaryByType,
  mockAddDictionaryItem,
  mockUpdateDictionaryItem,
  mockDeleteDictionaryItem,
  mockUpdateDictionarySort
}
