/**
 * 考古勘探平台 — 后端服务入口
 *
 * 【技术栈】Express 4 + sql.js (SQLite WASM，无需安装数据库软件)
 * 【端口】3002（生产环境由 IIS 反代 /api 到此端口）
 * 【认证】JWT（jsonwebtoken）+ bcryptjs 密码哈希
 * 【数据库】单文件 SQLite：server/src/data.db
 *
 * 【路由一览】详见下方各分区注释
 * ================================================================
 * 运行方式：cd server && node src/index.js
 * ================================================================
 */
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
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// ===== 字典驱动：从数据库动态读取阶段配置 =====
function getProjectPhases() {
  try {
    const result = db.exec(
      "SELECT item_label, item_value, sort_order FROM dictionaries WHERE dict_type = '项目阶段' ORDER BY sort_order"
    )
    if (!result.length || !result[0].values.length) {
      // 字典未初始化时的 fallback
      return [
        { id: 1, name: '合同签订', sortOrder: 1 },
        { id: 2, name: '现场踏勘', sortOrder: 2 },
        { id: 3, name: '进场勘探', sortOrder: 3 },
        { id: 4, name: '报告审核', sortOrder: 4 },
        { id: 5, name: '结款归档', sortOrder: 5 }
      ]
    }
    return result[0].values.map(([label, value, sortOrder]) => ({
      id: parseInt(value),
      name: label,
      sortOrder: parseInt(sortOrder)
    }))
  } catch {
    return []
  }
}

function getPhaseSubStatus(phaseId) {
  try {
    // 防御：确保 phaseId 为有效数字（1-5）
    const pid = parseInt(phaseId)
    if (isNaN(pid) || pid < 1 || pid > 5) return []
    const result = db.exec(
      'SELECT item_label, item_value, sort_order FROM dictionaries WHERE dict_type = ? ORDER BY sort_order',
      [`阶段子状态_${pid}`]
    )
    if (!result.length) return []
    return result[0].values.map(([label, value, sortOrder]) => ({
      id: parseInt(value),
      name: label,
      sortOrder: parseInt(sortOrder)
    }))
  } catch {
    return []
  }
}

function getPhaseColors() {
  try {
    const result = db.exec(
      "SELECT item_label, item_value FROM dictionaries WHERE dict_type = '阶段颜色' ORDER BY sort_order"
    )
    if (!result.length) return { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#059669' }
    const colorMap = {}
    result[0].values.forEach(([color, phaseValue]) => {
      colorMap[parseInt(phaseValue)] = color
    })
    return colorMap
  } catch {
    return { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#059669' }
  }
}

function deriveSubStatusServer(project) {
  const phase = project.processPhase || 1
  switch (phase) {
    case 1: return project.contractSignTime ? 2 : 1
    case 2: return project.surveyEndTime ? 4 : 3
    case 3:
      if (project.projectAcceptanceTime) return 8
      if (project.projectCompletionTime) return 7
      if (project.constructionStartTime) return 6
      return 5
    case 4: return project.approvalTime ? 10 : 9
    case 5: return project.archiveTime ? 12 : 11
    default: return 1
  }
}

const app = express()
const PORT = process.env.PORT || 3002

// 中间件
app.use(cors())
// JSON 请求体限制提升至 50MB（红线上传的 GeoJSON 可能很大）
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ limit: '50mb', extended: true }))

