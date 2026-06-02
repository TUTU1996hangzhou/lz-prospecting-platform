import express from 'express'
import cors from 'cors'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import initSqlJs from 'sql.js'
import { v4 as uuidv4 } from 'uuid'
import crypto from 'crypto'
import { createWriteStream } from 'fs'
import archiver from 'archiver'
import zlib from 'zlib'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 项目10子阶段常量
const PROJECT_PHASES = [
  '合同签订', '现场踏勘', '进场勘探', '勘探实施',
  '室内整理', '报告编写', '报告审核', '报告提交',
  '项目结款', '项目归档'
]

const app = express()
const PORT = process.env.PORT || 3002

// 中间件
app.use(cors())
app.use(express.json())

// ============ 1.2 响应压缩（gzip） ============
// 配置压缩过滤器
const shouldCompress = (req, res) => {
  if (req.headers['x-no-compress']) return false
  const contentType = res.getHeader('Content-Type') || ''
  return !req.url.includes('/download') &&
         !req.url.includes('/package') &&
         !req.url.includes('/batch-download') &&
         !contentType.includes('zip') &&
         !contentType.includes('octet-stream')
}

// 应用 gzip 压缩中间件
app.use((req, res, next) => {
  const acceptEncoding = req.headers['accept-encoding'] || ''
  if (acceptEncoding.includes('gzip')) {
    const originalSend = res.send
    res.send = function(body) {
      if (res.getHeader('Content-Type') && res.getHeader('Content-Type').includes('application/json')) {
        const compressed = zlib.gzipSync(Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)))
        res.setHeader('Content-Encoding', 'gzip')
        res.setHeader('Content-Length', compressed.length)
        return originalSend.call(this, compressed)
      }
      return originalSend.call(this, body)
    }
  }
  next()
})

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

  // ============ 1.1 数据库索引优化（放在 projects 表创建后，约第106行） ============
  // projects 表索引
  db.run(`CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_projects_processPhase ON projects(processPhase)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_projects_isArchived ON projects(isArchived)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_projects_createTime ON projects(createTime)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_projects_entrustingUnit ON projects(entrustingUnit)`)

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

  // 操作日志表
  db.run(`
    CREATE TABLE IF NOT EXISTS operation_logs (
      id TEXT PRIMARY KEY,
      operator TEXT,
      operation_type TEXT,
      target_type TEXT,
      target_id TEXT,
      description TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // 备份记录表
  db.run(`
    CREATE TABLE IF NOT EXISTS backup_records (
      id TEXT PRIMARY KEY,
      file_name TEXT,
      file_path TEXT,
      file_size INTEGER,
      created_by TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // ============ 数据库索引（所有表建立后统一创建）============
  db.run(`CREATE INDEX IF NOT EXISTS idx_attachments_projectId ON attachments(projectId)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_operation_logs_created_at ON operation_logs(created_at)`)
  db.run(`CREATE INDEX IF NOT EXISTS idx_operation_logs_operator ON operation_logs(operator)`)

  // 初始化默认用户（密码哈希存储）
  const initUsers = [
    { id: 'USR001', username: 'admin', password: 'admin123', name: '系统管理员', role: 'ADMIN', roleName: '系统管理员' },
    { id: 'USR002', username: 'user', password: 'user123', name: '张三', role: 'USER', roleName: '普通用户' },
    { id: 'USR003', username: 'liming', password: 'user123', name: '李明', role: 'USER', roleName: '普通用户' }
  ]

  initUsers.forEach(u => {
    const hashedPassword = hashPassword(u.password)
    db.run('INSERT OR IGNORE INTO users (id, username, password, name, role, roleName) VALUES (?, ?, ?, ?, ?, ?)',
      [u.id, u.username, hashedPassword, u.name, u.role, u.roleName])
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

// 生成 ETag
function generateETag(data) {
  return crypto.createHash('md5').update(JSON.stringify(data)).digest('hex')
}

// 密码哈希函数
const SALT = 'lz_prospecting_2024'
function hashPassword(password) {
  return crypto.createHash('sha256').update(password + SALT).digest('hex').substring(0, 32)
}
function verifyPassword(plainPassword, hashedPassword) {
  return hashPassword(plainPassword) === hashedPassword
}

// 获取当前登录用户
function getCurrentUser(req) {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer REAL_TOKEN_')) {
    const userStr = req.headers['x-user-info']
    if (userStr) {
      try {
        return JSON.parse(decodeURIComponent(userStr))
      } catch {
        return null
      }
    }
  }
  return null
}

// 获取客户端IP地址
function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         req.socket?.remoteAddress ||
         req.ip ||
         'unknown'
}

// 操作日志记录函数
function logOperation(req, operationType, targetType, targetId, description) {
  const currentUser = getCurrentUser(req)
  const operator = currentUser ? (currentUser.username || currentUser.name || 'unknown') : 'anonymous'
  const ipAddress = getClientIp(req)
  const id = `LOG${Date.now()}${Math.random().toString(36).substr(2, 6)}`
  const createdAt = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.run(
    'INSERT INTO operation_logs (id, operator, operation_type, target_type, target_id, description, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, operator, operationType, targetType, targetId, description, ipAddress, createdAt]
  )
  saveDatabase()
}

// ============ 认证API ============
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body
  const result = db.exec('SELECT * FROM users WHERE username = ?', [username])
  if (result.length > 0 && result[0].values.length > 0) {
    const user = result[0].values[0]
    const columns = result[0].columns
    const userObj = {}
    columns.forEach((col, i) => userObj[col] = user[i])

    // 验证密码哈希
    if (!verifyPassword(password, userObj.password)) {
      return res.status(401).json(formatResponse(null, '用户名或密码错误', 401))
    }

    const token = `REAL_TOKEN_${Date.now()}_${uuidv4().substr(0, 9)}`
    const { password: _, ...userInfo } = userObj

    // 记录登录日志
    logOperation(req, 'LOGIN', 'USER', userObj.id, `用户 ${userObj.name || username} 登录系统`)

    res.json(formatResponse({ token, user: userInfo, expiresIn: 7 * 24 * 60 * 60 * 1000 }))
  } else {
    res.status(401).json(formatResponse(null, '用户名或密码错误', 401))
  }
})

