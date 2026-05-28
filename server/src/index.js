import express from 'express'
import cors from 'cors'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import initSqlJs from 'sql.js'
import { v4 as uuidv4 } from 'uuid'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const app = express()
const PORT = 3002

// 中间件
app.use(cors())
app.use(express.json())

// 确保上传目录存在
const uploadDir = join(__dirname, 'uploads')
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

// 提供上传文件的静态访问
app.use('/uploads', express.static(uploadDir))

// 配置文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${uuidv4().substr(0, 9)}${path.extname(file.originalname)}`
    cb(null, uniqueName)
  }
})
const upload = multer({ storage })

// ============ 数据库初始化 ============
let db

async function initDatabase() {
  const SQL = await initSqlJs()
  const dbPath = join(__dirname, 'data.db')

  // 尝试加载已有数据库
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath)
    db = new SQL.Database(fileBuffer)
  } else {
    db = new SQL.Database()
  }

  // 创建表
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      projectId TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'PROSPECTING',
      typeName TEXT DEFAULT '考古勘探项目',
      commissionTime TEXT,
      startTime TEXT,
      endTime TEXT,
      province TEXT,
      city TEXT,
      district TEXT,
      region TEXT,
      formatRegion TEXT,
      area REAL,
      address TEXT,
      status INTEGER DEFAULT 1,
      urgency INTEGER DEFAULT 1,
      remark TEXT,
      progress INTEGER DEFAULT 0,
      processStatus TEXT,
      processPhase INTEGER,
      contractInfo TEXT,
      surveyInfo TEXT,
      acceptanceInfo TEXT,
      reportInfo TEXT,
      businessProgress TEXT,
      constructionProgress TEXT,
      landMassEventVO TEXT,
      entrustingUnit TEXT,
      localHeritageOffice TEXT,
      constructionUnit TEXT,
      teamLeader TEXT,
      isArchived INTEGER DEFAULT 0,
      archivedTime TEXT,
      archiveAttachmentCheck INTEGER DEFAULT 0,
      createTime TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS project_events (
      eventId TEXT PRIMARY KEY,
      projectId TEXT,
      event TEXT,
      progress INTEGER,
      paymentAmount REAL,
      remark TEXT,
      createUser TEXT,
      createTime TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(projectId)
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      projectId TEXT,
      fileName TEXT,
      fileSize INTEGER,
      filePath TEXT,
      materialTypeId TEXT,
      materialTypeName TEXT,
      uploadTime TEXT DEFAULT CURRENT_TIMESTAMP,
      uploadUser TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(projectId)
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT,
      phone TEXT,
      email TEXT,
      role TEXT DEFAULT 'USER',
      roleName TEXT DEFAULT '普通用户',
      status INTEGER DEFAULT 1,
      createTime TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS address_book (
      id TEXT PRIMARY KEY,
      name TEXT,
      unit TEXT,
      phone TEXT,
      email TEXT,
      remark TEXT,
      createTime TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS daily_logs (
      id TEXT PRIMARY KEY,
      projectId TEXT,
      date TEXT,
      area REAL,
      remark TEXT,
      operator TEXT,
      images TEXT,
      createTime TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(projectId)
    )
  `)

  // 初始化默认用户
  const initUsers = [
    { id: 'USR001', username: 'admin', password: 'admin123', name: '系统管理员', role: 'ADMIN', roleName: '系统管理员' },
    { id: 'USR002', username: 'user', password: 'user123', name: '张三', role: 'USER', roleName: '普通用户' },
    { id: 'USR003', username: 'liming', password: 'user123', name: '李明', role: 'USER', roleName: '普通用户' }
  ]

  initUsers.forEach(u => {
    db.run('INSERT OR IGNORE INTO users (id, username, password, name, role, roleName) VALUES (?, ?, ?, ?, ?, ?)',
      [u.id, u.username, u.password, u.name, u.role, u.roleName])
  })

  // 保存数据库
  saveDatabase()
  return db
}

function saveDatabase() {
  const data = db.export()
  const buffer = Buffer.from(data)
  fs.writeFileSync(join(__dirname, 'data.db'), buffer)
}

// ============ 辅助函数 ============
const formatResponse = (data, message = 'success', code = 200) => ({ code, message, data })

// ============ 认证API ============
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body
  const result = db.exec('SELECT * FROM users WHERE username = ? AND password = ?', [username, password])
  if (result.length > 0 && result[0].values.length > 0) {
    const user = result[0].values[0]
    const columns = result[0].columns
    const userObj = {}
    columns.forEach((col, i) => userObj[col] = user[i])

    const token = `REAL_TOKEN_${Date.now()}_${uuidv4().substr(0, 9)}`
    const { password: _, ...userInfo } = userObj
    res.json(formatResponse({ token, user: userInfo, expiresIn: 7 * 24 * 60 * 60 * 1000 }))
  } else {
    res.status(401).json(formatResponse(null, '用户名或密码错误', 401))
  }
})

app.post('/api/auth/logout', (req, res) => {
  res.json(formatResponse(null, '退出成功'))
})

app.get('/api/auth/current', (req, res) => {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer REAL_TOKEN_')) {
    const userStr = req.headers['x-user-info']
    if (userStr) {
      try {
        const user = JSON.parse(decodeURIComponent(userStr))
        res.json(formatResponse(user))
      } catch {
        res.status(401).json(formatResponse(null, '用户信息无效', 401))
      }
    } else {
      res.status(401).json(formatResponse(null, '未登录', 401))
    }
  } else {
    res.status(401).json(formatResponse(null, '未登录', 401))
  }
})

// ============ 项目类型API ============
app.get('/api/projects/types', (req, res) => {
  const projectTypes = [
    { id: 'PROSPECTING', name: '考古勘探项目' }
  ]
  res.json(formatResponse(projectTypes))
})

// ============ 项目API ============
app.get('/api/projects', (req, res) => {
  const { keyword, type, status, personnel, entrustingUnit, page = 1, pageSize = 20, includeArchived } = req.query

  let sql = 'SELECT * FROM projects WHERE 1=1'
  const params = []

  if (includeArchived !== 'true') {
    sql += ' AND isArchived = 0'
  }
  if (keyword) {
    sql += ' AND name LIKE ?'
    params.push(`%${keyword}%`)
  }
  if (type) {
    sql += ' AND type = ?'
    params.push(type)
  }
  if (status !== undefined && status !== 'all') {
    sql += ' AND status = ?'
    params.push(status === 'true' ? 1 : 0)
  }
  if (personnel) {
    sql += ' AND teamLeader LIKE ?'
    params.push(`%${personnel}%`)
  }
  if (entrustingUnit) {
    sql += ' AND entrustingUnit LIKE ?'
    params.push(`%${entrustingUnit}%`)
  }

  const countResult = db.exec(sql.replace('SELECT *', 'SELECT COUNT(*) as total'), params)
  const total = countResult.length > 0 ? countResult[0].values[0][0] : 0

  sql += ' ORDER BY createTime DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize))

  const result = db.exec(sql, params)
  const projects = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  const pages = Math.ceil(total / parseInt(pageSize))
  res.json(formatResponse({ records: projects, total, pages, page: parseInt(page), pageSize: parseInt(pageSize) }))
})

// ============ 项目详情API ============
app.get('/api/projects/:id', (req, res) => {
  const result = db.exec('SELECT * FROM projects WHERE projectId = ?', [req.params.id])
  if (result.length > 0 && result[0].values.length > 0) {
    const project = {}
    result[0].columns.forEach((col, i) => project[col] = result[0].values[0][i])
    res.json(formatResponse(project))
  } else {
    res.status(404).json(formatResponse(null, '项目不存在', 404))
  }
})

app.post('/api/projects', (req, res) => {
  const projectId = `PRJ${Date.now()}`
  const fields = Object.keys(req.body)
  const values = fields.map(k => req.body[k])

  const sql = `INSERT INTO projects (projectId, ${fields.join(', ')}) VALUES (?, ${fields.map(() => '?').join(', ')})`
  db.run(sql, [projectId, ...values])
  saveDatabase()

  const result = db.exec('SELECT * FROM projects WHERE projectId = ?', [projectId])
  const project = {}
  result[0].columns.forEach((col, i) => project[col] = result[0].values[0][i])
  res.json(formatResponse(project, '创建成功'))
})

app.put('/api/projects/:id', (req, res) => {
  const projectId = req.params.id
  const fields = Object.keys(req.body)
  const values = fields.map(k => req.body[k])

  const sql = `UPDATE projects SET ${fields.map(f => `${f} = ?`).join(', ')} WHERE projectId = ?`
  db.run(sql, [...values, projectId])
  saveDatabase()

  const result = db.exec('SELECT * FROM projects WHERE projectId = ?', [projectId])
  if (result.length > 0 && result[0].values.length > 0) {
    const project = {}
    result[0].columns.forEach((col, i) => project[col] = result[0].values[0][i])
    res.json(formatResponse(project, '更新成功'))
  } else {
    res.status(404).json(formatResponse(null, '项目不存在', 404))
  }
})

app.delete('/api/projects/:id', (req, res) => {
  db.run('DELETE FROM project_events WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM attachments WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM daily_logs WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM projects WHERE projectId = ?', [req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

// ============ 事件API ============
app.get('/api/projects/:id/events', (req, res) => {
  const result = db.exec('SELECT * FROM project_events WHERE projectId = ? ORDER BY createTime DESC', [req.params.id])
  const events = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse(events))
})

app.post('/api/projects/:id/events', (req, res) => {
  const eventId = `EVT${Date.now()}`
  const { event, progress, paymentAmount, remark, createUser = '当前用户' } = req.body
  const createTime = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.run('INSERT INTO project_events (eventId, projectId, event, progress, paymentAmount, remark, createUser, createTime) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [eventId, req.params.id, event, progress, paymentAmount, remark, createUser, createTime])
  saveDatabase()

  const result = db.exec('SELECT * FROM project_events WHERE eventId = ?', [eventId])
  const evt = {}
  result[0].columns.forEach((col, i) => evt[col] = result[0].values[0][i])
  res.json(formatResponse(evt, '添加成功'))
})

app.delete('/api/events/:eventId', (req, res) => {
  db.run('DELETE FROM project_events WHERE eventId = ?', [req.params.eventId])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

// ============ 事件类型API ============
app.get('/api/events/types', (req, res) => {
  const eventTypes = [
    '合同签订', '现场踏勘', '进场勘探', '进度报告',
    '报告提交', '报告一审', '报告二审', '结款申请',
    '项目结款', '项目归档', '异常提醒'
  ]
  res.json(formatResponse(eventTypes))
})

// ============ 联络单位API ============
app.get('/api/units', (req, res) => {
  const units = [
    '良渚古城遗址管理委员会',
    '杭州市文物考古研究所',
    '良渚博物院',
    '浙江省文物局',
    '杭州良渚古城遗址世界文化遗产管理委员会',
    '余杭区文化和广电旅游体育局',
    '中国文化遗产研究院',
    '浙江省文物考古研究所'
  ]
  res.json(formatResponse(units))
})

// ============ 附件API ============
app.get('/api/projects/:id/attachments', (req, res) => {
  const result = db.exec('SELECT * FROM attachments WHERE projectId = ? ORDER BY uploadTime DESC', [req.params.id])
  const attachments = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  const MATERIAL_LIST = [
    { materialTypeId: 'M1', materialTypeName: '合同文件' },
    { materialTypeId: 'M2', materialTypeName: '踏勘报告' },
    { materialTypeId: 'M3', materialTypeName: '勘探方案' },
    { materialTypeId: 'M4', materialTypeName: '现场照片' },
    { materialTypeId: 'M5', materialTypeName: '检测报告' },
    { materialTypeId: 'M6', materialTypeName: '验收报告' },
    { materialTypeId: 'M7', materialTypeName: '勘探报告' },
    { materialTypeId: 'M8', materialTypeName: '结款凭证' },
    { materialTypeId: 'M9', materialTypeName: '归档材料' }
  ]

  const grouped = {}
  MATERIAL_LIST.forEach(m => {
    grouped[m.materialTypeName] = {
      serialNo: m.materialTypeId.replace('M', ''),
      materialTypeId: m.materialTypeId,
      materialTypeName: m.materialTypeName,
      files: attachments.filter(a => a.materialTypeName === m.materialTypeName)
    }
  })

  res.json(formatResponse(Object.values(grouped)))
})

app.post('/api/projects/:id/attachments', upload.single('file'), (req, res) => {
  const { materialTypeId, materialTypeName } = req.body
  const file = req.file

  if (!file) {
    return res.status(400).json(formatResponse(null, '请选择文件', 400))
  }

  const id = `FILE_${Date.now()}`
  const filePath = `/uploads/${file.filename}`

  db.run('INSERT INTO attachments (id, projectId, fileName, fileSize, filePath, materialTypeId, materialTypeName, uploadUser) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, req.params.id, file.originalname, file.size, filePath, materialTypeId, materialTypeName, '当前用户'])
  saveDatabase()

  const result = db.exec('SELECT * FROM attachments WHERE id = ?', [id])
  const attachment = {}
  result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])
  res.json(formatResponse(attachment, '上传成功'))
})

app.delete('/api/attachments/:id', (req, res) => {
  const result = db.exec('SELECT * FROM attachments WHERE id = ?', [req.params.id])
  if (result.length > 0 && result[0].values.length > 0) {
    const attachment = {}
    result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])
    if (attachment.filePath) {
      const filePath = join(__dirname, attachment.filePath)
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }
  }
  db.run('DELETE FROM attachments WHERE id = ?', [req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

app.get('/api/attachments/:id/download', (req, res) => {
  const result = db.exec('SELECT * FROM attachments WHERE id = ?', [req.params.id])
  if (!(result.length > 0 && result[0].values.length > 0)) {
    return res.status(404).json(formatResponse(null, '附件不存在', 404))
  }

  const attachment = {}
  result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])

  const filePath = join(__dirname, attachment.filePath)
  if (!fs.existsSync(filePath)) {
    return res.status(404).json(formatResponse(null, '文件不存在', 404))
  }

  res.download(filePath, attachment.fileName)
})

// ============ 通讯录API ============
app.get('/api/address-book', (req, res) => {
  const { keyword } = req.query
  let sql = 'SELECT * FROM address_book WHERE 1=1'
  const params = []

  if (keyword) {
    sql += ' AND (name LIKE ? OR unit LIKE ? OR phone LIKE ?)'
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`)
  }

  sql += ' ORDER BY createTime DESC'
  const result = db.exec(sql, params)
  const contacts = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse(contacts))
})