// ============ 响应压缩（gzip） ============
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
// 允许上传的文件类型
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/jpg'
]
const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg']

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${uuidv4().substr(0, 9)}${path.extname(file.originalname)}`
    cb(null, uniqueName)
  }
})
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (ALLOWED_MIME_TYPES.includes(file.mimetype) || ALLOWED_EXTENSIONS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error(`不支持的文件类型: ${ext}，仅支持 PDF/DOC/DOCX/JPG/JPEG`), false)
    }
  },
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB
})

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
      isDeleted INTEGER DEFAULT 0,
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

  // 字典表
  db.run(`
    CREATE TABLE IF NOT EXISTS dictionaries (
      id TEXT PRIMARY KEY,
      dict_type TEXT NOT NULL,
      item_label TEXT NOT NULL,
      item_value TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0
    )
  `)

  // 项目边界（红线）表
  db.run(`
    CREATE TABLE IF NOT EXISTS project_boundaries (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      geometryJson TEXT,
      fileName TEXT,
      centroidLat REAL,
      centroidLon REAL,
      bounds TEXT,
      createdAt TEXT DEFAULT (datetime('now','localtime'))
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

  // ============ 数据库迁移：为已有数据库添加 isDeleted 列 ============
  try {
    db.run('ALTER TABLE projects ADD COLUMN isDeleted INTEGER DEFAULT 0')
    console.log('✅ 数据库迁移：已添加 isDeleted 列')
  } catch { /* 列已存在，跳过 */ }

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
    // 初始化时使用同步版 bcrypt，避免 async 问题
    const hashedPassword = isOldHash(u.password) ? hashPasswordSync(u.password) : u.password
    // 仅当用户不存在时插入（INSERT OR IGNORE），避免覆盖已有 bcrypt 密码
    const existing = db.exec('SELECT password FROM users WHERE id = ?', [u.id])
    if (existing.length && existing[0].values.length) {
      const currentHash = existing[0].values[0][0]
      // 如果是旧版SHA256哈希，升级为bcrypt
      if (isOldHash(currentHash)) {
        db.run('UPDATE users SET password = ? WHERE id = ?', [hashPasswordSync(u.password), u.id])
      }
      return
    }
    db.run('INSERT OR IGNORE INTO users (id, username, password, name, role, roleName) VALUES (?, ?, ?, ?, ?, ?)',
      [u.id, u.username, hashedPassword, u.name, u.role, u.roleName])
  })

  // 初始化默认字典数据
  const defaultDicts = [
    { dictType: "projectType", items: [
      { label: "考古勘探项目", value: "PROSPECTING" },
      { label: "考古发掘项目", value: "EXCAVATION" },
      { label: "文物保护项目", value: "PROTECTION" },
      { label: "考古调查项目", value: "SURVEY" }
    ]},
    { dictType: "projectStatus", items: [
      { label: "正常", value: "1" },
      { label: "停用", value: "0" }
    ]}
  ]
  defaultDicts.forEach(({ dictType, items }) => {
    // 先检查该类型是否已有数据，避免每次重启重复插入
    const existing = db.exec("SELECT COUNT(*) FROM dictionaries WHERE dict_type = ?", [dictType])
    const count = (existing.length && existing[0].values.length) ? existing[0].values[0][0] : 0
    if (count > 0) return

    items.forEach((item, idx) => {
      const dictId = `DICT${Date.now()}${Math.random().toString(36).substr(2, 4)}`
      db.run(
        "INSERT INTO dictionaries (id, dict_type, item_label, item_value, sort_order) VALUES (?, ?, ?, ?, ?)",
        [dictId, dictType, item.label, item.value, idx + 1]
      )
    })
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

// ============ 安全配置 ============
const JWT_SECRET = process.env.JWT_SECRET || 'lz_prospecting_jwt_2026_secret'
const JWT_ACCESS_EXPIRES = '2h'     // Access Token 有效期
const JWT_REFRESH_EXPIRES = '7d'    // Refresh Token 有效期
const BCRYPT_ROUNDS = 8             // bcrypt 哈希轮次（8轮足够安全，登录延迟~100ms）
const OLD_SALT = 'lz_prospecting_2024' // 旧版SHA256 SALT，用于过渡期兼容

// ============ 辅助函数 ============
const formatResponse = (data, message = 'success', code = 200) => ({ code, message, data })

// 生成 ETag
function generateETag(data) {
  return crypto.createHash('md5').update(JSON.stringify(data)).digest('hex')
}

// ============ 密码哈希（bcrypt，带旧版兼容） ============

/** 新密码：使用 bcrypt 哈希 */
async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

/** 同步版哈希（用于初始化种子数据，bcrypt.hashSync） */
function hashPasswordSync(password) {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS)
}

/**
 * 验证密码：优先 bcrypt，失败时 fallback 到旧版 SHA256
 * 如果通过旧版验证，自动将密码升级为 bcrypt
 */
async function verifyPassword(plainPassword, storedHash) {
  // 1. 先尝试 bcrypt 验证
  try {
    const bcryptResult = await bcrypt.compare(plainPassword, storedHash)
    if (bcryptResult) return { valid: true, upgraded: false }
  } catch { /* storedHash 不是 bcrypt 格式，继续 fallback */ }

  // 2. fallback 到旧版 SHA256（过渡期兼容）
  const oldHash = crypto.createHash('sha256').update(plainPassword + OLD_SALT).digest('hex').substring(0, 32)
  if (oldHash === storedHash) {
    return { valid: true, upgraded: true } // 需要升级到 bcrypt
  }

  return { valid: false, upgraded: false }
}

/** 同步版旧哈希验证（仅用于初始化时的 fallback 判断） */
function isOldHash(storedHash) {
  return storedHash && storedHash.length <= 32 // bcrypt 哈希是60字符
}

// ============ JWT Token 生成 ============

/** 生成 Access Token + Refresh Token 对 */
function generateTokens(user) {
  const payload = {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role
  }
  const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_ACCESS_EXPIRES })
  const refreshToken = jwt.sign({ id: user.id, type: 'refresh' }, JWT_SECRET, { expiresIn: JWT_REFRESH_EXPIRES })
  return { accessToken, refreshToken }
}