app.post('/api/auth/logout', (req, res) => {
  // 记录登出日志
  const currentUser = getCurrentUser(req)
  if (currentUser) {
    logOperation(req, 'LOGOUT', 'USER', currentUser.id, `用户 ${currentUser.name || currentUser.username} 退出系统`)
  }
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

// 获取当前登录用户 (与 /api/auth/current 功能相同)
app.get('/api/auth/me', (req, res) => {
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

  // ============ 1.3 添加 Cache-Control ============
  res.set('Cache-Control', 'public, max-age=300') // 5分钟公共缓存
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

  // 记录创建项目日志
  logOperation(req, 'CREATE', 'PROJECT', projectId, `创建项目: ${project.name || projectId}`)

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

    // 记录更新项目日志
    logOperation(req, 'UPDATE', 'PROJECT', projectId, `更新项目: ${project.name || projectId}`)

    res.json(formatResponse(project, '更新成功'))
  } else {
    res.status(404).json(formatResponse(null, '项目不存在', 404))
  }
})

app.delete('/api/projects/:id', (req, res) => {
  // 先获取项目名称用于日志
  const projectResult = db.exec('SELECT name FROM projects WHERE projectId = ?', [req.params.id])
  const projectName = projectResult.length > 0 && projectResult[0].values.length > 0 ? projectResult[0].values[0][0] : req.params.id

  db.run('DELETE FROM project_events WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM attachments WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM daily_logs WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM projects WHERE projectId = ?', [req.params.id])
  saveDatabase()

  // 记录删除项目日志
  logOperation(req, 'DELETE', 'PROJECT', req.params.id, `删除项目: ${projectName}`)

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
  const currentUser = getCurrentUser(req)
  const { event, progress, paymentAmount, remark, createUser } = req.body
  const createTime = new Date().toISOString().replace('T', ' ').substring(0, 19)
  // 优先使用当前登录用户，否则使用请求中的用户，若都没有则为空
  const effectiveUser = currentUser ? (currentUser.name || currentUser.username) : (createUser || '')

  db.run('INSERT INTO project_events (eventId, projectId, event, progress, paymentAmount, remark, createUser, createTime) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [eventId, req.params.id, event, progress, paymentAmount, remark, effectiveUser, createTime])
  saveDatabase()

  const result = db.exec('SELECT * FROM project_events WHERE eventId = ?', [eventId])
  const evt = {}
  result[0].columns.forEach((col, i) => evt[col] = result[0].values[0][i])

  // 记录添加事件日志
  logOperation(req, 'CREATE', 'EVENT', eventId, `为项目 ${req.params.id} 添加事件: ${event}`)

  res.json(formatResponse(evt, '添加成功'))
})

app.delete('/api/events/:eventId', (req, res) => {
  db.run('DELETE FROM project_events WHERE eventId = ?', [req.params.eventId])
  saveDatabase()
  res.json(formatResponse(null, '删除成功'))
})

app.put('/api/events/:eventId', (req, res) => {
  const { event, progress, paymentAmount, remark } = req.body
  const fields = []
  const values = []

  if (event !== undefined) { fields.push('event = ?'); values.push(event) }
  if (progress !== undefined) { fields.push('progress = ?'); values.push(progress) }
  if (paymentAmount !== undefined) { fields.push('paymentAmount = ?'); values.push(paymentAmount) }
  if (remark !== undefined) { fields.push('remark = ?'); values.push(remark) }

  if (fields.length > 0) {
    const sql = `UPDATE project_events SET ${fields.join(', ')} WHERE eventId = ?`
    db.run(sql, [...values, req.params.eventId])
    saveDatabase()
  }

  const result = db.exec('SELECT * FROM project_events WHERE eventId = ?', [req.params.eventId])
  if (result.length > 0 && result[0].values.length > 0) {
    const evt = {}
    result[0].columns.forEach((col, i) => evt[col] = result[0].values[0][i])
    res.json(formatResponse(evt, '更新成功'))
  } else {
    res.status(404).json(formatResponse(null, '事件不存在', 404))
  }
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
  const currentUser = getCurrentUser(req)
  const uploadUser = currentUser ? (currentUser.name || currentUser.username) : '未知用户'

  db.run('INSERT INTO attachments (id, projectId, fileName, fileSize, filePath, materialTypeId, materialTypeName, uploadUser) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, req.params.id, file.originalname, file.size, filePath, materialTypeId, materialTypeName, uploadUser])
  saveDatabase()

  const result = db.exec('SELECT * FROM attachments WHERE id = ?', [id])
  const attachment = {}
  result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])

  // 记录附件上传日志
  logOperation(req, 'CREATE', 'ATTACHMENT', id, `上传附件: ${file.originalname} (${materialTypeName})`)

  res.json(formatResponse(attachment, '上传成功'))
})

app.delete('/api/attachments/:id', (req, res) => {
  const result = db.exec('SELECT * FROM attachments WHERE id = ?', [req.params.id])
  let fileName = 'unknown'
  let projectId = ''
  if (result.length > 0 && result[0].values.length > 0) {
    const attachment = {}
    result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])
    fileName = attachment.fileName || 'unknown'
    projectId = attachment.projectId || ''
    if (attachment.filePath) {
      const filePath = join(__dirname, attachment.filePath)
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }
  }
  db.run('DELETE FROM attachments WHERE id = ?', [req.params.id])
  saveDatabase()

  // 记录附件删除日志
  logOperation(req, 'DELETE', 'ATTACHMENT', req.params.id, `删除附件: ${fileName}`)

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

  // 记录通讯录添加日志
  logOperation(req, 'CREATE', 'CONTACT', id, `添加联系人: ${name}`)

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

  // 记录通讯录更新日志
  logOperation(req, 'UPDATE', 'CONTACT', req.params.id, `更新联系人: ${name}`)

  res.json(formatResponse(contact, '更新成功'))
})