app.post('/api/address-book', (req, res) => {
  const id = `CNT${Date.now()}`
  const { name, unit, phone, email, remark } = req.body
  db.run('INSERT INTO address_book (id, name, unit, phone, email, remark) VALUES (?, ?, ?, ?, ?, ?)',
    [id, name, unit, phone, email, remark])
  saveDatabase()

  const result = db.exec('SELECT * FROM address_book WHERE id = ?', [id])
  const contact = {}
  result[0].columns.forEach((col, i) => contact[col] = result[0].values[0][i])
  res.json(formatResponse(contact, '添加成功'))
})

app.put('/api/address-book/:id', (req, res) => {
  const { name, unit, phone, email, remark } = req.body
  db.run('UPDATE address_book SET name = ?, unit = ?, phone = ?, email = ?, remark = ? WHERE id = ?',
    [name, unit, phone, email, remark, req.params.id])
  saveDatabase()

  const result = db.exec('SELECT * FROM address_book WHERE id = ?', [req.params.id])
  const contact = {}
  result[0].columns.forEach((col, i) => contact[col] = result[0].values[0][i])
  res.json(formatResponse(contact, '更新成功'))
})

app.delete('/api/address-book/:id', (req, res) => {
  db.run('DELETE FROM address_book WHERE id = ?', [req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

// ============ 用户管理API ============
app.get('/api/users', (req, res) => {
  const { keyword, role, status, page = 1, pageSize = 20 } = req.query

  let sql = 'SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE 1=1'
  const params = []

  if (keyword) {
    sql += ' AND (username LIKE ? OR name LIKE ? OR phone LIKE ?)'
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`)
  }
  if (role && role !== 'ALL') {
    sql += ' AND role = ?'
    params.push(role)
  }
  if (status && status !== 'ALL') {
    sql += ' AND status = ?'
    params.push(status === 'true' ? 1 : 0)
  }

  const countResult = db.exec(sql.replace(/SELECT id, username, name, phone, email, role, roleName, status, createTime/, 'SELECT COUNT(*) as total'), params)
  const total = countResult.length > 0 ? countResult[0].values[0][0] : 0

  sql += ' ORDER BY createTime DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize))

  const result = db.exec(sql, params)
  const users = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse({ records: users, total, pages: Math.ceil(total / parseInt(pageSize)), page: parseInt(page), pageSize: parseInt(pageSize) }))
})

app.post('/api/users', (req, res) => {
  const id = `USR${Date.now()}`
  const { username, password, name, phone, email, role = 'USER', roleName = '普通用户' } = req.body

  const exists = db.exec('SELECT id FROM users WHERE username = ?', [username])
  if (exists.length > 0 && exists[0].values.length > 0) {
    return res.status(400).json(formatResponse(null, '用户名已存在', 400))
  }

  db.run('INSERT INTO users (id, username, password, name, phone, email, role, roleName) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, username, password, name, phone, email, role, roleName])
  saveDatabase()

  const result = db.exec('SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE id = ?', [id])
  const user = {}
  result[0].columns.forEach((col, i) => user[col] = result[0].values[0][i])
  res.json(formatResponse(user, '创建成功'))
})

app.put('/api/users/:id', (req, res) => {
  const { username, password, name, phone, email, role, roleName, status } = req.body
  const fields = []
  const values = []

  if (username) { fields.push('username = ?'); values.push(username) }
  if (password) { fields.push('password = ?'); values.push(password) }
  if (name !== undefined) { fields.push('name = ?'); values.push(name) }
  if (phone !== undefined) { fields.push('phone = ?'); values.push(phone) }
  if (email !== undefined) { fields.push('email = ?'); values.push(email) }
  if (role) { fields.push('role = ?'); values.push(role) }
  if (roleName) { fields.push('roleName = ?'); values.push(roleName) }
  if (status !== undefined) { fields.push('status = ?'); values.push(status) }

  if (fields.length > 0) {
    const sql = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`
    db.run(sql, [...values, req.params.id])
    saveDatabase()
  }

  const result = db.exec('SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE id = ?', [req.params.id])
  const user = {}
  result[0].columns.forEach((col, i) => user[col] = result[0].values[0][i])
  res.json(formatResponse(user, '更新成功'))
})

app.delete('/api/users/:id', (req, res) => {
  db.run('DELETE FROM users WHERE id = ?', [req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

app.post('/api/users/:id/reset-password', (req, res) => {
  db.run('UPDATE users SET password = ? WHERE id = ?', ['123456', req.params.id])
  saveDatabase()
  res.json(formatResponse({ password: '123456' }, '密码已重置为123456'))
})

// ============ 项目统计API ============
app.get('/api/statistics', (req, res) => {
  const totalResult = db.exec('SELECT COUNT(*) as count FROM projects')
  const total = totalResult.length > 0 ? totalResult[0].values[0][0] : 0
  const normalResult = db.exec('SELECT COUNT(*) as count FROM projects WHERE status = 1')
  const normal = normalResult.length > 0 ? normalResult[0].values[0][0] : 0
  const abnormal = total - normal

  res.json(formatResponse({ total, normal, abnormal }))
})

// ============ 归档API ============
app.post('/api/projects/:id/archive', (req, res) => {
  const result = db.exec('SELECT * FROM projects WHERE projectId = ?', [req.params.id])
  if (!(result.length > 0 && result[0].values.length > 0)) {
    return res.status(404).json(formatResponse(null, '项目不存在', 404))
  }

  const project = {}
  result[0].columns.forEach((col, i) => project[col] = result[0].values[0][i])

  if (project.isArchived) {
    return res.status(400).json(formatResponse(null, '该项目已归档', 400))
  }

  const constructionProgress = JSON.parse(project.constructionProgress || '{}')
  if (constructionProgress.surveyProgress < 100) {
    return res.status(400).json(formatResponse(null, `施工进度未完成，当前${constructionProgress.surveyProgress || 0}%，无法归档`, 400))
  }

  const MATERIAL_LIST = ['合同文件', '踏勘报告', '勘探方案', '现场照片', '检测报告', '验收报告', '勘探报告', '结款凭证', '归档材料']
  const attachmentsResult = db.exec('SELECT * FROM attachments WHERE projectId = ?', [req.params.id])
  const attachments = attachmentsResult.length > 0 ? attachmentsResult[0].values.map(row => {
    const obj = {}
    attachmentsResult[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  const presentTypes = new Set(attachments.map(a => a.materialTypeName))
  const missing = MATERIAL_LIST.filter(t => !presentTypes.has(t))

  if (missing.length > 0) {
    return res.json(formatResponse({
      canArchive: false,
      missingMaterials: missing,
      message: `附件不齐全，缺少 ${missing.length} 项材料`
    }, '附件不齐全，无法归档', 400))
  }

  const archivedTime = new Date().toISOString().replace('T', ' ').substring(0, 19)
  db.run('UPDATE projects SET isArchived = 1, archivedTime = ?, archiveAttachmentCheck = 1 WHERE projectId = ?', [archivedTime, req.params.id])
  saveDatabase()

  res.json(formatResponse({ canArchive: true, archivedTime, message: '归档成功' }, '归档成功'))
})

app.get('/api/projects/archived', (req, res) => {
  const { keyword, page = 1, pageSize = 20 } = req.query

  let sql = 'SELECT * FROM projects WHERE isArchived = 1'
  const params = []

  if (keyword) {
    sql += ' AND name LIKE ?'
    params.push(`%${keyword}%`)
  }

  const countResult = db.exec(sql.replace('SELECT *', 'SELECT COUNT(*) as total'), params)
  const total = countResult.length > 0 ? countResult[0].values[0][0] : 0

  sql += ' ORDER BY archivedTime DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize))

  const result = db.exec(sql, params)
  const projects = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse({ records: projects, total, pages: Math.ceil(total / parseInt(pageSize)), page: parseInt(page), pageSize: parseInt(pageSize) }))
})

app.post('/api/projects/:id/unarchive', (req, res) => {
  db.run('UPDATE projects SET isArchived = 0, archivedTime = NULL WHERE projectId = ?', [req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '取消归档成功'))
})

// ============ 启动服务器 ============
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`服务器已启动: http://localhost:${PORT}`)
    console.log(`SQLite数据库: ${join(__dirname, 'data.db')}`)
    console.log('上传目录:', uploadDir)
    console.log('')
    console.log('测试账号:')
    console.log('  admin / admin123 (系统管理员)')
    console.log('  user / user123 (普通用户)')
  })
}).catch(err => {
  console.error('数据库初始化失败:', err)
  process.exit(1)
})