/** 刷新 Access Token */
function refreshAccessToken(refreshToken) {
  try {
    const decoded = jwt.verify(refreshToken, JWT_SECRET)
    if (decoded.type !== 'refresh') return null
    // 从数据库查用户信息
    const result = db.exec('SELECT id, username, name, role FROM users WHERE id = ?', [decoded.id])
    if (!result.length || !result[0].values.length) return null
    const user = result[0].values[0]
    const cols = result[0].columns
    const userObj = {}
    cols.forEach((col, i) => userObj[col] = user[i])
    return jwt.sign(userObj, JWT_SECRET, { expiresIn: JWT_ACCESS_EXPIRES })
  } catch {
    return null
  }
}

// ============ 认证中间件 ============

/** 从 JWT 解析当前用户 */
function getCurrentUser(req) {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null

  const token = authHeader.split(' ')[1]
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

/** 路由保护中间件：验证 JWT，未登录返回 401 */
function authenticate(req, res, next) {
  const user = getCurrentUser(req)
  if (!user) {
    return res.status(401).json(formatResponse(null, '未登录或Token已过期', 401))
  }
  req.user = user
  next()
}

// ============ 操作日志 ============

// 获取客户端IP地址
function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         req.socket?.remoteAddress ||
         req.ip ||
         'unknown'
}

// 记录操作日志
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

// ============ 认证API（JWT版） ============

/** POST /api/auth/login — 登录，返回 JWT token 对 */
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body
  try {
    const result = db.exec('SELECT * FROM users WHERE username = ?', [username])
    if (!result.length || !result[0].values.length) {
      return res.status(401).json(formatResponse(null, '用户名或密码错误', 401))
    }

    const user = result[0].values[0]
    const columns = result[0].columns
    const userObj = {}
    columns.forEach((col, i) => userObj[col] = user[i])

    // 验证密码（bcrypt优先，SHA256 fallback）
    const { valid, upgraded } = await verifyPassword(password, userObj.password)
    if (!valid) {
      return res.status(401).json(formatResponse(null, '用户名或密码错误', 401))
    }

    // 如果密码是旧版SHA256，自动升级为bcrypt
    if (upgraded) {
      const newHash = await hashPassword(password)
      db.run('UPDATE users SET password = ? WHERE id = ?', [newHash, userObj.id])
      saveDatabase()
    }

    // 生成JWT双Token
    const { accessToken, refreshToken } = generateTokens(userObj)
    const { password: _, ...userInfo } = userObj

    // 记录登录日志
    logOperation(req, 'LOGIN', 'USER', userObj.id, `用户 ${userObj.name || username} 登录系统`)

    res.json(formatResponse({
      accessToken,
      refreshToken,
      user: userInfo,
      expiresIn: 2 * 60 * 60 * 1000 // 2小时，与前端约定一致
    }))
  } catch (e) {
    console.error('登录异常:', e)
    res.status(500).json(formatResponse(null, '服务器错误', 500))
  }
})

/** POST /api/auth/logout — 登出 */
app.post('/api/auth/logout', authenticate, (req, res) => {
  logOperation(req, 'LOGOUT', 'USER', req.user.id, `用户 ${req.user.name || req.user.username} 退出系统`)
  res.json(formatResponse(null, '退出成功'))
})

/** GET /api/auth/current — 获取当前登录用户（从JWT解析） */
app.get('/api/auth/current', authenticate, (req, res) => {
  // 从数据库获取完整用户信息
  const result = db.exec('SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE id = ?', [req.user.id])
  if (!result.length || !result[0].values.length) {
    return res.status(401).json(formatResponse(null, '用户不存在', 401))
  }
  const cols = result[0].columns
  const user = {}
  cols.forEach((col, i) => user[col] = result[0].values[0][i])
  res.json(formatResponse(user))
})