app.delete('/api/address-book/:id', (req, res) => {
  // 获取联系人名称用于日志
  const contactResult = db.exec('SELECT name FROM address_book WHERE id = ?', [req.params.id])
  const contactName = contactResult.length > 0 && contactResult[0].values.length > 0 ? contactResult[0].values[0][0] : req.params.id

  db.run('DELETE FROM address_book WHERE id = ?', [req.params.id])
  saveDatabase()

  // 记录通讯录删除日志
  logOperation(req, 'DELETE', 'CONTACT', req.params.id, `删除联系人: ${contactName}`)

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

  // 密码哈希存储
  const hashedPassword = hashPassword(password)
  db.run('INSERT INTO users (id, username, password, name, phone, email, role, roleName) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, username, hashedPassword, name, phone, email, role, roleName])
  saveDatabase()

  const result = db.exec('SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE id = ?', [id])
  const user = {}
  result[0].columns.forEach((col, i) => user[col] = result[0].values[0][i])

  // 记录用户创建日志
  logOperation(req, 'CREATE', 'USER', id, `创建用户: ${name || username}`)

  res.json(formatResponse(user, '创建成功'))
})

app.put('/api/users/:id', (req, res) => {
  const { username, password, name, phone, email, role, roleName, status } = req.body
  const fields = []
  const values = []

  if (username) { fields.push('username = ?'); values.push(username) }
  if (password) { fields.push('password = ?'); values.push(hashPassword(password)) }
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

  // 记录用户更新日志
  logOperation(req, 'UPDATE', 'USER', req.params.id, `更新用户信息: ${name || user.name || username}`)

  res.json(formatResponse(user, '更新成功'))
})

app.delete('/api/users/:id', (req, res) => {
  const currentUser = getCurrentUser(req)
  // 只有管理员可以删除用户
  if (!currentUser || currentUser.role !== 'ADMIN') {
    return res.status(403).json(formatResponse(null, '只有管理员可以删除用户', 403))
  }
  // 不能删除自己
  if (currentUser.id === req.params.id) {
    return res.status(400).json(formatResponse(null, '不能删除自己的账号', 400))
  }
  // 检查目标用户是否为管理员
  const targetUser = db.exec('SELECT role, name FROM users WHERE id = ?', [req.params.id])
  let targetName = req.params.id
  if (targetUser.length > 0 && targetUser[0].values.length > 0) {
    targetName = targetUser[0].values[0][0] || req.params.id
    if (targetUser[0].values[0][0] === 'ADMIN') {
      return res.status(400).json(formatResponse(null, '不能删除管理员账号', 400))
    }
  }
  db.run('DELETE FROM users WHERE id = ?', [req.params.id])
  saveDatabase()

  // 记录用户删除日志
  logOperation(req, 'DELETE', 'USER', req.params.id, `删除用户: ${targetName}`)

  res.json(formatResponse(null, '删除成功'))
})

app.post('/api/users/:id/reset-password', (req, res) => {
  const currentUser = getCurrentUser(req)
  // 只有管理员可以重置密码
  if (!currentUser || currentUser.role !== 'ADMIN') {
    return res.status(403).json(formatResponse(null, '只有管理员可以重置密码', 403))
  }
  const newPassword = '123456'
  const hashedPassword = hashPassword(newPassword)
  db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.params.id])
  saveDatabase()
  res.json(formatResponse(null, '密码已重置'))
})