/** GET /api/auth/me — 同 /current 的别名 */
app.get('/api/auth/me', authenticate, (req, res) => {
  const result = db.exec('SELECT id, username, name, phone, email, role, roleName, status, createTime FROM users WHERE id = ?', [req.user.id])
  if (!result.length || !result[0].values.length) {
    return res.status(401).json(formatResponse(null, '用户不存在', 401))
  }
  const cols = result[0].columns
  const user = {}
  cols.forEach((col, i) => user[col] = result[0].values[0][i])
  res.json(formatResponse(user))
})

/** POST /api/auth/refresh — 用 Refresh Token 换新的 Access Token */
app.post('/api/auth/refresh', (req, res) => {
  const { refreshToken } = req.body
  if (!refreshToken) {
    return res.status(400).json(formatResponse(null, '缺少refreshToken', 400))
  }
  const newAccessToken = refreshAccessToken(refreshToken)
  if (!newAccessToken) {
    return res.status(401).json(formatResponse(null, 'RefreshToken无效或已过期', 401))
  }
  res.json(formatResponse({ accessToken: newAccessToken }))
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

  let sql = 'SELECT * FROM projects WHERE isDeleted = 0'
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

  // 附加 subStatus 和 phaseName 字段
  const phases = getProjectPhases()
  const phaseNameMap = {}
  phases.forEach(p => { phaseNameMap[p.id] = p.name })
  const enrichedProjects = projects.map(row => ({
    ...row,
    subStatus: deriveSubStatusServer(row),
    phaseName: phaseNameMap[row.processPhase] || '未知阶段'
  }))

  // ============ 1.3 添加 Cache-Control ============
  res.set('Cache-Control', 'public, max-age=300') // 5分钟公共缓存
  res.json(formatResponse({ records: enrichedProjects, total, pages, page: parseInt(page), pageSize: parseInt(pageSize) }))
})