// ============ 项目统计API ============
app.get('/api/statistics', (req, res) => {
  const totalResult = db.exec('SELECT COUNT(*) as count FROM projects')
  const total = totalResult.length > 0 ? totalResult[0].values[0][0] : 0
  const normalResult = db.exec('SELECT COUNT(*) as count FROM projects WHERE status = 1')
  const normal = normalResult.length > 0 ? normalResult[0].values[0][0] : 0
  const abnormal = total - normal

  // 统计每个子阶段的项目数量
  const phaseStats = {}
  PROJECT_PHASES.forEach((phase, index) => {
    phaseStats[phase] = 0
  })

  // 从 processPhase 字段统计 (数字1-10对应子阶段)
  const phaseResult = db.exec('SELECT processPhase, COUNT(*) as count FROM projects WHERE processPhase IS NOT NULL AND processPhase > 0 AND processPhase <= 10 GROUP BY processPhase')
  if (phaseResult.length > 0) {
    phaseResult[0].values.forEach(row => {
      const phaseIndex = row[0] - 1
      if (phaseIndex >= 0 && phaseIndex < PROJECT_PHASES) {
        phaseStats[PROJECT_PHASES[phaseIndex]] = row[1]
      }
    })
  }

  const statsData = { total, normal, abnormal, phaseStats }

  // ============ 1.3 添加 ETag 和 Cache-Control ============
  const etag = generateETag(statsData)
  const clientETag = req.headers['if-none-match']

  // 检查 ETag 是否匹配
  if (clientETag === etag) {
    res.status(304)
    return res.end()
  }

  res.set('ETag', etag)
  res.set('Cache-Control', 'public, max-age=300') // 5分钟缓存

  res.json(formatResponse(statsData))
})