// ============ 归档列表API（必须在 :id 之前注册，避免 /archived 被 :id 捕获） ============
app.get('/api/projects/archived', (req, res) => {
  const { keyword, page = 1, pageSize = 20 } = req.query
  let sql = 'SELECT * FROM projects WHERE isArchived = 1 AND isDeleted = 0'
  const params = []
  if (keyword) { sql += ' AND name LIKE ?'; params.push(`%${keyword}%`) }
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

// ===== 回收站 API（在 :id 之前注册，避免 "deleted" 被 :id 捕获） =====
app.get('/api/projects/deleted', (req, res) => {
  const sql = 'SELECT * FROM projects WHERE isDeleted = 1 ORDER BY createTime DESC'
  const result = db.exec(sql)
  const projects = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse(projects))
})

app.post('/api/projects/:id/restore', (req, res) => {
  db.run('UPDATE projects SET isDeleted = 0 WHERE projectId = ?', [req.params.id])
  saveDatabase()
  logOperation(req, 'RESTORE', 'PROJECT', req.params.id, '恢复项目')
  res.json(formatResponse(null, '项目已恢复'))
})

app.delete('/api/projects/:id/permanent', (req, res) => {
  const projectResult = db.exec('SELECT name FROM projects WHERE projectId = ?', [req.params.id])
  const projectName = projectResult.length > 0 && projectResult[0].values.length > 0 ? projectResult[0].values[0][0] : req.params.id
  db.run('DELETE FROM project_events WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM attachments WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM daily_logs WHERE projectId = ?', [req.params.id])
  db.run('DELETE FROM projects WHERE projectId = ?', [req.params.id])
  saveDatabase()
  logOperation(req, 'PERMANENT_DELETE', 'PROJECT', req.params.id, `永久删除项目: ${projectName}`)
  res.json(formatResponse(null, '已永久删除'))
})

// ============ 项目边界（红线）API ============
app.get('/api/project-boundaries', (req, res) => {
  const result = db.exec('SELECT * FROM project_boundaries ORDER BY createdAt DESC')
  const data = result.length > 0 ? result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []
  res.json(formatResponse(data))
})

app.post('/api/project-boundaries', (req, res) => {
  const { projectId, geometryJson, fileName, centroidLat, centroidLon, bounds } = req.body
  if (!projectId || !geometryJson) {
    return res.status(400).json(formatResponse(null, '缺少项目ID或红线数据', 400))
  }
  db.run('DELETE FROM project_boundaries WHERE projectId = ?', [projectId])
  const id = `BDY${Date.now()}`
  db.run(
    'INSERT INTO project_boundaries (id, projectId, geometryJson, fileName, centroidLat, centroidLon, bounds) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, projectId, geometryJson, fileName || '', centroidLat || null, centroidLon || null, bounds || '']
  )
  saveDatabase()
  logOperation(req, 'UPLOAD_BOUNDARY', 'PROJECT', projectId, `上传红线: ${fileName || '未知'}`)
  res.json(formatResponse({ id, projectId }, '红线上传成功'))
})

app.delete('/api/project-boundaries/:id', (req, res) => {
  db.run('DELETE FROM project_boundaries WHERE id = ? OR projectId = ?', [req.params.id, req.params.id])
  saveDatabase()
  logOperation(req, 'DELETE_BOUNDARY', 'PROJECT', req.params.id, `删除项目红线`)
  res.json(formatResponse(null, '红线已删除'))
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
  const { processPhase } = req.body

  // 动态校验 processPhase（从字典获取合法值）
  if (processPhase !== undefined) {
    const phases = getProjectPhases()
    const validIds = phases.map(p => p.id)
    if (!validIds.includes(Number(processPhase))) {
      return res.status(400).json({
        error: `processPhase 无效，可选值: ${validIds.join(', ')}`
      })
    }
  }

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
  // 软删除：设置 isDeleted=1，不物理删除数据
  const projectResult = db.exec('SELECT name FROM projects WHERE projectId = ?', [req.params.id])
  const projectName = projectResult.length > 0 && projectResult[0].values.length > 0 ? projectResult[0].values[0][0] : req.params.id

  db.run('UPDATE projects SET isDeleted = 1 WHERE projectId = ?', [req.params.id])
  saveDatabase()
  logOperation(req, 'DELETE', 'PROJECT', req.params.id, `删除项目(软删除): ${projectName}`)
  res.json(formatResponse(null, '已移至回收站'))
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
    logOperation(req, 'UPDATE', 'EVENT', req.params.eventId, `更新事件: ${evt.event}`)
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

app.post('/api/users', async (req, res) => {
  const id = `USR${Date.now()}`
  const { username, password, name, phone, email, role = 'USER', roleName = '普通用户' } = req.body

  const exists = db.exec('SELECT id FROM users WHERE username = ?', [username])
  if (exists.length > 0 && exists[0].values.length > 0) {
    return res.status(400).json(formatResponse(null, '用户名已存在', 400))
  }

  // bcrypt 异步哈希存储
  const hashedPassword = await hashPassword(password)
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

app.put('/api/users/:id', async (req, res) => {
  const { username, password, name, phone, email, role, roleName, status } = req.body
  const fields = []
  const values = []

  if (username) { fields.push('username = ?'); values.push(username) }
  if (password) { fields.push('password = ?'); values.push(await hashPassword(password)) }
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

app.post('/api/users/:id/reset-password', async (req, res) => {
  const currentUser = getCurrentUser(req)
  // 只有管理员可以重置密码
  if (!currentUser || currentUser.role !== 'ADMIN') {
    return res.status(403).json(formatResponse(null, '只有管理员可以重置密码', 403))
  }
  const newPassword = '123456'
  const hashedPassword = await hashPassword(newPassword)
  db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.params.id])
  saveDatabase()
  logOperation(req, 'RESET_PASSWORD', 'USER', req.params.id, '重置用户密码')
  res.json(formatResponse(null, '密码已重置'))
})

// ============ 项目统计API ============
app.get('/api/statistics', (req, res) => {
  const totalResult = db.exec('SELECT COUNT(*) as count FROM projects WHERE isDeleted = 0')
  const total = totalResult.length > 0 ? totalResult[0].values[0][0] : 0
  const normalResult = db.exec('SELECT COUNT(*) as count FROM projects WHERE status = 1 AND isDeleted = 0')
  const normal = normalResult.length > 0 ? normalResult[0].values[0][0] : 0
  const abnormal = total - normal

  // 获取所有项目用于统计
  const allProjectsResult = db.exec('SELECT * FROM projects')
  const allProjects = allProjectsResult.length > 0 ? allProjectsResult[0].values.map(row => {
    const obj = {}
    allProjectsResult[0].columns.forEach((col, i) => obj[col] = row[i])
    return obj
  }) : []

  // 动态构建阶段统计（字典驱动）
  const phases = getProjectPhases()
  const colors = getPhaseColors()
  const phaseStatsMap = {}
  phases.forEach(phase => {
    phaseStatsMap[phase.id] = {
      phaseId: phase.id,
      phaseName: phase.name,
      color: colors[phase.id] || '#9ca3af',
      count: 0,
      subStats: getPhaseSubStatus(phase.id).map(sub => ({
        subId: sub.id,
        subName: sub.name,
        count: 0
      }))
    }
  })

  // 统计各阶段项目数
  allProjects.forEach(p => {
    const phaseId = p.processPhase || 1
    if (phaseStatsMap[phaseId]) {
      phaseStatsMap[phaseId].count++
      const subId = deriveSubStatusServer(p)
      const subEntry = phaseStatsMap[phaseId].subStats.find(s => s.subId === subId)
      if (subEntry) subEntry.count++
    }
  })
  const phaseStats = Object.values(phaseStatsMap)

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

// ============ 字典API ============
// 新接口：支持 groupByType=true 参数（前端字典Store使用）
app.get('/api/dictionaries', (req, res) => {
  const { groupByType, dictType } = req.query
  let sql = "SELECT * FROM dictionaries ORDER BY dict_type, sort_order"
  const params = []

  if (dictType) {
    sql = "SELECT * FROM dictionaries WHERE dict_type = ? ORDER BY sort_order"
    params.push(dictType)
  }

  const result = db.exec(sql, params)
  if (!result.length) {
    return res.json(formatResponse(groupByType === 'true' ? {} : []))
  }

  const items = result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    // 标准化字段名，兼容前端期望的 label/value/sort_order
    return {
      id: obj.id,
      dict_type: obj.dict_type,
      label: obj.item_label,
      value: obj.item_value,
      sort_order: obj.sort_order
    }
  })

  // 读取 type_labels（类型别名）
  let typeLabels = {}
  try {
    const labelResult = db.exec("SELECT * FROM type_labels")
    if (labelResult.length && labelResult[0].values.length) {
      labelResult[0].values.forEach(row => {
        const obj = {}
        labelResult[0].columns.forEach((col, i) => obj[col] = row[i])
        typeLabels[obj.dict_type] = obj.display_name
      })
    }
  } catch { /* type_labels 表可能不存在 */ }

  if (groupByType === 'true') {
    const grouped = {}
    items.forEach(item => {
      if (!grouped[item.dict_type]) grouped[item.dict_type] = []
      grouped[item.dict_type].push(item)
    })
    return res.json({ code: 200, message: 'success', data: grouped, typeLabels })
  }

  res.json(formatResponse(items))
})

app.get('/api/dictionary', (req, res) => {
  const result = db.exec("SELECT * FROM dictionaries ORDER BY dict_type, sort_order")
  if (!result.length) {
    return res.json(formatResponse({}))
  }
  const dict = {}
  result[0].values.forEach(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    if (!dict[obj.dict_type]) dict[obj.dict_type] = []
    dict[obj.dict_type].push({ label: obj.item_label, value: obj.item_value, sortOrder: obj.sort_order })
  })
  res.json(formatResponse(dict))
})

app.post('/api/dictionary/item', (req, res) => {
  const { dictType, label, value } = req.body
  if (!dictType || !label || !value) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  const id = `DICT${Date.now()}${Math.random().toString(36).substr(2, 4)}`
  // 获取当前最大排序号
  const sortResult = db.exec("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM dictionaries WHERE dict_type = ?", [dictType])
  const sortOrder = sortResult.length > 0 ? sortResult[0].values[0][0] : 1
  db.run("INSERT INTO dictionaries (id, dict_type, item_label, item_value, sort_order) VALUES (?, ?, ?, ?, ?)",
    [id, dictType, label, value, sortOrder])
  saveDatabase()
  logOperation(req, 'CREATE', 'DICTIONARY', id, `添加字典项: ${dictType} -> ${label}`)
  res.json(formatResponse({ id, dictType, label, value, sortOrder }, "添加成功"))
})

app.put('/api/dictionary/item', (req, res) => {
  const { dictType, label, value, sortOrder } = req.body
  if (!dictType || !label || !value) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  db.run("UPDATE dictionaries SET item_label = ?, sort_order = ? WHERE dict_type = ? AND item_value = ?",
    [label, sortOrder || 0, dictType, value])
  saveDatabase()
  logOperation(req, 'UPDATE', 'DICTIONARY', value, `更新字典项: ${dictType} -> ${label}`)
  res.json(formatResponse(null, "更新成功"))
})

app.delete('/api/dictionary/item', (req, res) => {
  const { dictType, value } = req.body
  if (!dictType || !value) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  db.run("DELETE FROM dictionaries WHERE dict_type = ? AND item_value = ?", [dictType, value])
  saveDatabase()
  logOperation(req, 'DELETE', 'DICTIONARY', value, `删除字典项: ${dictType} -> ${value}`)
  res.json(formatResponse(null, "删除成功"))
})

app.put('/api/dictionary/sort', (req, res) => {
  const { dictType, items } = req.body
  if (!dictType || !items || !Array.isArray(items)) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  items.forEach((item, idx) => {
    db.run("UPDATE dictionaries SET sort_order = ? WHERE dict_type = ? AND item_value = ?",
      [idx + 1, dictType, item.value])
  })
  saveDatabase()
  res.json(formatResponse(null, "排序已更新"))
})

// ============ 字典 RESTful API（匹配前端 src/api/dictionary.js 的路由） ============
// ⚠️ 路由注册顺序至关重要：固定路径（如 /type-label）必须在参数路径（如 /:dictType）之前注册！

// --- 固定路径路由（先注册，避免被 :dictType 或 :id 捕获） ---

// GET /api/dictionaries/type-label — 获取所有类型显示名称
app.get('/api/dictionaries/type-label', (req, res) => {
  db.run(`CREATE TABLE IF NOT EXISTS type_labels (dict_type TEXT PRIMARY KEY, display_name TEXT NOT NULL)`)
  const result = db.exec("SELECT * FROM type_labels")
  if (!result.length) {
    return res.json(formatResponse({}))
  }
  const labels = {}
  result[0].values.forEach(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    labels[obj.dict_type] = obj.display_name
  })
  res.json(formatResponse(labels))
})

// PUT /api/dictionaries/type-label/:dictType — 更新类型显示名称（存储到 type_labels 表）
app.put('/api/dictionaries/type-label/:dictType', (req, res) => {
  const dictType = req.params.dictType
  const { displayName } = req.body
  if (!dictType || !displayName) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  db.run(`CREATE TABLE IF NOT EXISTS type_labels (dict_type TEXT PRIMARY KEY, display_name TEXT NOT NULL)`)
  db.run("INSERT OR REPLACE INTO type_labels (dict_type, display_name) VALUES (?, ?)", [dictType, displayName])
  saveDatabase()
  res.json(formatResponse(null, "更新成功"))
})

// DELETE /api/dictionaries/type-label/:dictType — 恢复默认类型名称
app.delete('/api/dictionaries/type-label/:dictType', (req, res) => {
  const dictType = req.params.dictType
  db.run(`CREATE TABLE IF NOT EXISTS type_labels (dict_type TEXT PRIMARY KEY, display_name TEXT NOT NULL)`)
  db.run("DELETE FROM type_labels WHERE dict_type = ?", [dictType])
  saveDatabase()
  res.json(formatResponse(null, "已恢复默认名称"))
})

// PUT /api/dictionaries/:dictType/sort — 批量排序（3段路径，比 /:id 更具体）
app.put('/api/dictionaries/:dictType/sort', (req, res) => {
  const { dictType } = req.params
  const { items } = req.body
  if (!dictType || !items || !Array.isArray(items)) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  items.forEach((item, idx) => {
    db.run("UPDATE dictionaries SET sort_order = ? WHERE dict_type = ? AND item_value = ?",
      [idx + 1, dictType, item.value])
  })
  saveDatabase()
  res.json(formatResponse(null, "排序已更新"))
})

// --- 参数路径路由（后注册，避免捕获上面的固定路径） ---

// GET /api/dictionaries/:dictType — 获取指定类型的字典
app.get('/api/dictionaries/:dictType', (req, res) => {
  const dictType = req.params.dictType
  const result = db.exec("SELECT * FROM dictionaries WHERE dict_type = ? ORDER BY sort_order", [dictType])
  if (!result.length) {
    return res.json(formatResponse([]))
  }
  const items = result[0].values.map(row => {
    const obj = {}
    result[0].columns.forEach((col, i) => obj[col] = row[i])
    return {
      id: obj.id,
      dict_type: obj.dict_type,
      label: obj.item_label,
      value: obj.item_value,
      sort_order: obj.sort_order
    }
  })
  res.json(formatResponse(items))
})

// POST /api/dictionaries — 添加字典项（无参数路径冲突）
app.post('/api/dictionaries', (req, res) => {
  const { dictType, label, value } = req.body
  if (!dictType || !label || !value) {
    return res.status(400).json(formatResponse(null, "参数不完整", 400))
  }
  const id = `DICT${Date.now()}${Math.random().toString(36).substr(2, 4)}`
  const sortResult = db.exec("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM dictionaries WHERE dict_type = ?", [dictType])
  const sortOrder = sortResult.length > 0 ? sortResult[0].values[0][0] : 1
  db.run("INSERT INTO dictionaries (id, dict_type, item_label, item_value, sort_order) VALUES (?, ?, ?, ?, ?)",
    [id, dictType, label, value, sortOrder])
  saveDatabase()
  logOperation(req, 'CREATE', 'DICTIONARY', id, `添加字典项: ${dictType} -> ${label}`)
  res.json(formatResponse({ id, dictType, label, value, sortOrder }, "添加成功"))
})

// PUT /api/dictionaries/:id — 更新字典项（2段路径，会在 /:dictType/sort 之后匹配）
app.put('/api/dictionaries/:id', (req, res) => {
  const { id } = req.params
  const { label, value } = req.body
  const result = db.exec("SELECT * FROM dictionaries WHERE id = ?", [id])
  if (!result.length || !result[0].values.length) {
    return res.status(404).json(formatResponse(null, "字典项不存在", 404))
  }
  const item = {}
  result[0].columns.forEach((col, i) => item[col] = result[0].values[0][i])
  const newLabel = label !== undefined ? label : item.item_label
  const newValue = value !== undefined ? value : item.item_value
  db.run("UPDATE dictionaries SET item_label = ?, item_value = ? WHERE id = ?",
    [newLabel, newValue, id])
  saveDatabase()
  logOperation(req, 'UPDATE', 'DICTIONARY', id, `更新字典项: ${item.dict_type} -> ${newLabel}`)
  res.json(formatResponse(null, "更新成功"))
})

// DELETE /api/dictionaries/:id — 删除字典项
app.delete('/api/dictionaries/:id', (req, res) => {
  const { id } = req.params
  const result = db.exec("SELECT * FROM dictionaries WHERE id = ?", [id])
  if (!result.length || !result[0].values.length) {
    return res.status(404).json(formatResponse(null, "字典项不存在", 404))
  }
  const item = {}
  result[0].columns.forEach((col, i) => item[col] = result[0].values[0][i])
  db.run("DELETE FROM dictionaries WHERE id = ?", [id])
  saveDatabase()
  logOperation(req, 'DELETE', 'DICTIONARY', id, `删除字典项: ${item.dict_type} -> ${item.item_label}`)
  res.json(formatResponse(null, "删除成功"))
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

  logOperation(req, 'ARCHIVE', 'PROJECT', req.params.id, `归档项目: ${project.name}`)

  res.json(formatResponse({ canArchive: true, archivedTime, message: '归档成功' }, '归档成功'))
})

app.post('/api/projects/:id/unarchive', (req, res) => {
  // 获取项目名称用于日志
  const projectResult = db.exec('SELECT name FROM projects WHERE projectId = ?', [req.params.id])
  const projectName = projectResult.length > 0 && projectResult[0].values.length > 0 ? projectResult[0].values[0][0] : req.params.id

  db.run('UPDATE projects SET isArchived = 0, archivedTime = NULL WHERE projectId = ?', [req.params.id])
  saveDatabase()

  logOperation(req, 'UNARCHIVE', 'PROJECT', req.params.id, `取消归档项目: ${projectName}`)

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
    // 软删除：设置 isDeleted = 1
    db.run(`UPDATE projects SET isDeleted = 1 WHERE projectId IN (${placeholders})`, projectIds)
    saveDatabase()

    logOperation(req, 'BATCH_DELETE', 'PROJECT', projectIds.join(','), `批量删除项目 ${projectIds.length} 个（软删除）`)
    res.json(formatResponse({ deletedCount: projectIds.length }, `已将 ${projectIds.length} 个项目移至回收站`))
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

    logOperation(req, 'BATCH_EXPORT', 'PROJECT', projectIds.join(','), `批量导出项目 ${projectIds.length} 个`)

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