// ============ 操作日志API ============
app.get('/api/operation-logs', (req, res) => {
  const { startDate, endDate, operator, operationType, targetType, page = 1, pageSize = 20 } = req.query

  let sql = 'SELECT * FROM operation_logs WHERE 1=1'
  const params = []

  if (startDate) {
    sql += ' AND created_at >= ?'
    params.push(startDate)
  }
  if (endDate) {
    sql += ' AND created_at <= ?'
    params.push(endDate + ' 23:59:59')
  }
  if (operator) {
    sql += ' AND operator LIKE ?'
    params.push(`%${operator}%`)
  }
  if (operationType) {
    sql += ' AND operation_type = ?'
    params.push(operationType)
  }
  if (targetType) {
    sql += ' AND target_type = ?'
    params.push(targetType)
  }

  const countResult = db.exec(sql.replace('SELECT *', 'SELECT COUNT(*) as total'), params)
  const total = countResult.length > 0 ? countResult[0].values[0][0] : 0

  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
  params.push(parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize))

  const result = db.exec(sql, params)
  const logs = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  res.json(formatResponse({ records: logs, total, pages: Math.ceil(total / parseInt(pageSize)), page: parseInt(page), pageSize: parseInt(pageSize) }))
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

// ============ 批量下载API ============
app.post('/api/attachments/batch-download', (req, res) => {
  const { attachmentIds, fileNames } = req.body

  if (!attachmentIds || !Array.isArray(attachmentIds) || attachmentIds.length === 0) {
    return res.status(400).json(formatResponse(null, '请选择要下载的附件', 400))
  }

  // 设置ZIP响应头
  res.attachment(` attachments_${Date.now()}.zip`)

  const archive = archiver('zip', { zlib: { level: 9 } })

  archive.pipe(res)

  // 获取每个附件并添加到zip
  let addedCount = 0
  const missingFiles = []

  const processAttachments = async () => {
    for (const attId of attachmentIds) {
      const result = db.exec('SELECT * FROM attachments WHERE id = ?', [attId])
      if (result.length > 0 && result[0].values.length > 0) {
        const attachment = {}
        result[0].columns.forEach((col, i) => attachment[col] = result[0].values[0][i])

        const filePath = join(__dirname, attachment.filePath)
        if (fs.existsSync(filePath)) {
          // 使用附件原始文件名
          const fileName = attachment.fileName || `file_${addedCount}`
          archive.file(filePath, { name: fileName })
          addedCount++
        } else {
          missingFiles.push(attachment.fileName)
        }
      }
    }

    if (addedCount > 0) {
      archive.finalize()
    } else {
      res.status(404).json(formatResponse(null, '没有找到有效的文件', 404))
    }
  }

  processAttachments().catch(err => {
    console.error('批量下载错误:', err)
    if (!res.headersSent) {
      res.status(500).json(formatResponse(null, '打包失败: ' + err.message, 500))
    }
  })
})

// ============ 归档打包API ============
app.post('/api/projects/:id/package', (req, res) => {
  const projectId = req.params.id

  // 获取项目信息
  const projectResult = db.exec('SELECT * FROM projects WHERE projectId = ?', [projectId])
  if (!(projectResult.length > 0 && projectResult.length > 0 && projectResult[0].values.length > 0)) {
    return res.status(404).json(formatResponse(null, '项目不存在', 404))
  }

  const project = {}
  projectResult[0].columns.forEach((col, i) => project[col] = projectResult[0].values[0][i])

  // 获取所有附件
  const attachmentsResult = db.exec('SELECT * FROM attachments WHERE projectId = ?', [projectId])
  const attachments = attachmentsResult.length > 0 ? attachmentsResult[0].values.map(row => {
    const obj = {}
    attachmentsResult[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  // 生成项目信息JSON
  const projectInfo = {
    projectId: project.projectId,
    name: project.name,
    type: project.type,
    typeName: project.typeName,
    commissionTime: project.commissionTime,
    startTime: project.startTime,
    endTime: project.endTime,
    province: project.province,
    city: project.city,
    district: project.district,
    region: project.region,
    area: project.area,
    address: project.address,
    status: project.status,
    urgency: project.urgency,
    remark: project.remark,
    progress: project.progress,
    processPhase: project.processPhase,
    processStatus: project.processStatus,
    entrustingUnit: project.entrustingUnit,
    localHeritageOffice: project.localHeritageOffice,
    constructionUnit: project.constructionUnit,
    teamLeader: project.teamLeader,
    isArchived: project.isArchived,
    archivedTime: project.archivedTime,
    createTime: project.createTime,
    // 业务进展
    contractInfo: project.contractInfo,
    surveyInfo: project.surveyInfo,
    acceptanceInfo: project.acceptanceInfo,
    reportInfo: project.reportInfo,
    businessProgress: project.businessProgress,
    constructionProgress: project.constructionProgress,
    landMassEventVO: project.landMassEventVO,
    // 附件列表
    attachments: attachments.map(a => ({
      fileName: a.fileName,
      fileSize: a.fileSize,
      materialTypeName: a.materialTypeName,
      uploadTime: a.uploadTime,
      uploadUser: a.uploadUser
    }))
  }

  // 设置ZIP响应头
  const safeName = (project.name || 'project').replace(/[\/\\:*?"<>|]/g, '_')
  res.attachment(`${safeName}_${projectId}.zip`)

  const archive = archiver('zip', { zlib: { level: 9 } })

  archive.pipe(res)

  // 添加项目信息JSON
  archive.append(JSON.stringify(projectInfo, null, 2), { name: 'project_info.json' })

  // 添加所有附件
  let addedCount = 0
  for (const attachment of attachments) {
    const filePath = join(__dirname, attachment.filePath)
    if (fs.existsSync(filePath)) {
      // 按材料类型创建目录结构
      const materialDir = attachment.materialTypeName || 'other'
      const fileName = attachment.fileName || 'unknown'
      archive.file(filePath, { name: `${materialDir}/${fileName}` })
      addedCount++
    }
  }

  archive.finalize()

  console.log(`[归档打包] 项目 ${projectId} 打包完成，包含 ${addedCount} 个附件`)
})

// ============ 批量项目操作API ============

// 批量删除项目
app.post('/api/projects/batch-delete', (req, res) => {
  const currentUser = getCurrentUser(req)
  const { projectIds } = req.body

  if (!projectIds || !Array.isArray(projectIds) || projectIds.length === 0) {
    return res.status(400).json(formatResponse(null, '请选择要删除的项目', 400))
  }

  try {
    const placeholders = projectIds.map(() => '?').join(',')
    // 先删除关联附件
    db.run(`DELETE FROM attachments WHERE projectId IN (${placeholders})`, projectIds)
    // 再删除项目
    db.run(`DELETE FROM projects WHERE projectId IN (${placeholders})`, projectIds)
    saveDatabase()

    logOperation(
      req,
      'BATCH_DELETE',
      'PROJECT',
      projectIds.join(','),
      `批量删除项目 ${projectIds.length} 个`
    )

    res.json(formatResponse({ deletedCount: projectIds.length }, `成功删除 ${projectIds.length} 个项目`))
  } catch (err) {
    console.error('批量删除失败:', err)
    res.status(500).json(formatResponse(null, '批量删除失败', 500))
  }
})

// 批量归档项目
app.post('/api/projects/batch-archive', (req, res) => {
  const currentUser = getCurrentUser(req)
  const { projectIds } = req.body

  if (!projectIds || !Array.isArray(projectIds) || projectIds.length === 0) {
    return res.status(400).json(formatResponse(null, '请选择要归档的项目', 400))
  }

  try {
    const now = new Date().toISOString()
    const placeholders = projectIds.map(() => '?').join(',')
    db.run(
      `UPDATE projects SET isArchived = 1, archivedTime = ? WHERE projectId IN (${placeholders})`,
      [now, ...projectIds]
    )
    saveDatabase()

    logOperation(
      req,
      'BATCH_ARCHIVE',
      'PROJECT',
      projectIds.join(','),
      `批量归档项目 ${projectIds.length} 个`
    )

    res.json(formatResponse({ archivedCount: projectIds.length }, `成功归档 ${projectIds.length} 个项目`))
  } catch (err) {
    console.error('批量归档失败:', err)
    res.status(500).json(formatResponse(null, '批量归档失败', 500))
  }
})

// 批量导出项目（生成CSV）
app.post('/api/projects/batch-export', (req, res) => {
  const { projectIds } = req.body

  if (!projectIds || !Array.isArray(projectIds) || projectIds.length === 0) {
    return res.status(400).json(formatResponse(null, '请选择要导出的项目', 400))
  }

  try {
    const placeholders = projectIds.map(() => '?').join(',')
    const result = db.exec(`SELECT * FROM projects WHERE projectId IN (${placeholders})`, projectIds)

    if (!result.length || result[0].values.length === 0) {
      return res.status(404).json(formatResponse(null, '未找到指定项目', 404))
    }

    const columns = result[0].columns
    const rows = result[0].values

    // 生成CSV
    const headers = ['项目编号', '项目名称', '项目类型', '委托单位', '项目领队', '地区', '面积(亩)',
      '委托时间', '开始时间', '结束时间', '状态', '阶段', '进度(%)', '是否归档', '创建时间']
    const fieldMap = {
      '项目编号': 'projectId', '项目名称': 'name', '项目类型': 'typeName', '委托单位': 'entrustingUnit',
      '项目领队': 'teamLeader', '地区': 'region', '面积(亩)': 'area',
      '委托时间': 'commissionTime', '开始时间': 'startTime', '结束时间': 'endTime',
      '状态': 'status', '阶段': 'processPhase', '进度(%)': 'progress',
      '是否归档': 'isArchived', '创建时间': 'createTime'
    }

    const colIndex = {}
    columns.forEach((col, i) => { colIndex[col] = i })

    let csv = headers.join(',') + '\n'
    rows.forEach(row => {
      const rowObj = {}
      columns.forEach((col, i) => { rowObj[col] = row[i] })
      const values = headers.map(h => {
        const field = fieldMap[h]
        let val = rowObj[field] ?? ''
        if (field === 'status') val = val === 1 ? '正常' : '停用'
        if (field === 'isArchived') val = val === 1 ? '是' : '否'
        // CSV转义
        val = String(val).replace(/"/g, '""')
        if (val.includes(',') || val.includes('"') || val.includes('\n')) val = `"${val}"`
        return val
      })
      csv += values.join(',') + '\n'
    })

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="projects_export_${Date.now()}.csv"`)
    res.send('\uFEFF' + csv) // BOM for Excel
  } catch (err) {
    console.error('批量导出失败:', err)
    res.status(500).json(formatResponse(null, '批量导出失败', 500))
  }
})

// ============ 备份模块 ============
import { setupBackupRoutes } from '../backup.js'

// 注册备份路由
setupBackupRoutes(app)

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