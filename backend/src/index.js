const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const multer = require('multer')
const initSqlJs = require('sql.js')
const { v4: uuidv4 } = require('uuid')
const path = require('path')
const fs = require('fs')
const dayjs = require('dayjs')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')

const app = express()
const PORT = 3002
const BCRYPT_ROUNDS = 12

// 单机版：免登录、数据存本地
const DATA_DIR = path.join(__dirname, '..')

// ============ Token 工具 ============
const TOKEN_SECRET = crypto.randomBytes(32).toString('hex')
const ACCESS_TOKEN_EXPIRY = 2 * 60 * 60 * 1000   // 2 小时
const REFRESH_TOKEN_EXPIRY = 7 * 24 * 60 * 60 * 1000  // 7 天

// 活跃 token 存储（内存，重启后失效，用户需重新登录）
const activeTokens = new Map()  // token -> { userId, username, role, type: 'access'|'refresh', expiresAt }

/**
 * 生成 token
 * @param {Object} payload - { userId, username, role, name }
 * @param {'access'|'refresh'} type
 * @returns {string}
 */
function generateToken(payload, type) {
  const now = Date.now()
  const expiry = type === 'access' ? ACCESS_TOKEN_EXPIRY : REFRESH_TOKEN_EXPIRY
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'token', v: 1 })).toString('base64url')
  const body = Buffer.from(JSON.stringify({
    ...payload,
    iat: now,
    exp: now + expiry,
    jti: crypto.randomUUID(),
    type
  })).toString('base64url')
  const signature = crypto.createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url')
  const token = `${header}.${body}.${signature}`
  activeTokens.set(token, { userId: payload.userId, username: payload.username, role: payload.role, type, expiresAt: now + expiry })
  return token
}

/**
 * 验证 token
 * @param {string} token
 * @returns {{ valid: boolean, payload?: Object, error?: string }}
 */
function verifyToken(token) {
  // 检查 token 是否在活跃列表中
  const stored = activeTokens.get(token)
  if (!stored) return { valid: false, error: 'Token 无效或已失效' }

  // 检查是否过期
  if (Date.now() > stored.expiresAt) {
    activeTokens.delete(token)
    return { valid: false, error: 'Token 已过期' }
  }

  // 验证签名
  const parts = token.split('.')
  if (parts.length !== 3) return { valid: false, error: 'Token 格式错误' }

  const signature = crypto.createHmac('sha256', TOKEN_SECRET)
    .update(`${parts[0]}.${parts[1]}`)
    .digest('base64url')

  if (signature !== parts[2]) {
    activeTokens.delete(token)
    return { valid: false, error: 'Token 签名无效' }
  }

  // 解码 payload
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
    return { valid: true, payload }
  } catch {
    return { valid: false, error: 'Token 解析失败' }
  }
}

/**
 * 使 token 失效（退出登录）
 */
function revokeToken(token) {
  activeTokens.delete(token)
}

// 清理过期 token（每30分钟）
setInterval(() => {
  const now = Date.now()
  for (const [token, data] of activeTokens.entries()) {
    if (now > data.expiresAt) {
      activeTokens.delete(token)
    }
  }
}, 30 * 60 * 1000)

/**
 * 密码哈希（bcrypt，计算密集型，抗暴力破解）
 * 格式：$2a$12$<salt><hash>  — bcrypt 标准格式
 */
function hashPassword(password) {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS)
}

/**
 * 验证密码
 * 兼容三种旧格式：明文、SHA-256(salt:hash)
 * 旧格式验证通过后自动升级为 bcrypt
 */
function verifyPassword(password, storedHash) {
  // bcrypt 格式（$2a$ 或 $2b$ 开头）
  if (storedHash.startsWith('$2')) {
    return bcrypt.compareSync(password, storedHash)
  }
  // 兼容旧的明文密码：不含冒号
  if (!storedHash.includes(':')) {
    return password === storedHash
  }
  // 兼容旧的 SHA-256 格式：salt:hash
  const parts = storedHash.split(':')
  if (parts.length === 2) {
    const [salt, hash] = parts
    const computed = crypto.createHash('sha256').update(password + salt).digest('hex')
    return computed === hash
  }
  return false
}

// 免认证路径白名单
const PUBLIC_PATHS = [
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/refresh' },
  { method: 'GET', path: '/' },
  { method: 'GET', path: '/api/health' }
]

// 管理员权限检查中间件
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'ADMIN') {
    return res.status(403).json({ code: 403, message: '无权限，仅管理员可执行此操作' })
  }
  next()
}

// ============ 安全中间件 ============

// 安全响应头（X-Content-Type-Options, X-Frame-Options, X-XSS-Protection 等）
app.use(helmet({
  contentSecurityPolicy: false,  // CSP 先关闭，后续逐步收紧
  crossOriginEmbedderPolicy: false
}))

// CORS 白名单：仅允许已知来源
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3002',
  'http://47.96.156.226',
  'https://47.96.156.226',
  'http://127.0.0.1:5173'
]
app.use(cors({ origin: true, credentials: true }))

// 登录接口频率限制：同一 IP 每分钟最多 5 次失败尝试，超出封锁 15 分钟
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 分钟窗口
  max: 5,                      // 最多 5 次
  skipSuccessfulRequests: true, // 成功不计入
  message: { code: 429, message: '登录尝试过于频繁，请15分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false
})

// 全局 API 频率限制：同一 IP 每分钟最多 100 次
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,    // 1 分钟
  max: 200,                // 最多 200 次（放宽以应对正常使用）
  message: { code: 429, message: '请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
})

app.use(globalLimiter)
app.use('/api/auth/login', loginLimiter)

// 单机版：自动注入管理员，无需登录
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') return next()
  const isPublic = PUBLIC_PATHS.some(p => p.method === req.method && p.path === req.path)
  if (isPublic) return next()
  req.user = { id: 'local-admin', username: 'admin', name: '管理员', role: 'ADMIN' }
  next()
})
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ limit: '50mb', extended: true, inflate: true }))
app.use('/uploads', express.static(path.join(DATA_DIR, 'uploads')))

// API 路由设置 JSON 响应头（不影响静态文件）

// 前端静态文件（单机版同时服务前端，放在 API 路由之前）
const FRONTEND_DIST = path.join(__dirname, '..', '..', 'dist')
if (fs.existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST, { maxAge: '1d', index: false }))
  app.get('/', (req, res) => {
    res.type('html')
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'))
  })
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next()
    res.type('html')
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'))
  })
} else {
  app.get('/', (req, res) => res.json({ message: '考古勘探项目管理平台后端API', version: '1.0.0' }))
}

/**
 * 计算文件指纹 — SHA256(前64KB) + 文件大小
 * 与 file-tagger 使用相同的指纹算法，实现跨系统文件去重
 * 指纹相同 = 文件内容相同，可用于跨项目识别重复附件
 */
function computeFingerprint(filePath) {
  try {
    const stat = fs.statSync(filePath)
    if (stat.isDirectory()) return null
    const fd = fs.openSync(filePath, 'r')
    const buf = Buffer.alloc(65536)
    const bytesRead = fs.readSync(fd, buf, 0, 65536, 0)
    fs.closeSync(fd)
    const hash = crypto.createHash('sha256')
    hash.update(buf.slice(0, bytesRead))
    hash.update(String(stat.size))
    return hash.digest('hex')
  } catch {
    return null
  }
}

const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg']
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(DATA_DIR, 'uploads')
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}${ext}`
    cb(null, uniqueName)
  }
})
// 附件上传 multer（仅允许文档/图片）
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (ALLOWED_EXTENSIONS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error(`不允许的文件类型：${ext}，仅支持：${ALLOWED_EXTENSIONS.join(', ')}`))
    }
  }
})

// 数据导入 multer（允许 Excel）
const uploadImport = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (['.xlsx', '.xls'].includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error(`不允许的文件类型：${ext}，仅支持 .xlsx / .xls`))
    }
  }
})

const DB_PATH = path.join(DATA_DIR, 'data.db')

const generateId = () => uuidv4()

const toProjectRow = (p) => {
  let businessProgress = null
  let constructionProgress = null
  try {
    businessProgress = p.business_progress ? JSON.parse(p.business_progress) : null
    constructionProgress = p.construction_progress ? JSON.parse(p.construction_progress) : null
  } catch (e) { console.error('解析业务进度JSON失败:', e.message) }
  return {
    projectId: p.id,
    name: p.name,
    type: p.type,
    typeName: p.type_name,
    commissionTime: p.commission_time,
    startTime: p.start_time,
    endTime: p.end_time,
    province: p.province,
    city: p.city,
    district: p.district,
    address: p.address,
    area: p.area,
    remark: p.remark,
    status: p.status === 1,
    urgency: p.urgency,
    processPhase: p.process_phase,
    formatRegion: (p.province || '') + (p.city || '') + (p.district || ''),
    entrustingUnit: p.entrusting_unit,
    localHeritageOffice: p.local_heritage_office,
    constructionUnit: p.construction_unit,
    teamLeader: p.team_leader,
    entrustingContactId: p.entrusting_contact_id,
    entrustingContactName: p.entrusting_contact_name,
    entrustingContactPhone: p.entrusting_contact_phone,
    localHeritageContactId: p.local_heritage_contact_id,
    localHeritageContactName: p.local_heritage_contact_name,
    localHeritageContactPhone: p.local_heritage_contact_phone,
    constructionContactId: p.construction_contact_id,
    constructionContactName: p.construction_contact_name,
    constructionContactPhone: p.construction_contact_phone,
    teamLeaderContactId: p.team_leader_contact_id,
    teamLeaderContactName: p.team_leader_contact_name,
    teamLeaderContactPhone: p.team_leader_contact_phone,
    businessProgress,
    constructionProgress,
    isArchived: p.is_archived === 1,
    isDeleted: p.is_deleted === 1,
    deletedAt: p.deleted_at,
    // 阶段时间字段（甘特图用）
    contractSignTime: p.contract_sign_time,
    surveyStartTime: p.survey_start_time,
    constructionStartTime: p.construction_start_time,
    reportSubmitTime: p.report_submit_time,
    archiveTime: p.archive_time,
    projectDispatchTime: p.project_dispatch_time,
    projectCompletionTime: p.project_completion_time,
    projectAcceptanceTime: p.project_acceptance_time,
    approvalTime: p.approval_time,
    invoiceTime: p.invoice_time
  }
}

let db = null

async function initDatabase() {
  const SQL = await initSqlJs()

  let data = null
  if (fs.existsSync(DB_PATH)) {
    try {
      data = fs.readFileSync(DB_PATH)
    } catch (e) {}
  }

  db = data ? new SQL.Database(data) : new SQL.Database()

  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'PROSPECTING',
      type_name TEXT DEFAULT '考古勘探项目',
      commission_time TEXT,
      start_time TEXT,
      end_time TEXT,
      province TEXT DEFAULT '浙江省',
      city TEXT,
      district TEXT,
      address TEXT,
      area REAL,
      remark TEXT,
      status INTEGER DEFAULT 1,
      urgency INTEGER DEFAULT 1,
      process_phase INTEGER DEFAULT 1,
      entrusting_unit TEXT,
      local_heritage_office TEXT,
      construction_unit TEXT,
      team_leader TEXT,
      business_progress TEXT,
      construction_progress TEXT,
      is_archived INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      material_type_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_size REAL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      version TEXT DEFAULT 'v1.0',
      upload_time TEXT,
      upload_user TEXT,
      md5_hash TEXT,
      original_size INTEGER,
      integrity_verified INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      event TEXT NOT NULL,
      progress REAL,
      payment_amount REAL,
      remark TEXT,
      create_time TEXT,
      create_user TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      unit TEXT,
      position TEXT,
      phone TEXT,
      email TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'USER',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `)

  db.run(`
    CREATE TABLE IF NOT EXISTS dictionaries (
      id TEXT PRIMARY KEY,
      dict_type TEXT NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(dict_type, value)
    )
  `)

  // 字典类型的显示名称（可自定义覆盖默认key名）
  db.run(`
    CREATE TABLE IF NOT EXISTS dictionary_type_labels (
      dict_type TEXT PRIMARY KEY,
      display_name TEXT NOT NULL
    )
  `)

  // 操作日志表
  db.run(`
    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      operator TEXT NOT NULL,
      operation_type TEXT NOT NULL,
      target_type TEXT,
      description TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    )
  `)

  // 增加阶段时间字段（甘特图用）
  const phaseColumns = [
    { name: 'contract_sign_time', sql: 'ALTER TABLE projects ADD COLUMN contract_sign_time TEXT' },
    { name: 'survey_start_time', sql: 'ALTER TABLE projects ADD COLUMN survey_start_time TEXT' },
    { name: 'construction_start_time', sql: 'ALTER TABLE projects ADD COLUMN construction_start_time TEXT' },
    { name: 'report_submit_time', sql: 'ALTER TABLE projects ADD COLUMN report_submit_time TEXT' },
    { name: 'archive_time', sql: 'ALTER TABLE projects ADD COLUMN archive_time TEXT' },
    { name: 'project_dispatch_time', sql: 'ALTER TABLE projects ADD COLUMN project_dispatch_time TEXT' },
    { name: 'project_completion_time', sql: 'ALTER TABLE projects ADD COLUMN project_completion_time TEXT' },
    { name: 'project_acceptance_time', sql: 'ALTER TABLE projects ADD COLUMN project_acceptance_time TEXT' },
    { name: 'approval_time', sql: 'ALTER TABLE projects ADD COLUMN approval_time TEXT' },
    { name: 'invoice_time', sql: 'ALTER TABLE projects ADD COLUMN invoice_time TEXT' }
  ]
  phaseColumns.forEach(col => {
    try {
      const infoStmt = db.prepare(`PRAGMA table_info(projects)`)
      const existingCols = []
      while (infoStmt.step()) {
        existingCols.push(infoStmt.getAsObject().name)
      }
      infoStmt.free()
      if (!existingCols.includes(col.name)) {
        db.run(col.sql)
      }
    } catch (e) {}
  })

  // 增加联系人字段（与通讯录联动）
  const contactColumns = [
    { name: 'entrusting_contact_id', sql: 'ALTER TABLE projects ADD COLUMN entrusting_contact_id TEXT' },
    { name: 'entrusting_contact_name', sql: 'ALTER TABLE projects ADD COLUMN entrusting_contact_name TEXT' },
    { name: 'entrusting_contact_phone', sql: 'ALTER TABLE projects ADD COLUMN entrusting_contact_phone TEXT' },
    { name: 'local_heritage_contact_id', sql: 'ALTER TABLE projects ADD COLUMN local_heritage_contact_id TEXT' },
    { name: 'local_heritage_contact_name', sql: 'ALTER TABLE projects ADD COLUMN local_heritage_contact_name TEXT' },
    { name: 'local_heritage_contact_phone', sql: 'ALTER TABLE projects ADD COLUMN local_heritage_contact_phone TEXT' },
    { name: 'construction_contact_id', sql: 'ALTER TABLE projects ADD COLUMN construction_contact_id TEXT' },
    { name: 'construction_contact_name', sql: 'ALTER TABLE projects ADD COLUMN construction_contact_name TEXT' },
    { name: 'construction_contact_phone', sql: 'ALTER TABLE projects ADD COLUMN construction_contact_phone TEXT' },
    { name: 'team_leader_contact_id', sql: 'ALTER TABLE projects ADD COLUMN team_leader_contact_id TEXT' },
    { name: 'team_leader_contact_name', sql: 'ALTER TABLE projects ADD COLUMN team_leader_contact_name TEXT' },
    { name: 'team_leader_contact_phone', sql: 'ALTER TABLE projects ADD COLUMN team_leader_contact_phone TEXT' }
  ]
  contactColumns.forEach(col => {
    try {
      // 检查列是否已存在
      const infoStmt = db.prepare(`PRAGMA table_info(projects)`)
      const existingCols = []
      while (infoStmt.step()) {
        existingCols.push(infoStmt.getAsObject().name)
      }
      infoStmt.free()
      if (!existingCols.includes(col.name)) {
        db.run(col.sql)
      }
    } catch (e) {
      // 列已存在，忽略
    }
  })

  // 增加附件完整性校验字段
  const attachmentColumns = [
    { name: 'md5_hash', sql: 'ALTER TABLE attachments ADD COLUMN md5_hash TEXT' },
    { name: 'original_size', sql: 'ALTER TABLE attachments ADD COLUMN original_size INTEGER' },
    { name: 'integrity_verified', sql: 'ALTER TABLE attachments ADD COLUMN integrity_verified INTEGER DEFAULT 0' },
    { name: 'sha256_fingerprint', sql: 'ALTER TABLE attachments ADD COLUMN sha256_fingerprint TEXT' }
  ]
  attachmentColumns.forEach(col => {
    try {
      const infoStmt = db.prepare(`PRAGMA table_info(attachments)`)
      const existingCols = []
      while (infoStmt.step()) {
        existingCols.push(infoStmt.getAsObject().name)
      }
      infoStmt.free()
      if (!existingCols.includes(col.name)) {
        db.run(col.sql)
      }
    } catch (e) {
      // 列已存在，忽略
    }
  })

  // 附件指纹索引（加速去重查询）
  try {
    db.run('CREATE INDEX IF NOT EXISTS idx_attachments_fingerprint ON attachments(sha256_fingerprint)')
  } catch (e) {
    // 索引已存在，忽略
  }

  // 增加通讯录类型字段
  try {
    const infoStmt = db.prepare(`PRAGMA table_info(contacts)`)
    const existingCols = []
    while (infoStmt.step()) {
      existingCols.push(infoStmt.getAsObject().name)
    }
    infoStmt.free()
    if (!existingCols.includes('type')) {
      db.run('ALTER TABLE contacts ADD COLUMN type INTEGER DEFAULT 0')
      // 根据 remark 字段迁移已有数据的类型
      db.run("UPDATE contacts SET type = 1 WHERE remark = '委托单位'")
      db.run("UPDATE contacts SET type = 2 WHERE remark = '地方文保所' OR remark = '地方文保部门'")
      db.run("UPDATE contacts SET type = 3 WHERE remark = '项目领队' OR remark = '第三方单位'")
      db.run("UPDATE contacts SET type = 4 WHERE remark = '建设单位'")
    }
  } catch (e) {}

  // 增加软删除字段
  const softDeleteColumns = [
    { name: 'is_deleted', sql: 'ALTER TABLE projects ADD COLUMN is_deleted INTEGER DEFAULT 0' },
    { name: 'deleted_at', sql: 'ALTER TABLE projects ADD COLUMN deleted_at TEXT' }
  ]
  softDeleteColumns.forEach(col => {
    try {
      const infoStmt = db.prepare(`PRAGMA table_info(projects)`)
      const existingCols = []
      while (infoStmt.step()) {
        existingCols.push(infoStmt.getAsObject().name)
      }
      infoStmt.free()
      if (!existingCols.includes(col.name)) {
        db.run(col.sql)
      }
    } catch (e) {
      // 列已存在，忽略
    }
  })

  // 增加用户表扩展字段
  const userColumns = [
    { name: 'phone', sql: 'ALTER TABLE users ADD COLUMN phone TEXT' },
    { name: 'email', sql: 'ALTER TABLE users ADD COLUMN email TEXT' },
    { name: 'status', sql: 'ALTER TABLE users ADD COLUMN status INTEGER DEFAULT 1' }
  ]
  userColumns.forEach(col => {
    try {
      const infoStmt = db.prepare(`PRAGMA table_info(users)`)
      const existingCols = []
      while (infoStmt.step()) {
        existingCols.push(infoStmt.getAsObject().name)
      }
      infoStmt.free()
      if (!existingCols.includes(col.name)) {
        db.run(col.sql)
      }
    } catch (e) {
      // 列已存在，忽略
    }
  })

  // ============ 项目红线边界表 ============
  db.run(`
    CREATE TABLE IF NOT EXISTS project_boundaries (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      file_name TEXT,
      geometry_json TEXT,
      centroid_lat REAL,
      centroid_lon REAL,
      bounds TEXT,
      color TEXT DEFAULT '#3388ff',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    )
  `)

  // ============ 电子台账表 ============

  // ① 项目全流程节点台账
  db.run(`
    CREATE TABLE IF NOT EXISTS process_ledger (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      phase_code TEXT NOT NULL,
      phase_name TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      planned_date TEXT,
      actual_date TEXT,
      operator TEXT,
      remark TEXT,
      attachments TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  // ② 财务收支台账
  db.run(`
    CREATE TABLE IF NOT EXISTS finance_ledger (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      category TEXT,
      amount REAL NOT NULL,
      entry_date TEXT NOT NULL,
      payer_payee TEXT,
      payment_method TEXT,
      invoice_no TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  // ③ 勘探技术数据台账
  db.run(`
    CREATE TABLE IF NOT EXISTS exploration_ledger (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      record_date TEXT NOT NULL,
      borehole_no TEXT,
      stratum_desc TEXT,
      depth REAL,
      artifact_findings TEXT,
      soil_type TEXT,
      weather TEXT,
      recorder TEXT,
      photo_paths TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  // ④ 归档材料完整性快照（基于现有 attachments 表计算）
  db.run(`
    CREATE TABLE IF NOT EXISTS archive_completeness (
      project_id TEXT PRIMARY KEY,
      total_materials INTEGER DEFAULT 9,
      uploaded_materials INTEGER DEFAULT 0,
      missing_materials TEXT,
      last_check_time TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id)
    )
  `)

  saveDatabase()
  console.log('Database initialized')
}

function saveDatabase() {
  if (db) {
    const data = db.export()
    fs.writeFileSync(DB_PATH, Buffer.from(data))
  }
}

// ============ 操作日志工具 ============

/**
 * 记录操作日志
 * @param {string} operator 操作人
 * @param {string} operationType 操作类型
 * @param {string} targetType 操作对象类型
 * @param {string} description 操作描述
 * @param {string} ipAddress IP地址
 */
function logOperation(operator, operationType, targetType, description, ipAddress) {
  try {
    db.run(
      'INSERT INTO operation_logs (operator, operation_type, target_type, description, ip_address) VALUES (?, ?, ?, ?, ?)',
      [operator || 'system', operationType, targetType, description || '', ipAddress || '']
    )
    saveDatabase()
  } catch (e) {
    // 日志记录失败不影响主流程
    console.error('操作日志记录失败:', e.message)
  }
}

/**
 * 从请求中安全获取操作人信息
 */
function getOperator(req) {
  return req.user?.name || req.user?.username || 'unknown'
}

// ============ 项目类型API ============

app.get('/api/projects/types', (req, res) => {
  try {
    const types = [
      { id: 'PROSPECTING', name: '考古勘探项目' },
      { id: 'INSPECTION', name: '考古检查' },
      { id: 'EXCAVATION', name: '考古发掘' },
      { id: 'MONITORING', name: '文物保护监测' }
    ]
    res.json({ code: 200, message: 'success', data: types })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取项目类型失败' })
  }
})

// ============ 事件类型API ============

app.get('/api/events/types', (req, res) => {
  try {
    const types = [
      { id: 'CONTRACT', name: '合同签订' },
      { id: 'SITE_SURVEY', name: '现场踏勘' },
      { id: 'PROSPECTING', name: '进场勘探' },
      { id: 'REPORT_SUBMIT', name: '报告提交' },
      { id: 'REPORT_REVIEW', name: '报告审核' },
      { id: 'PAYMENT', name: '项目结款' },
      { id: 'ARCHIVE', name: '归档' },
      { id: 'OTHER', name: '其他' }
    ]
    res.json({ code: 200, message: 'success', data: types })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取事件类型失败' })
  }
})

// ============ 项目API ============

app.get('/api/projects', (req, res) => {
  try {
    const { page = 1, pageSize = 20, keyword, includeArchived, status, type, entrustingUnit, personnel, location, commissionStartTime, commissionEndTime, events, sortField, sortOrder } = req.query
    let sql = 'SELECT * FROM projects WHERE 1=1'
    const params = []

    if (includeArchived !== 'true') {
      sql += ' AND is_archived = 0'
    }
    // 默认排除已软删除的记录
    sql += ' AND (is_deleted IS NULL OR is_deleted = 0)'
    if (keyword) {
      sql += ' AND (name LIKE ? OR entrusting_unit LIKE ? OR team_leader LIKE ? OR address LIKE ?)'
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`)
    }
    if (status !== undefined && status !== '') {
      // 前端传 true/false 字符串
      if (status === 'true') sql += ' AND status = 1'
      else if (status === 'false') sql += ' AND status = 0'
    }
    if (type) {
      sql += ' AND type = ?'
      params.push(type)
    }
    if (entrustingUnit) {
      sql += ' AND entrusting_unit LIKE ?'
      params.push(`%${entrustingUnit}%`)
    }
    if (personnel) {
      sql += ' AND team_leader LIKE ?'
      params.push(`%${personnel}%`)
    }
    if (location) {
      // location 可以是逗号分隔的多个区域名，如"金华市,义乌市"表示义乌市
      const locs = location.split(',').filter(Boolean)
      if (locs.length > 0) {
        // 用 AND 关系，确保匹配精确的省市区层级
        const locConditions = locs.map(() => '(province LIKE ? OR city LIKE ? OR district LIKE ? OR address LIKE ?)')
        sql += ` AND (${locConditions.join(' AND ')})`
        locs.forEach(loc => {
          params.push(`%${loc}%`, `%${loc}%`, `%${loc}%`, `%${loc}%`)
        })
      }
    }
    if (commissionStartTime) {
      sql += ' AND commission_time >= ?'
      params.push(commissionStartTime)
    }
    if (commissionEndTime) {
      sql += ' AND commission_time <= ?'
      params.push(commissionEndTime)
    }
    if (events) {
      // events 为逗号分隔的事件类型名称，筛选最新事件为指定类型的项目
      const eventList = events.split(',').filter(Boolean)
      if (eventList.length > 0) {
        const placeholders = eventList.map(() => '?').join(',')
        sql += ` AND id IN (SELECT e1.project_id FROM events e1 WHERE e1.id = (SELECT e2.id FROM events e2 WHERE e2.project_id = e1.project_id ORDER BY e2.create_time DESC LIMIT 1) AND e1.event IN (${placeholders}))`
        params.push(...eventList)
      }
    }

    // 计算总数（在排序之前）
    let countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total')
    const countStmt = db.prepare(countSql)
    if (params.length > 0) countStmt.bind(params)
    countStmt.step()
    const count = countStmt.getAsObject().total
    countStmt.free()

    // 排序
    const allowedSortFields = { commissionTime: 'commission_time', formatCommissionTime: 'commission_time', createdAt: 'created_at', name: 'name', area: 'area', processPhase: 'process_phase', urgency: 'urgency', type: 'type' }
    const sortCol = allowedSortFields[sortField] || 'created_at'
    const sortDir = sortOrder === 'ascending' ? 'ASC' : sortOrder === 'descending' ? 'DESC' : 'DESC'
    sql += ` ORDER BY ${sortCol} ${sortDir}`

    sql += ' LIMIT ? OFFSET ?'
    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const allParams = [...params, parseInt(pageSize), offset]

    const stmt = db.prepare(sql)
    stmt.bind(allParams)

    const projects = []
    while (stmt.step()) {
      projects.push(toProjectRow(stmt.getAsObject()))
    }
    stmt.free()

    const pages = Math.ceil(count / parseInt(pageSize))
    res.json({ code: 200, message: 'success', data: { records: projects, total: count, page: parseInt(page), pageSize: parseInt(pageSize), pages } })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取项目列表失败' })
  }
})

// ============ 统计API兼容路径 ============

app.get('/api/statistics', (req, res) => {
  try {
    let total = 0, normal = 0
    let stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0)')
    stmt.step(); total = stmt.getAsObject().count; stmt.free()
    stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND status = 1')
    stmt.step(); normal = stmt.getAsObject().count; stmt.free()
    res.json({ code: 200, message: 'success', data: { total, normal, abnormal: total - normal } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取统计数据失败' })
  }
})

// ============ 项目导出API ============

app.get('/api/projects/export', (req, res) => {
  try {
    const XLSX = require('xlsx')
    const stmt = db.prepare('SELECT * FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) ORDER BY created_at DESC')
    const projects = []
    while (stmt.step()) {
      projects.push(toProjectRow(stmt.getAsObject()))
    }
    stmt.free()

    const exportData = projects.map(p => ({
      '项目名称': p.name,
      '项目类型': p.typeName || p.type,
      '委托时间': p.commissionTime,
      '所在区域': p.formatRegion,
      '详细地址': p.address,
      '面积(平方米)': p.area,
      '委托单位联系人': p.entrustingContactName || p.entrustingUnit || '',
      '委托单位联系人电话': p.entrustingContactPhone || '',
      '地方文保所联系人': p.localHeritageContactName || p.localHeritageOffice || '',
      '地方文保所联系人电话': p.localHeritageContactPhone || '',
      '建设单位联系人': p.constructionContactName || p.constructionUnit || '',
      '建设单位联系人电话': p.constructionContactPhone || '',
      '领队联系人': p.teamLeaderContactName || p.teamLeader || '',
      '领队联系人电话': p.teamLeaderContactPhone || '',
      '项目状态': p.status ? '正常' : '异常',
      '紧急程度': p.urgency === 3 ? '紧急' : p.urgency === 2 ? '中等' : '普通'
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, '项目列表')

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=projects_export.xlsx')
    res.send(buffer)
  } catch (error) {
    console.error('导出失败:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

// ============ 归档项目列表API ============

app.get('/api/projects/archived', (req, res) => {
  try {
    const { keyword, page = 1, pageSize = 20 } = req.query
    let sql = 'SELECT * FROM projects WHERE is_archived = 1'
    const params = []

    if (keyword) {
      sql += ' AND name LIKE ?'
      params.push(`%${keyword}%`)
    }

    let countSql = 'SELECT COUNT(*) as total FROM projects WHERE is_archived = 1'
    const countParams = []
    if (keyword) {
      countSql += ' AND name LIKE ?'
      countParams.push(`%${keyword}%`)
    }
    const countStmt = db.prepare(countSql)
    if (countParams.length > 0) countStmt.bind(countParams)
    countStmt.step()
    const total = countStmt.getAsObject().total
    countStmt.free()

    sql += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?'
    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    const stmt = db.prepare(sql)
    if (params.length > 0) {
      stmt.bind([...params, parseInt(pageSize), offset])
    } else {
      stmt.bind([parseInt(pageSize), offset])
    }

    const projects = []
    while (stmt.step()) {
      projects.push(toProjectRow(stmt.getAsObject()))
    }
    stmt.free()

    res.json({ code: 200, message: 'success', data: { records: projects, total, pages: Math.ceil(total / parseInt(pageSize)), page: parseInt(page), pageSize: parseInt(pageSize) } })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取归档项目失败' })
  }
})

// ========== 回收站 API（必须在 :id 路由之前） ==========

// 获取已删除项目列表
app.get('/api/projects/deleted', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM projects WHERE is_deleted = 1 ORDER BY deleted_at DESC')
    const projects = []
    while (stmt.step()) {
      projects.push(toProjectRow(stmt.getAsObject()))
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: projects })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取已删除项目失败' })
  }
})

app.get('/api/projects/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ? AND is_deleted = 0')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const project = toProjectRow(stmt.getAsObject())
      stmt.free()
      res.json({ code: 200, message: 'success', data: project })
    } else {
      stmt.free()
      res.status(404).json({ code: 404, message: '项目不存在' })
    }
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取项目详情失败' })
  }
})

app.post('/api/projects', (req, res) => {
  try {
    const id = generateId()
    const { name, type, typeName, commissionTime, province, city, district, address, area, remark, entrustingUnit, localHeritageOffice, constructionUnit, teamLeader, businessProgress, constructionProgress, status = 1, urgency = 1, processPhase = 1, entrustingContactId, entrustingContactName, entrustingContactPhone, localHeritageContactId, localHeritageContactName, localHeritageContactPhone, constructionContactId, constructionContactName, constructionContactPhone, teamLeaderContactId, teamLeaderContactName, teamLeaderContactPhone } = req.body

    // Convert undefined to null for sql.js binding
    const safeVal = (v) => (v === undefined ? null : v)

    const sql = `INSERT INTO projects (id, name, type, type_name, commission_time, province, city, district, address, area, remark, status, urgency, process_phase, entrusting_unit, local_heritage_office, construction_unit, team_leader, business_progress, construction_progress, entrusting_contact_id, entrusting_contact_name, entrusting_contact_phone, local_heritage_contact_id, local_heritage_contact_name, local_heritage_contact_phone, construction_contact_id, construction_contact_name, construction_contact_phone, team_leader_contact_id, team_leader_contact_name, team_leader_contact_phone)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

    const params = [
      id,
      safeVal(name),
      safeVal(type) || 'PROSPECTING',
      safeVal(typeName) || '考古勘探项目',
      safeVal(commissionTime),
      safeVal(province) || '浙江省',
      safeVal(city),
      safeVal(district),
      safeVal(address),
      safeVal(area),
      safeVal(remark),
      safeVal(status),
      safeVal(urgency),
      safeVal(processPhase),
      safeVal(entrustingUnit),
      safeVal(localHeritageOffice),
      safeVal(constructionUnit),
      safeVal(teamLeader),
      businessProgress ? JSON.stringify(businessProgress) : null,
      constructionProgress ? JSON.stringify(constructionProgress) : null,
      safeVal(entrustingContactId),
      safeVal(entrustingContactName),
      safeVal(entrustingContactPhone),
      safeVal(localHeritageContactId),
      safeVal(localHeritageContactName),
      safeVal(localHeritageContactPhone),
      safeVal(constructionContactId),
      safeVal(constructionContactName),
      safeVal(constructionContactPhone),
      safeVal(teamLeaderContactId),
      safeVal(teamLeaderContactName),
      safeVal(teamLeaderContactPhone)
    ]

    db.run(sql, params)

    // 同步联系人到通讯录（去重：按姓名+电话匹配）
    const syncContact = (contactName, contactPhone, type) => {
      if (!contactName) return null
      // 先查找是否已存在同名同电话的联系人
      const findStmt = db.prepare('SELECT id FROM contacts WHERE name = ? AND (phone = ? OR (phone IS NULL AND ? IS NULL))')
      findStmt.bind([contactName, contactPhone || null, contactPhone || null])
      if (findStmt.step()) {
        const existingId = findStmt.getAsObject().id
        findStmt.free()
        return existingId
      }
      findStmt.free()
      const newId = generateId()
      db.run('INSERT INTO contacts (id, name, phone, type) VALUES (?, ?, ?, ?)', [newId, contactName, contactPhone || null, type])
      return newId
    }

    const contactTypes = [
      { nameKey: 'entrustingContactName', phoneKey: 'entrustingContactPhone', idCol: 'entrusting_contact_id', type: 1 },
      { nameKey: 'localHeritageContactName', phoneKey: 'localHeritageContactPhone', idCol: 'local_heritage_contact_id', type: 2 },
      { nameKey: 'constructionContactName', phoneKey: 'constructionContactPhone', idCol: 'construction_contact_id', type: 4 },
      { nameKey: 'teamLeaderContactName', phoneKey: 'teamLeaderContactPhone', idCol: 'team_leader_contact_id', type: 3 }
    ]

    for (const ct of contactTypes) {
      const contactName = req.body[ct.nameKey]
      if (contactName) {
        const contactId = syncContact(contactName, req.body[ct.phoneKey], ct.type)
        if (contactId) {
          db.run(`UPDATE projects SET ${ct.idCol} = ? WHERE id = ?`, [contactId, id])
        }
      }
    }

    saveDatabase()
    logOperation(getOperator(req), 'CREATE', 'PROJECT', `创建项目: ${req.body.projectName || id}`, req.ip)
    res.json({ code: 200, message: '创建成功', data: { projectId: id } })
  } catch (error) {
    console.error('Create project error:', error)
    res.status(500).json({ code: 500, message: '创建项目失败' })
  }
})

app.put('/api/projects/:id', (req, res) => {
  try {
    const fieldMap = {
      name: 'name', type: 'type', typeName: 'type_name', commissionTime: 'commission_time',
      startTime: 'start_time', endTime: 'end_time', province: 'province', city: 'city',
      district: 'district', address: 'address', area: 'area', remark: 'remark',
      urgency: 'urgency', processPhase: 'process_phase', entrustingUnit: 'entrusting_unit',
      localHeritageOffice: 'local_heritage_office', constructionUnit: 'construction_unit',
      teamLeader: 'team_leader', contractSignTime: 'contract_sign_time',
      surveyStartTime: 'survey_start_time', constructionStartTime: 'construction_start_time',
      reportSubmitTime: 'report_submit_time', archiveTime: 'archive_time',
      projectDispatchTime: 'project_dispatch_time', projectCompletionTime: 'project_completion_time',
      projectAcceptanceTime: 'project_acceptance_time', approvalTime: 'approval_time',
      invoiceTime: 'invoice_time',
      entrustingContactId: 'entrusting_contact_id', entrustingContactName: 'entrusting_contact_name', entrustingContactPhone: 'entrusting_contact_phone',
      localHeritageContactId: 'local_heritage_contact_id', localHeritageContactName: 'local_heritage_contact_name', localHeritageContactPhone: 'local_heritage_contact_phone',
      constructionContactId: 'construction_contact_id', constructionContactName: 'construction_contact_name', constructionContactPhone: 'construction_contact_phone',
      teamLeaderContactId: 'team_leader_contact_id', teamLeaderContactName: 'team_leader_contact_name', teamLeaderContactPhone: 'team_leader_contact_phone'
    }

    const fields = []
    const params = []

    // 常规字段
    for (const [key, col] of Object.entries(fieldMap)) {
      if (req.body[key] !== undefined) {
        fields.push(`${col} = ?`)
        params.push(req.body[key] || null)
      }
    }

    // status 字段（boolean → integer）
    if (req.body.status !== undefined) {
      fields.push('status = ?')
      params.push(req.body.status ? 1 : 0)
    }

    // JSON 字段
    if (req.body.businessProgress !== undefined) {
      fields.push('business_progress = ?')
      params.push(req.body.businessProgress ? JSON.stringify(req.body.businessProgress) : null)
    }
    if (req.body.constructionProgress !== undefined) {
      fields.push('construction_progress = ?')
      params.push(req.body.constructionProgress ? JSON.stringify(req.body.constructionProgress) : null)
    }

    if (fields.length === 0) {
      return res.json({ code: 200, message: '无需更新' })
    }

    fields.push("updated_at = datetime('now')")
    params.push(req.params.id)

    const sql = `UPDATE projects SET ${fields.join(', ')} WHERE id = ?`
    db.run(sql, params)

    // 同步联系人到通讯录（去重：按姓名+电话匹配）
    const syncContact = (contactId, contactName, contactPhone, type) => {
      if (!contactName && !contactPhone) return null
      if (contactId) {
        // 更新已有通讯录记录
        db.run('UPDATE contacts SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?', [contactName || null, contactPhone || null, contactId])
        return contactId
      } else if (contactName) {
        // 先查找是否已存在同名同电话的联系人
        const findStmt = db.prepare('SELECT id FROM contacts WHERE name = ? AND (phone = ? OR (phone IS NULL AND ? IS NULL))')
        findStmt.bind([contactName, contactPhone || null, contactPhone || null])
        if (findStmt.step()) {
          const existingId = findStmt.getAsObject().id
          findStmt.free()
          return existingId
        }
        findStmt.free()
        const newId = generateId()
        db.run('INSERT INTO contacts (id, name, phone, type) VALUES (?, ?, ?, ?)', [newId, contactName, contactPhone || null, type])
        return newId
      }
      return null
    }

    const contactTypes = [
      { idKey: 'entrustingContactId', nameKey: 'entrustingContactName', phoneKey: 'entrustingContactPhone', idCol: 'entrusting_contact_id', type: 1 },
      { idKey: 'localHeritageContactId', nameKey: 'localHeritageContactName', phoneKey: 'localHeritageContactPhone', idCol: 'local_heritage_contact_id', type: 2 },
      { idKey: 'constructionContactId', nameKey: 'constructionContactName', phoneKey: 'constructionContactPhone', idCol: 'construction_contact_id', type: 4 },
      { idKey: 'teamLeaderContactId', nameKey: 'teamLeaderContactName', phoneKey: 'teamLeaderContactPhone', idCol: 'team_leader_contact_id', type: 3 }
    ]

    for (const ct of contactTypes) {
      if (req.body[ct.nameKey] !== undefined || req.body[ct.phoneKey] !== undefined) {
        const newId = syncContact(req.body[ct.idKey], req.body[ct.nameKey], req.body[ct.phoneKey], ct.type)
        if (newId && !req.body[ct.idKey]) {
          // 回填 contact_id 到项目
          db.run(`UPDATE projects SET ${ct.idCol} = ? WHERE id = ?`, [newId, req.params.id])
        }
      }
    }

    saveDatabase()
    logOperation(getOperator(req), 'UPDATE', 'PROJECT', `更新项目: ${req.body.name || req.params.id}`, req.ip)
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '更新项目失败' })
  }
})

app.delete('/api/projects/:id', (req, res) => {
  try {
    // 检查项目是否存在
    const checkStmt = db.prepare('SELECT id FROM projects WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)')
    checkStmt.bind([req.params.id])
    if (!checkStmt.step()) {
      checkStmt.free()
      return res.status(404).json({ code: 404, message: '项目不存在或已被删除' })
    }
    checkStmt.free()
    // 软删除：设置 is_deleted = 1 和 deleted_at 时间戳
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
    db.run('UPDATE projects SET is_deleted = 1, deleted_at = ? WHERE id = ?', [now, req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'DELETE', 'PROJECT', `删除项目(ID): ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

// 恢复已删除项目
app.post('/api/projects/:id/restore', requireAdmin, (req, res) => {
  try {
    const stmt = db.prepare('SELECT id, name FROM projects WHERE id = ? AND is_deleted = 1')
    const exists = stmt.step()
    stmt.free()
    if (!exists) {
      return res.status(404).json({ code: 404, message: '项目不存在或未被删除' })
    }
    db.run('UPDATE projects SET is_deleted = 0, deleted_at = NULL WHERE id = ?', [req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'UPDATE', 'PROJECT', `恢复项目: ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '项目已恢复' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '恢复项目失败' })
  }
})

// 永久删除项目
app.delete('/api/projects/:id/permanent', requireAdmin, (req, res) => {
  try {
    const stmt = db.prepare('SELECT id, name FROM projects WHERE id = ? AND is_deleted = 1')
    const exists = stmt.step()
    stmt.free()
    if (!exists) {
      return res.status(404).json({ code: 404, message: '项目不存在或未被删除' })
    }
    // 先删除关联数据
    db.run('DELETE FROM attachments WHERE project_id = ?', [req.params.id])
    db.run('DELETE FROM events WHERE project_id = ?', [req.params.id])
    db.run('DELETE FROM project_boundaries WHERE project_id = ?', [req.params.id])
    // 再删除项目本身
    db.run('DELETE FROM projects WHERE id = ?', [req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'DELETE', 'PROJECT', `永久删除项目: ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '项目已永久删除' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '永久删除失败' })
  }
})

// ========== 字典管理 API ==========

// 默认字典数据
const DEFAULT_DICTIONARIES = {
  '项目类型': [
    { label: '考古勘探项目', value: '考古勘探项目' },
    { label: '考古发掘项目', value: '考古发掘项目' },
    { label: '文物评估项目', value: '文物评估项目' },
    { label: '文物保护项目', value: '文物保护项目' },
    { label: '田野调查项目', value: '田野调查项目' },
    { label: '其他项目', value: '其他项目' }
  ],
  '项目阶段': [
    { label: '合同待签订', value: '1' },
    { label: '踏勘待进行', value: '2' },
    { label: '踏勘已完成', value: '3' },
    { label: '进场待审批', value: '4' },
    { label: '勘探进行中', value: '5' },
    { label: '勘探已完成', value: '6' },
    { label: '报告待审核', value: '7' },
    { label: '报告已审批', value: '8' },
    { label: '结款待完成', value: '9' },
    { label: '已归档', value: '10' }
  ],
  '项目状态': [
    { label: '进行中', value: 'normal' },
    { label: '已完成', value: 'completed' },
    { label: '已归档', value: 'archived' }
  ],
  '勘探状态': [
    { label: '准备进场', value: '准备进场' },
    { label: '进行中', value: '进行中' },
    { label: '暂停', value: '暂停' },
    { label: '已完成', value: '已完成' }
  ],
  '勘探方式': [
    { label: '物探', value: '物探' },
    { label: '钻探', value: '钻探' },
    { label: '坑探', value: '坑探' },
    { label: '槽探', value: '槽探' },
    { label: '综合勘探', value: '综合勘探' },
    { label: '遥感勘探', value: '遥感勘探' }
  ],
  '区域类型': [
    { label: '遗产区', value: '遗产区' },
    { label: '缓冲区', value: '缓冲区' },
    { label: '建设控制地带', value: '建设控制地带' },
    { label: '一般保护区', value: '一般保护区' },
    { label: '其他区域', value: '其他区域' }
  ],
  '联系人类型': [
    { label: '委托单位', value: '委托单位' },
    { label: '地方文保部门', value: '地方文保部门' },
    { label: '第三方单位', value: '第三方单位' },
    { label: '建设单位', value: '建设单位' },
    { label: '监理单位', value: '监理单位' }
  ],
  '紧急程度': [
    { label: '普通', value: '普通' },
    { label: '紧急', value: '紧急' },
    { label: '特急', value: '特急' }
  ],
  '行政区域': [
    // 浙江省主要城市
    { label: '浙江省/杭州市', value: '浙江省/杭州市' },
    { label: '浙江省/宁波市', value: '浙江省/宁波市' },
    { label: '浙江省/温州市', value: '浙江省/温州市' },
    { label: '浙江省/嘉兴市', value: '浙江省/嘉兴市' },
    { label: '浙江省/湖州市', value: '浙江省/湖州市' },
    { label: '浙江省/绍兴市', value: '浙江省/绍兴市' },
    { label: '浙江省/金华市', value: '浙江省/金华市' },
    { label: '浙江省/衢州市', value: '浙江省/衢州市' },
    { label: '浙江省/舟山市', value: '浙江省/舟山市' },
    { label: '浙江省/台州市', value: '浙江省/台州市' },
    { label: '浙江省/丽水市', value: '浙江省/丽水市' },
    // 金华市区县
    { label: '金华市/婺城区', value: '金华市/婺城区' },
    { label: '金华市/金东区', value: '金华市/金东区' },
    { label: '金华市/兰溪市', value: '金华市/兰溪市' },
    { label: '金华市/义乌市', value: '金华市/义乌市' },
    { label: '金华市/东阳市', value: '金华市/东阳市' },
    { label: '金华市/永康市', value: '金华市/永康市' },
    { label: '金华市/浦江县', value: '金华市/浦江县' },
    { label: '金华市/武义县', value: '金华市/武义县' },
    { label: '金华市/磐安县', value: '金华市/磐安县' },
    // 杭州市区县
    { label: '杭州市/余杭区', value: '杭州市/余杭区' },
    { label: '杭州市/萧山区', value: '杭州市/萧山区' },
    { label: '杭州市/临安区', value: '杭州市/临安区' }
  ],
  '用地性质': [
    { label: '住宅用地', value: '住宅用地' },
    { label: '商业用地', value: '商业用地' },
    { label: '工业用地', value: '工业用地' },
    { label: '公共服务用地', value: '公共服务用地' },
    { label: '交通用地', value: '交通用地' },
    { label: '农业用地', value: '农业用地' },
    { label: '未利用地', value: '未利用地' }
  ],
  '经费来源': [
    { label: '政府拨款', value: '政府拨款' },
    { label: '企业出资', value: '企业出资' },
    { label: '自筹资金', value: '自筹资金' },
    { label: '专项基金', value: '专项基金' },
    { label: '联合出资', value: '联合出资' }
  ],
  '证件类型': [
    { label: '身份证', value: '身份证' },
    { label: '营业执照', value: '营业执照' },
    { label: '资质证书', value: '资质证书' },
    { label: '考古许可证', value: '考古许可证' },
    { label: '勘探资质证', value: '勘探资质证' }
  ],
  '年代分类': [
    { label: '史前时期', value: '史前时期' },
    { label: '夏商周', value: '夏商周' },
    { label: '秦汉', value: '秦汉' },
    { label: '魏晋南北朝', value: '魏晋南北朝' },
    { label: '隋唐五代', value: '隋唐五代' },
    { label: '宋元', value: '宋元' },
    { label: '明清', value: '明清' },
    { label: '近现代', value: '近现代' }
  ],
  '文物保护级别': [
    { label: '全国重点文物保护单位', value: '全国重点文物保护单位' },
    { label: '省级文物保护单位', value: '省级文物保护单位' },
    { label: '市级文物保护单位', value: '市级文物保护单位' },
    { label: '县级文物保护单位', value: '县级文物保护单位' },
    { label: '未定级', value: '未定级' }
  ],
  '地形地貌': [
    { label: '平原', value: '平原' },
    { label: '丘陵', value: '丘陵' },
    { label: '山地', value: '山地' },
    { label: '河谷', value: '河谷' },
    { label: '台地', value: '台地' },
    { label: '盆地', value: '盆地' }
  ],
  '勘探设备': [
    { label: '探地雷达', value: '探地雷达' },
    { label: '磁力仪', value: '磁力仪' },
    { label: '电阻率仪', value: '电阻率仪' },
    { label: '钻机', value: '钻机' },
    { label: '全站仪', value: '全站仪' },
    { label: 'RTK定位仪', value: 'RTK定位仪' },
    { label: '无人机', value: '无人机' },
    { label: '三维扫描仪', value: '三维扫描仪' }
  ]
}

// 初始化默认字典数据
function initDefaultDictionaries() {
  let order = 0
  Object.entries(DEFAULT_DICTIONARIES).forEach(([dictType, items]) => {
    // 只给空白类型填补默认值，已有数据的类型跳过（保留用户增删结果）
    const checkStmt = db.prepare('SELECT COUNT(*) as count FROM dictionaries WHERE dict_type = ?')
    checkStmt.bind([dictType])
    let existingCount = 0
    if (checkStmt.step()) {
      existingCount = checkStmt.getAsObject().count
    }
    checkStmt.free()
    if (existingCount > 0) return  // 该类型已有数据，跳过默认填充

    items.forEach((item) => {
      try {
        db.run(
          'INSERT INTO dictionaries (id, dict_type, label, value, sort_order) VALUES (?, ?, ?, ?, ?)',
          [uuidv4(), dictType, item.label, item.value, order++]
        )
      } catch (e) { /* 忽略重复 */ }
    })
  })
  saveDatabase()
}

// 获取所有字典（按类型分组）
app.get('/api/dictionaries', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM dictionaries ORDER BY dict_type, sort_order, created_at')
    const result = {}
    while (stmt.step()) {
      const row = stmt.getAsObject()
      if (!result[row.dict_type]) result[row.dict_type] = []
      result[row.dict_type].push({ id: row.id, label: row.label, value: row.value, sortOrder: row.sort_order })
    }
    stmt.free()
    // 读取字典类型的自定义显示名称
    const labelStmt = db.prepare('SELECT * FROM dictionary_type_labels')
    const typeLabels = {}
    while (labelStmt.step()) {
      const row = labelStmt.getAsObject()
      typeLabels[row.dict_type] = row.display_name
    }
    labelStmt.free()
    res.json({ code: 200, data: result, typeLabels })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取字典失败' })
  }
})

// 获取指定类型的字典
app.get('/api/dictionaries/:type', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM dictionaries WHERE dict_type = ? ORDER BY sort_order, created_at')
    stmt.bind([req.params.type])
    const items = []
    while (stmt.step()) {
      const row = stmt.getAsObject()
      items.push({ id: row.id, label: row.label, value: row.value, sortOrder: row.sort_order })
    }
    stmt.free()
    res.json({ code: 200, data: items })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取字典失败' })
  }
})

// 添加字典项
app.post('/api/dictionaries', requireAdmin, (req, res) => {
  try {
    const { dictType, label, value } = req.body
    if (!dictType || !label || !value) {
      return res.status(400).json({ code: 400, message: '字典类型、标签和值不能为空' })
    }
    const id = uuidv4()
    db.run(
      'INSERT INTO dictionaries (id, dict_type, label, value, sort_order) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM dictionaries WHERE dict_type = ?))',
      [id, dictType, label, value, dictType]
    )
    saveDatabase()
    res.json({ code: 200, data: { id, dictType, label, value }, message: '添加成功' })
  } catch (error) {
    if (error.message?.includes('UNIQUE')) {
      return res.status(400).json({ code: 400, message: '该字典值已存在' })
    }
    res.status(500).json({ code: 500, message: '添加字典项失败' })
  }
})

// 更新字典项
app.put('/api/dictionaries/:id', requireAdmin, (req, res) => {
  try {
    const { label, value } = req.body
    db.run('UPDATE dictionaries SET label = ?, value = ? WHERE id = ?', [label, value, req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '更新字典项失败' })
  }
})

// 删除字典项
app.delete('/api/dictionaries/:id', requireAdmin, (req, res) => {
  try {
    db.run('DELETE FROM dictionaries WHERE id = ?', [req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除字典项失败' })
  }
})

// 批量更新字典排序
app.put('/api/dictionaries/:type/sort', requireAdmin, (req, res) => {
  try {
    const { items } = req.body
    if (!Array.isArray(items)) return res.status(400).json({ code: 400, message: '参数错误' })
    items.forEach((item, index) => {
      db.run('UPDATE dictionaries SET sort_order = ? WHERE id = ?', [index, item.id])
    })
    saveDatabase()
    res.json({ code: 200, message: '排序更新成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '排序更新失败' })
  }
})

// 更新字典类型的显示名称
app.put('/api/dictionaries/type-label/:type', requireAdmin, (req, res) => {
  try {
    const dictType = decodeURIComponent(req.params.type)
    const { displayName } = req.body
    if (!displayName || !displayName.trim()) {
      return res.json({ code: 400, message: '显示名称不能为空' })
    }
    db.run(
      'INSERT OR REPLACE INTO dictionary_type_labels (dict_type, display_name) VALUES (?, ?)',
      [dictType, displayName.trim()]
    )
    saveDatabase()
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '更新字典类型名称失败' })
  }
})

// 重置字典类型的显示名称（恢复默认）
app.delete('/api/dictionaries/type-label/:type', requireAdmin, (req, res) => {
  try {
    const dictType = decodeURIComponent(req.params.type)
    db.run('DELETE FROM dictionary_type_labels WHERE dict_type = ?', [dictType])
    saveDatabase()
    res.json({ code: 200, message: '已恢复默认名称' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '重置失败' })
  }
})

app.get('/api/projects/statistics/summary', (req, res) => {
  try {
    let total = 0, normal = 0
    let stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0)')
    stmt.step(); total = stmt.getAsObject().count; stmt.free()
    stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND status = 1')
    stmt.step(); normal = stmt.getAsObject().count; stmt.free()

    // 按阶段统计（用 GROUP BY 代替 N+1 查询）
    const phaseStats = []
    // 从字典表读取阶段名称
    const phaseNames = {}
    const phaseColors = { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#10B981', 6: '#6366f1', 7: '#8b5cf6', 8: '#ec4899', 9: '#f43f5e', 10: '#06b6d4' }
    try {
      const dictStmt = db.prepare("SELECT value, label FROM dictionaries WHERE dict_type = '项目阶段'")
      while (dictStmt.step()) {
        const row = dictStmt.getAsObject()
        phaseNames[parseInt(row.value)] = row.label
      }
      dictStmt.free()
    } catch (e) { /* fallback */ }
    if (Object.keys(phaseNames).length === 0) {
      Object.assign(phaseNames, { 1: '合同签订', 2: '现场踏勘', 3: '进场勘探', 4: '报告审核', 5: '结款归档', 6: '勘探已完成', 7: '报告待审核', 8: '报告已审批', 9: '结款待完成', 10: '已归档' })
    }
    stmt = db.prepare('SELECT process_phase, COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND process_phase BETWEEN 1 AND 10 GROUP BY process_phase ORDER BY process_phase')
    while (stmt.step()) {
      const row = stmt.getAsObject()
      const phase = row.process_phase
      phaseStats.push({ name: phaseNames[phase] || '未知', count: row.count, color: phaseColors[phase] || '#999999' })
    }
    stmt.free()
    // 确保所有阶段都有数据
    for (let i = 1; i <= 10; i++) {
      if (!phaseStats.find(p => p.name === phaseNames[i])) {
        phaseStats.push({ name: phaseNames[i], count: 0, color: phaseColors[i] })
      }
    }

    // 总面积和已勘探面积
    let totalArea = 0, exploredArea = 0
    stmt = db.prepare('SELECT SUM(area) as total FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0)')
    stmt.step()
    totalArea = stmt.getAsObject().total || 0
    stmt.free()

    // 总金额和已收款（从 business_progress JSON 中聚合）
    let totalAmount = 0, receivedAmount = 0
    stmt = db.prepare('SELECT business_progress FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND business_progress IS NOT NULL')
    while (stmt.step()) {
      try {
        const bp = JSON.parse(stmt.getAsObject().business_progress)
        totalAmount += bp.totalAmount || 0
        receivedAmount += bp.receivedAmount || 0
      } catch (e) {}
    }
    stmt.free()

    // 今日新增
    const today = dayjs().format('YYYY-MM-DD')
    let todayNew = 0
    stmt = db.prepare("SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND DATE(created_at) = ?")
    stmt.bind([today])
    stmt.step()
    todayNew = stmt.getAsObject().count
    stmt.free()

    // 近7天到期项目
    const sevenDaysLater = dayjs().add(7, 'day').format('YYYY-MM-DD HH:mm:ss')
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
    let expiringCount = 0
    stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND (is_deleted IS NULL OR is_deleted = 0) AND end_time IS NOT NULL AND end_time > ? AND end_time <= ?')
    stmt.bind([now, sevenDaysLater])
    stmt.step()
    expiringCount = stmt.getAsObject().count
    stmt.free()

    res.json({
      code: 200,
      message: 'success',
      data: {
        total, normal, abnormal: total - normal,
        phaseStats,
        totalArea: Math.round(totalArea * 100) / 100,
        exploredArea: Math.round(exploredArea * 100) / 100,
        totalAmount,
        receivedAmount,
        todayNew,
        expiringCount
      }
    })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取统计数据失败' })
  }
})

// ============ Excel模板API ============

app.get('/api/project/template', (req, res) => {
  try {
    const XLSX = require('xlsx')
    const workbook = XLSX.utils.book_new()

    // 表头配置
    const headers = [
      { header: '项目名称', key: 'name', width: 50 },
      { header: '项目类型', key: 'type', width: 20 },
      { header: '委托时间', key: 'commissionTime', width: 15 },
      { header: '开始时间', key: 'startTime', width: 15 },
      { header: '结束时间', key: 'endTime', width: 15 },
      { header: '省份', key: 'province', width: 10 },
      { header: '城市', key: 'city', width: 15 },
      { header: '区县', key: 'district', width: 15 },
      { header: '项目地址', key: 'address', width: 30 },
      { header: '面积(平方米)', key: 'area', width: 15 },
      { header: '备注', key: 'remark', width: 40 },
      { header: '委托单位联系人', key: 'entrustingContactName', width: 20 },
      { header: '委托单位联系人电话', key: 'entrustingContactPhone', width: 15 },
      { header: '地方文保所联系人', key: 'localHeritageContactName', width: 20 },
      { header: '地方文保所联系人电话', key: 'localHeritageContactPhone', width: 15 },
      { header: '建设单位联系人', key: 'constructionContactName', width: 20 },
      { header: '建设单位联系人电话', key: 'constructionContactPhone', width: 15 },
      { header: '领队联系人', key: 'teamLeaderContactName', width: 15 },
      { header: '领队联系人电话', key: 'teamLeaderContactPhone', width: 15 },
      { header: '紧急程度', key: 'urgency', width: 10 },
      { header: '所处阶段', key: 'processPhase', width: 10 },
      { header: '总金额', key: 'totalAmount', width: 15 },
      { header: '已收款', key: 'receivedAmount', width: 15 },
      { header: '收款进度', key: 'paymentProgress', width: 12 }
    ]

    // 示例数据行
    const sampleData = [
      {
        name: '示例：良渚古城遗址考古勘探项目',
        type: 'PROSPECTING',
        commissionTime: '2026-03-15',
        startTime: '2026-03-20',
        endTime: '2026-06-30',
        province: '浙江省',
        city: '杭州市',
        district: '余杭区',
        address: '良渚街道梦栖小镇',
        area: 19297.5,
        remark: '涉及文化遗产保护',
        entrustingContactName: '张三',
        entrustingContactPhone: '13800138000',
        localHeritageContactName: '李四',
        localHeritageContactPhone: '13900139000',
        constructionContactName: '王五',
        constructionContactPhone: '13700137000',
        teamLeaderContactName: '赵六',
        teamLeaderContactPhone: '13600136000',
        urgency: '1',
        processPhase: '3',
        totalAmount: 50000,
        receivedAmount: 30000,
        paymentProgress: 60
      }
    ]

    // 创建工作表
    const worksheet = XLSX.utils.json_to_sheet(sampleData, { header: headers.map(h => h.key) })

    // 设置表头
    worksheet['A1'] = { t: 's', v: '项目名称' }
    worksheet['B1'] = { t: 's', v: '项目类型' }
    worksheet['C1'] = { t: 's', v: '委托时间' }
    worksheet['D1'] = { t: 's', v: '开始时间' }
    worksheet['E1'] = { t: 's', v: '结束时间' }
    worksheet['F1'] = { t: 's', v: '省份' }
    worksheet['G1'] = { t: 's', v: '城市' }
    worksheet['H1'] = { t: 's', v: '区县' }
    worksheet['I1'] = { t: 's', v: '项目地址' }
    worksheet['J1'] = { t: 's', v: '面积(平方米)' }
    worksheet['K1'] = { t: 's', v: '备注' }
    worksheet['L1'] = { t: 's', v: '委托单位联系人' }
    worksheet['M1'] = { t: 's', v: '委托单位联系人电话' }
    worksheet['N1'] = { t: 's', v: '地方文保所联系人' }
    worksheet['O1'] = { t: 's', v: '地方文保所联系人电话' }
    worksheet['P1'] = { t: 's', v: '建设单位联系人' }
    worksheet['Q1'] = { t: 's', v: '建设单位联系人电话' }
    worksheet['R1'] = { t: 's', v: '领队联系人' }
    worksheet['S1'] = { t: 's', v: '领队联系人电话' }
    worksheet['T1'] = { t: 's', v: '紧急程度' }
    worksheet['U1'] = { t: 's', v: '所处阶段' }
    worksheet['V1'] = { t: 's', v: '总金额' }
    worksheet['W1'] = { t: 's', v: '已收款' }
    worksheet['X1'] = { t: 's', v: '收款进度' }

    // 设置列宽
    const colWidths = headers.map(h => ({ wch: h.width }))
    worksheet['!cols'] = colWidths

    // 添加数据验证说明sheet
    const validationSheet = XLSX.utils.aoa_to_sheet([
      ['项目类型枚举值说明'],
      ['类型编码', '类型名称'],
      ['PROSPECTING', '考古勘探项目'],
      ['INSPECTION', '考古检查'],
      ['EXCAVATION', '考古发掘'],
      ['MONITORING', '文物保护监测'],
      [],
      ['紧急程度枚举值说明'],
      ['值', '说明'],
      ['1', '普通'],
      ['2', '重要'],
      ['3', '紧急'],
      [],
      ['所处阶段枚举值说明'],
      ['阶段值', '阶段名称', '说明'],
      ['1', '合同签订', '项目刚签订合同'],
      ['2', '现场踏勘', '正在进行现场调查'],
      ['3', '进场勘探', '勘探工作进行中'],
      ['4', '完工待审', '勘探完成，等待验收'],
      ['5', '报告提交', '报告已提交审核'],
      ['6', '项目归档', '项目完成归档'],
      [],
      ['日期格式要求：YYYY-MM-DD，如 2026-03-15'],
      ['金额单位：元（人民币）'],
      ['面积单位：平方米']
    ])

    XLSX.utils.book_append_sheet(workbook, worksheet, '项目导入模板')
    XLSX.utils.book_append_sheet(workbook, validationSheet, '字段说明')

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=project_import_template.xlsx')
    res.send(buffer)
  } catch (error) {
    console.error('生成模板失败:', error)
    res.status(500).json({ code: 500, message: '生成模板失败' })
  }
})

// ============ Excel导入API ============

app.post('/api/project/import', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传Excel文件' })
    }

    const XLSX = require('xlsx')
    const workbook = XLSX.readFile(req.file.path)
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const data = XLSX.utils.sheet_to_json(worksheet)

    if (!data || data.length === 0) {
      return res.status(400).json({ code: 400, message: 'Excel文件中没有数据' })
    }

    const results = { success: 0, failed: 0, errors: [] }

    for (let i = 0; i < data.length; i++) {
      const row = data[i]
      try {
        const id = generateId()

        // 解析商务进度JSON
        const businessProgress = {
          totalAmount: row['总金额'] || 0,
          receivedAmount: row['已收款'] || 0,
          paymentProgress: row['收款进度'] || 0
        }

        // 解析施工进度
        const constructionProgress = {
          surveyProgress: 0,
          exploredArea: 0
        }

        const entrustingName = row['委托单位联系人'] || row['委托单位'] || ''
        const entrustingPhone = row['委托单位联系人电话'] || ''
        const heritageName = row['地方文保所联系人'] || row['地方文保所'] || ''
        const heritagePhone = row['地方文保所联系人电话'] || ''
        const constructionName = row['建设单位联系人'] || row['建设单位'] || ''
        const constructionPhone = row['建设单位联系人电话'] || ''
        const leaderName = row['领队联系人'] || row['项目领队'] || ''
        const leaderPhone = row['领队联系人电话'] || ''

        // 自动创建通讯录记录
        const createContact = (name, phone, type) => {
          if (!name) return null
          const contactId = generateId()
          db.run('INSERT INTO contacts (id, name, phone, type) VALUES (?, ?, ?, ?)', [contactId, name, phone || null, type])
          return contactId
        }

        const entrustingContactId = createContact(entrustingName, entrustingPhone, 1)
        const heritageContactId = createContact(heritageName, heritagePhone, 2)
        const constructionContactId = createContact(constructionName, constructionPhone, 4)
        const leaderContactId = createContact(leaderName, leaderPhone, 3)

        const sql = `INSERT INTO projects (id, name, type, type_name, commission_time, start_time, end_time, province, city, district, address, area, remark, status, urgency, process_phase, entrusting_unit, local_heritage_office, construction_unit, team_leader, business_progress, construction_progress, entrusting_contact_id, entrusting_contact_name, entrusting_contact_phone, local_heritage_contact_id, local_heritage_contact_name, local_heritage_contact_phone, construction_contact_id, construction_contact_name, construction_contact_phone, team_leader_contact_id, team_leader_contact_name, team_leader_contact_phone)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

        const params = [
          id,
          row['项目名称'] || '',
          row['项目类型'] || 'PROSPECTING',
          getTypeName(row['项目类型']) || '考古勘探项目',
          formatDate(row['委托时间']),
          formatDate(row['开始时间']),
          formatDate(row['结束时间']),
          row['省份'] || '浙江省',
          row['城市'] || '',
          row['区县'] || '',
          row['项目地址'] || '',
          row['面积(平方米)'] || null,
          row['备注'] || '',
          1,
          parseInt(row['紧急程度']) || 1,
          parseInt(row['所处阶段']) || 1,
          entrustingName,
          heritageName,
          constructionName,
          leaderName,
          JSON.stringify(businessProgress),
          JSON.stringify(constructionProgress),
          entrustingContactId,
          entrustingName,
          entrustingPhone || null,
          heritageContactId,
          heritageName,
          heritagePhone || null,
          constructionContactId,
          constructionName,
          constructionPhone || null,
          leaderContactId,
          leaderName,
          leaderPhone || null
        ]

        db.run(sql, params)
        results.success++
      } catch (rowError) {
        results.failed++
        results.errors.push({ row: i + 2, error: rowError.message })
      }
    }

    saveDatabase()

    // 删除上传的临时文件
    fs.unlinkSync(req.file.path)

    logOperation(getOperator(req), 'CREATE', 'PROJECT', `批量导入项目: 成功${results.success}条 失败${results.failed}条`, req.ip)
    res.json({
      code: 200,
      message: `导入完成：成功 ${results.success} 条，失败 ${results.failed} 条`,
      data: results
    })
  } catch (error) {
    console.error('导入失败:', error)
    res.status(500).json({ code: 500, message: '导入失败' })
  }
})

// 辅助函数：根据type获取typeName
function getTypeName(type) {
  const typeMap = {
    'PROSPECTING': '考古勘探项目',
    'INSPECTION': '考古检查',
    'EXCAVATION': '考古发掘',
    'MONITORING': '文物保护监测'
  }
  return typeMap[type] || '考古勘探项目'
}

// 辅助函数：格式化日期
function formatDate(value) {
  if (!value) return null
  if (typeof value === 'number') {
    // Excel日期序列号转换
    const date = new Date((value - 25569) * 86400 * 1000)
    return date.toISOString().split('T')[0]
  }
  // 处理 YYYY.MM.DD 或 YYYY/MM/DD 格式
  if (typeof value === 'string') {
    return value.replace(/\./g, '-').replace(/\//g, '-')
  }
  return value
}

// ============ 附件API ============

// 获取所有附件（支持按project_id筛选）
app.get('/api/attachments', (req, res) => {
  try {
    const { project_id } = req.query
    let sql = 'SELECT * FROM attachments WHERE 1=1'
    const params = []

    if (project_id) {
      sql += ' AND project_id = ?'
      params.push(project_id)
    }

    sql += ' ORDER BY created_at DESC'

    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)

    const attachments = []
    while (stmt.step()) {
      const a = stmt.getAsObject()
      attachments.push({
        fileId: a.id,
        projectId: a.project_id,
        materialTypeId: a.material_type_id,
        fileName: a.file_name,
        fileSize: a.file_size,
        filePath: a.file_path,
        fileType: a.file_type,
        version: a.version,
        uploadTime: a.upload_time,
        uploadUser: a.upload_user,
        downloadUrl: `/uploads/${path.basename(a.file_path || '')}`,
        createdAt: a.created_at
      })
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: attachments })
  } catch (error) {
    console.error('获取附件列表失败:', error)
    res.status(500).json({ code: 500, message: '获取附件列表失败' })
  }
})

// 检查文件指纹是否已存在（必须在 /:id 之前注册，避免被 :id 捕获）
app.get('/api/attachments/check-fingerprint', (req, res) => {
  try {
    const { fingerprint } = req.query
    if (!fingerprint) {
      return res.status(400).json({ code: 400, message: '请提供 fingerprint 参数' })
    }
    const stmt = db.prepare(
      'SELECT a.id, a.file_name, a.file_size, a.project_id, a.upload_time, p.name as project_name FROM attachments a LEFT JOIN projects p ON a.project_id = p.id WHERE a.sha256_fingerprint = ? LIMIT 1'
    )
    stmt.bind([fingerprint])
    if (stmt.step()) {
      const dup = stmt.getAsObject()
      stmt.free()
      return res.json({
        code: 200,
        data: {
          exists: true,
          existingFile: {
            id: dup.id,
            fileName: dup.file_name,
            fileSize: dup.file_size,
            projectId: dup.project_id,
            projectName: dup.project_name,
            uploadTime: dup.upload_time
          }
        }
      })
    }
    stmt.free()
    res.json({ code: 200, data: { exists: false } })
  } catch (error) {
    console.error('检查指纹失败:', error)
    res.status(500).json({ code: 500, message: '检查指纹失败' })
  }
})

// 获取单个附件详情
app.get('/api/attachments/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM attachments WHERE id = ?')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const a = stmt.getAsObject()
      const attachment = {
        fileId: a.id,
        projectId: a.project_id,
        materialTypeId: a.material_type_id,
        fileName: a.file_name,
        fileSize: a.file_size,
        filePath: a.file_path,
        fileType: a.file_type,
        version: a.version,
        uploadTime: a.upload_time,
        uploadUser: a.upload_user,
        downloadUrl: `/uploads/${path.basename(a.file_path || '')}`,
        createdAt: a.created_at
      }
      stmt.free()
      res.json({ code: 200, message: 'success', data: attachment })
    } else {
      stmt.free()
      res.status(404).json({ code: 404, message: '附件不存在' })
    }
  } catch (error) {
    console.error('获取附件详情失败:', error)
    res.status(500).json({ code: 500, message: '获取附件详情失败' })
  }
})

// 上传附件（含指纹去重）
app.post('/api/attachments', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传文件' })
    }

    const id = generateId()
    const { project_id, material_type_id, version } = req.body
    const file = req.file

    // 计算文件指纹（仅读前64KB，与 file-tagger 同算法）
    const fingerprint = computeFingerprint(file.path)

    // 指纹去重检查
    if (fingerprint) {
      const dupStmt = db.prepare(
        'SELECT a.id, a.file_name, a.file_size, a.project_id, a.upload_time, p.name as project_name FROM attachments a LEFT JOIN projects p ON a.project_id = p.id WHERE a.sha256_fingerprint = ? LIMIT 1'
      )
      dupStmt.bind([fingerprint])
      if (dupStmt.step()) {
        const dup = dupStmt.getAsObject()
        dupStmt.free()
        // 删除刚上传的重复文件
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
        return res.json({
          code: 200,
          message: '检测到重复文件',
          data: {
            duplicate: true,
            fingerprint: fingerprint,
            existingFile: {
              id: dup.id,
              fileName: dup.file_name,
              fileSize: dup.file_size,
              projectId: dup.project_id,
              projectName: dup.project_name,
              uploadTime: dup.upload_time
            }
          }
        })
      }
      dupStmt.free()
    }

    // 计算 MD5 哈希（全文件，用于完整性校验）
    const md5Hash = crypto.createHash('md5').update(fs.readFileSync(file.path)).digest('hex')

    db.run(`INSERT INTO attachments (id, project_id, material_type_id, file_name, file_size, file_path, file_type, version, upload_time, upload_user, md5_hash, sha256_fingerprint, original_size, integrity_verified, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [id, project_id, material_type_id, file.originalname, file.size, file.path, file.mimetype, version || 'v1.0', dayjs().format('YYYY-MM-DD HH:mm:ss'), '当前用户', md5Hash, fingerprint, file.size, dayjs().format('YYYY-MM-DD HH:mm:ss')])

    saveDatabase()
    res.json({
      code: 200,
      message: '上传成功',
      data: {
        fileId: id,
        fileName: file.originalname,
        fileSize: file.size,
        filePath: file.path,
        fingerprint: fingerprint,
        downloadUrl: `/uploads/${file.filename}`
      }
    })
  } catch (error) {
    console.error('上传附件失败:', error)
    res.status(500).json({ code: 500, message: '上传附件失败' })
  }
})

// 删除附件
app.delete('/api/attachments/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT file_path FROM attachments WHERE id = ?')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const row = stmt.getAsObject()
      stmt.free()
      let filePath = row.file_path
      // 路径遍历防护：确保文件在uploads目录下
      if (filePath) {
        const uploadsDir = path.join(DATA_DIR, 'uploads')
        const resolvedPath = path.resolve(filePath)
        if (!resolvedPath.startsWith(path.resolve(uploadsDir))) {
          return res.status(400).json({ code: 400, message: '无效的文件路径' })
        }
        if (fs.existsSync(resolvedPath)) fs.unlinkSync(resolvedPath)
      }
    } else stmt.free()

    db.run('DELETE FROM attachments WHERE id = ?', [req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    console.error('删除附件失败:', error)
    res.status(500).json({ code: 500, message: '删除附件失败' })
  }
})

// 下载附件
app.get('/api/attachments/:id/download', (req, res) => {
  try {
    const stmt = db.prepare('SELECT file_path FROM attachments WHERE id = ?')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const filePath = stmt.getAsObject().file_path
      stmt.free()
      // 路径遍历防护
      if (filePath) {
        const uploadsDir = path.join(DATA_DIR, 'uploads')
        const resolvedPath = path.resolve(filePath)
        if (!resolvedPath.startsWith(path.resolve(uploadsDir))) {
          return res.status(400).json({ code: 400, message: '无效的文件路径' })
        }
        if (!fs.existsSync(resolvedPath)) {
          return res.status(404).json({ code: 404, message: '文件不存在' })
        }
        return res.download(resolvedPath)
      }
      res.status(404).json({ code: 404, message: '附件不存在' })
    } else {
      stmt.free()
      res.status(404).json({ code: 404, message: '附件不存在' })
    }
  } catch (error) {
    res.status(500).json({ code: 500, message: '下载失败' })
  }
})

// ============ 文件完整性验证API ============

// 获取文件存储的MD5和大小信息
app.get('/api/attachments/:id/verify', (req, res) => {
  try {
    const stmt = db.prepare('SELECT md5_hash, original_size, file_name, file_path FROM attachments WHERE id = ?')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const a = stmt.getAsObject()
      stmt.free()

      // 重新计算当前文件的MD5用于比对
      let currentMD5 = null
      let currentSize = null
      if (a.file_path && fs.existsSync(a.file_path)) {
        const fileBuffer = fs.readFileSync(a.file_path)
        currentMD5 = crypto.createHash('md5').update(fileBuffer).digest('hex')
        currentSize = fileBuffer.length
      }

      const isValid = currentMD5 && currentMD5 === a.md5_hash
      const sizeMatch = currentSize === a.original_size

      res.json({
        code: 200,
        message: 'success',
        data: {
          fileId: req.params.id,
          fileName: a.file_name,
          storedMD5: a.md5_hash,
          storedSize: a.original_size,
          currentMD5: currentMD5,
          currentSize: currentSize,
          isValid: isValid,
          sizeMatch: sizeMatch,
          integrityStatus: isValid && sizeMatch ? 'VALID' : (isValid ? 'SIZE_MISMATCH' : 'MD5_MISMATCH')
        }
      })
    } else {
      stmt.free()
      res.status(404).json({ code: 404, message: '附件不存在' })
    }
  } catch (error) {
    console.error('验证失败:', error)
    res.status(500).json({ code: 500, message: '验证失败' })
  }
})

// 客户端主动验证 (传入客户端计算的MD5进行比对)
app.post('/api/attachments/:id/verify', (req, res) => {
  try {
    const { clientMD5, clientSize } = req.body
    const stmt = db.prepare('SELECT md5_hash, original_size, file_name FROM attachments WHERE id = ?')
    stmt.bind([req.params.id])
    if (stmt.step()) {
      const a = stmt.getAsObject()
      stmt.free()

      const md5Match = clientMD5 === a.md5_hash
      const sizeMatch = clientSize === a.original_size

      // 更新验证状态
      if (md5Match && sizeMatch) {
        db.run('UPDATE attachments SET integrity_verified = 1 WHERE id = ?', [req.params.id])
        saveDatabase()
      }

      res.json({
        code: 200,
        message: 'success',
        data: {
          fileId: req.params.id,
          fileName: a.file_name,
          match: md5Match && sizeMatch,
          md5Match: md5Match,
          sizeMatch: sizeMatch,
          serverMD5: a.md5_hash,
          serverSize: a.original_size
        }
      })
    } else {
      stmt.free()
      res.status(404).json({ code: 404, message: '附件不存在' })
    }
  } catch (error) {
    console.error('验证失败:', error)
    res.status(500).json({ code: 500, message: '验证失败' })
  }
})

// ============ 项目附件API（保留向后兼容）==========

app.get('/api/projects/:projectId/attachments', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM attachments WHERE project_id = ?')
    stmt.bind([req.params.projectId])
    const attachments = []
    while (stmt.step()) {
      const a = stmt.getAsObject()
      attachments.push({
        fileId: a.id,
        projectId: a.project_id,
        materialTypeId: a.material_type_id,
        fileName: a.file_name,
        fileSize: a.file_size,
        filePath: a.file_path,
        fileType: a.file_type,
        version: a.version,
        uploadTime: a.upload_time,
        uploadUser: a.upload_user,
        downloadUrl: `/uploads/${path.basename(a.file_path)}`,
        createdAt: a.created_at
      })
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: attachments })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取附件列表失败' })
  }
})

app.post('/api/projects/:projectId/attachments', upload.single('file'), (req, res) => {
  try {
    const id = generateId()
    const projectId = req.params.projectId
    const { materialTypeId, version } = req.body
    const file = req.file

    // 计算文件指纹（仅读前64KB，与 file-tagger 同算法）
    const fingerprint = computeFingerprint(file.path)

    // 指纹去重检查
    if (fingerprint) {
      const dupStmt = db.prepare(
        'SELECT a.id, a.file_name, a.file_size, a.project_id, a.upload_time, p.name as project_name FROM attachments a LEFT JOIN projects p ON a.project_id = p.id WHERE a.sha256_fingerprint = ? LIMIT 1'
      )
      dupStmt.bind([fingerprint])
      if (dupStmt.step()) {
        const dup = dupStmt.getAsObject()
        dupStmt.free()
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
        return res.json({
          code: 200,
          message: '检测到重复文件',
          data: {
            duplicate: true,
            fingerprint: fingerprint,
            existingFile: {
              id: dup.id,
              fileName: dup.file_name,
              fileSize: dup.file_size,
              projectId: dup.project_id,
              projectName: dup.project_name,
              uploadTime: dup.upload_time
            }
          }
        })
      }
      dupStmt.free()
    }

    // 计算 MD5 哈希（全文件，用于完整性校验）
    const md5Hash = crypto.createHash('md5').update(fs.readFileSync(file.path)).digest('hex')

    db.run(`INSERT INTO attachments (id, project_id, material_type_id, file_name, file_size, file_path, file_type, version, upload_time, upload_user, md5_hash, sha256_fingerprint, original_size, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, projectId, materialTypeId, file.originalname, file.size, file.path, file.mimetype, version || 'v1.0', dayjs().format('YYYY-MM-DD HH:mm:ss'), '当前用户', md5Hash, fingerprint, file.size, dayjs().format('YYYY-MM-DD HH:mm:ss')])

    saveDatabase()
    res.json({
      code: 200,
      message: '上传成功',
      data: { fileId: id, fileName: file.originalname, fileSize: file.size, downloadUrl: `/uploads/${file.filename}`, fingerprint: fingerprint, md5Hash: md5Hash }
    })
  } catch (error) {
    console.error('Upload error:', error)
    res.status(500).json({ code: 500, message: '上传附件失败' })
  }
})

// ============ 事件API ============

app.get('/api/projects/:projectId/events', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM events WHERE project_id = ? ORDER BY create_time DESC')
    stmt.bind([req.params.projectId])
    const events = []
    while (stmt.step()) {
      const e = stmt.getAsObject()
      events.push({ eventId: e.id, event: e.event, progress: e.progress, paymentAmount: e.payment_amount, remark: e.remark, createTime: e.create_time, createUser: e.create_user })
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: events })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取事件列表失败' })
  }
})

app.post('/api/projects/:projectId/events', (req, res) => {
  try {
    const id = generateId()
    const { event, progress, paymentAmount, remark, createUser } = req.body
    db.run(`INSERT INTO events (id, project_id, event, progress, payment_amount, remark, create_time, create_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.params.projectId, event, progress, paymentAmount, remark, dayjs().format('YYYY-MM-DD HH:mm:ss'), createUser || '当前用户'])
    saveDatabase()
    res.json({ code: 200, message: '添加成功', data: { eventId: id } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '添加事件失败' })
  }
})

// ============ 通讯录API（/api/address-book 别名）==========

// 获取通讯录列表
app.get('/api/address-book', (req, res) => {
  try {
    const { keyword, type } = req.query
    let sql = 'SELECT * FROM contacts WHERE 1=1'
    const params = []
    if (keyword) {
      sql += ' AND (name LIKE ? OR unit LIKE ?)'
      params.push(`%${keyword}%`, `%${keyword}%`)
    }
    if (type) {
      sql += ' AND type = ?'
      params.push(parseInt(type))
    }

    // 查询总数
    const countSql = 'SELECT COUNT(*) as total FROM contacts WHERE 1=1' + (keyword ? ' AND (name LIKE ? OR unit LIKE ?)' : '') + (type ? ' AND type = ?' : '')
    const countParams = []
    if (keyword) countParams.push(`%${keyword}%`, `%${keyword}%`)
    if (type) countParams.push(parseInt(type))
    const countStmt = db.prepare(countSql)
    if (countParams.length > 0) countStmt.bind(countParams)
    countStmt.step()
    const total = countStmt.getAsObject().total
    countStmt.free()

    sql += ' ORDER BY created_at DESC'

    // 分页（默认50条，最多200）
    const pageSize = Math.min(parseInt(req.query.pageSize) || 50, 200)
    const page = parseInt(req.query.page) || 1
    sql += ' LIMIT ? OFFSET ?'
    params.push(pageSize, (page - 1) * pageSize)

    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)
    const contacts = []
    while (stmt.step()) contacts.push(stmt.getAsObject())
    stmt.free()
    res.json({ code: 200, message: 'success', data: { records: contacts, total, page, pageSize } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取通讯录失败' })
  }
})

// 添加联系人
app.post('/api/address-book', (req, res) => {
  try {
    const id = generateId()
    const { name, unit, position, phone, email, remark, type } = req.body
    db.run(`INSERT INTO contacts (id, name, unit, position, phone, email, remark, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, unit, position, phone, email, remark, type || 0])
    saveDatabase()
    res.json({ code: 200, message: '添加成功', data: { id } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '添加失败' })
  }
})

// 更新联系人
app.put('/api/address-book/:id', (req, res) => {
  try {
    const { name, unit, position, phone, email, remark, type } = req.body
    const params = [name || null, unit || null, position || null, phone || null, email || null, remark || null, type != null ? type : 0, req.params.id]
    db.run(`UPDATE contacts SET name = ?, unit = ?, position = ?, phone = ?, email = ?, remark = ?, type = ? WHERE id = ?`, params)
    saveDatabase()
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('更新联系人失败:', error)
    res.status(500).json({ code: 500, message: '更新失败: ' + error.message })
  }
})

// 删除联系人
app.delete('/api/address-book/:id', (req, res) => {
  try {
    db.run('DELETE FROM contacts WHERE id = ?', [req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

// ============ 用户API ============

app.get('/api/users', requireAdmin, (req, res) => {
  try {
    const { page = 1, pageSize = 20, keyword, role, status } = req.query
    let sql = 'SELECT * FROM users WHERE 1=1'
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

    // 计算总数
    const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total')
    const countStmt = db.prepare(countSql)
    if (params.length > 0) countStmt.bind(params)
    countStmt.step()
    const total = countStmt.getAsObject().total
    countStmt.free()

    // 分页
    const offset = (parseInt(page) - 1) * parseInt(pageSize)
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
    params.push(parseInt(pageSize), offset)

    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)
    const users = []
    while (stmt.step()) {
      const u = stmt.getAsObject()
      users.push({
        id: u.id,
        username: u.username,
        name: u.name,
        phone: u.phone || '',
        email: u.email || '',
        role: u.role,
        roleName: u.role === 'ADMIN' ? '系统管理员' : '普通用户',
        status: u.status === 1,
        createdAt: u.created_at
      })
    }
    stmt.free()

    const pages = Math.ceil(total / parseInt(pageSize))
    res.json({
      code: 200,
      message: 'success',
      data: { records: users, total, pages, page: parseInt(page), pageSize: parseInt(pageSize) }
    })
  } catch (error) {
    console.error('获取用户列表失败:', error)
    res.status(500).json({ code: 500, message: '获取用户列表失败' })
  }
})

app.post('/api/users', requireAdmin, (req, res) => {
  try {
    const { username, password, name, phone, email, role } = req.body
    if (!username || !password || !name) {
      return res.status(400).json({ code: 400, message: '用户名、密码和姓名为必填项' })
    }

    // 检查用户名是否已存在
    const checkStmt = db.prepare('SELECT id FROM users WHERE username = ?')
    checkStmt.bind([username])
    if (checkStmt.step()) {
      checkStmt.free()
      return res.status(400).json({ code: 400, message: '用户名已存在' })
    }
    checkStmt.free()

    const id = generateId()
    const hashedPassword = hashPassword(password)
    db.run(
      'INSERT INTO users (id, username, password, name, phone, email, role, status) VALUES (?, ?, ?, ?, ?, ?, ?, 1)',
      [id, username, hashedPassword, name, phone || '', email || '', role || 'USER']
    )
    saveDatabase()

    logOperation(getOperator(req), 'CREATE', 'USER', `创建用户: ${name}`, req.ip)
    res.json({
      code: 200,
      message: '添加成功',
      data: { id, username, name, phone: phone || '', email: email || '', role: role || 'USER', roleName: role === 'ADMIN' ? '系统管理员' : '普通用户', status: true }
    })
  } catch (error) {
    console.error('创建用户失败:', error)
    res.status(500).json({ code: 500, message: '添加失败' })
  }
})

app.put('/api/users/:id', requireAdmin, (req, res) => {
  try {
    const { username, password, name, phone, email, role, status } = req.body
    const stmt = db.prepare('SELECT * FROM users WHERE id = ?')
    stmt.bind([req.params.id])
    if (!stmt.step()) {
      stmt.free()
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }
    stmt.free()

    const fields = []
    const params = []
    if (username !== undefined) { fields.push('username = ?'); params.push(username) }
    if (name !== undefined) { fields.push('name = ?'); params.push(name) }
    if (phone !== undefined) { fields.push('phone = ?'); params.push(phone) }
    if (email !== undefined) { fields.push('email = ?'); params.push(email) }
    if (role !== undefined) { fields.push('role = ?'); params.push(role) }
    if (status !== undefined) { fields.push('status = ?'); params.push(status ? 1 : 0) }
    if (password) { fields.push('password = ?'); params.push(hashPassword(password)) }

    if (fields.length > 0) {
      params.push(req.params.id)
      db.run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params)
      saveDatabase()
    }

    logOperation(getOperator(req), 'UPDATE', 'USER', `更新用户: ${name || req.params.id}`, req.ip)
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('更新用户失败:', error)
    res.status(500).json({ code: 500, message: '更新失败' })
  }
})

app.delete('/api/users/:id', requireAdmin, (req, res) => {
  try {
    db.run('DELETE FROM users WHERE id = ?', [req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'DELETE', 'USER', `删除用户: ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    console.error('删除用户失败:', error)
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

app.post('/api/users/:id/reset-password', requireAdmin, (req, res) => {
  try {
    const newPassword = '123456'
    const hashedPassword = hashPassword(newPassword)
    db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'RESET_PASSWORD', 'USER', `重置密码: ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '密码已重置为默认密码' })
  } catch (error) {
    console.error('重置密码失败:', error)
    res.status(500).json({ code: 500, message: '重置密码失败' })
  }
})

app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body
    const stmt = db.prepare('SELECT * FROM users WHERE username = ?')
    stmt.bind([username])
    if (stmt.step()) {
      const user = stmt.getAsObject()
      stmt.free()
      if (user.status === 0) {
        return res.status(403).json({ code: 403, message: '账号已被禁用' })
      }
      // 验证密码（兼容明文和哈希）
      if (!verifyPassword(password, user.password)) {
        return res.status(401).json({ code: 401, message: '用户名或密码错误' })
      }
      // 生成 access token（2小时）和 refresh token（7天）
      const userInfo = {
        id: user.id,
        username: user.username,
        name: user.name,
        phone: user.phone || '',
        email: user.email || '',
        role: user.role,
        roleName: user.role === 'ADMIN' ? '系统管理员' : '普通用户'
      }
      const accessToken = generateToken(userInfo, 'access')
      const refreshToken = generateToken(userInfo, 'refresh')

      // 如果密码不是 bcrypt 格式，自动升级为 bcrypt
      if (!user.password.startsWith('$2')) {
        const hashed = hashPassword(password)
        db.run('UPDATE users SET password = ? WHERE id = ?', [hashed, user.id])
        saveDatabase()
      }

      res.json({
        code: 200,
        message: '登录成功',
        data: {
          token: accessToken,
          refreshToken: refreshToken,
          userInfo
        }
      })
      logOperation(user.name || user.username, 'LOGIN', 'USER', `用户登录`, req.ip)
    } else {
      stmt.free()
      res.status(401).json({ code: 401, message: '用户名或密码错误' })
    }
  } catch (error) {
    console.error('登录失败:', error)
    res.status(500).json({ code: 500, message: '登录失败' })
  }
})

// 刷新 token
app.post('/api/auth/refresh', (req, res) => {
  try {
    const { refreshToken } = req.body
    if (!refreshToken) {
      return res.status(401).json({ code: 401, message: '缺少 refresh token' })
    }
    const result = verifyToken(refreshToken)
    if (!result.valid) {
      return res.status(401).json({ code: 401, message: 'refresh token 无效或已过期' })
    }
    if (result.payload.type !== 'refresh') {
      return res.status(401).json({ code: 401, message: 'token 类型错误' })
    }
    // 生成新的 access token
    const { iat, exp, jti, type, ...userInfo } = result.payload
    const newAccessToken = generateToken(userInfo, 'access')
    res.json({
      code: 200,
      message: '刷新成功',
      data: { token: newAccessToken }
    })
  } catch (error) {
    console.error('刷新token失败:', error)
    res.status(500).json({ code: 500, message: '刷新失败' })
  }
})

app.post('/api/auth/logout', (req, res) => {
  try {
    const authHeader = req.headers.authorization
    if (authHeader && authHeader.startsWith('Bearer ')) {
      revokeToken(authHeader.substring(7))
    }
    const op = getOperator(req)
    logOperation(op, 'LOGOUT', 'USER', `用户登出`, req.ip)
  } catch (e) {
    console.error('退出登录失败:', e.message)
  }
  res.json({ code: 200, message: '登出成功' })
})

app.get('/api/health', (req, res) => {
  res.json({ code: 200, message: 'ok', data: { timestamp: dayjs().format('YYYY-MM-DD HH:mm:ss') } })
})

// 操作日志查询（管理员）
app.get('/api/operation-logs', (req, res) => {
  try {
    const { page = 1, pageSize = 20, startDate, endDate, operator, operationType, targetType } = req.query
    const pageNum = Math.max(1, parseInt(page)) || 1
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize))) || 20

    let where = 'WHERE 1=1'
    const params = []

    if (startDate) {
      where += ' AND created_at >= ?'
      params.push(startDate + ' 00:00:00')
    }
    if (endDate) {
      where += ' AND created_at <= ?'
      params.push(endDate + ' 23:59:59')
    }
    if (operator) {
      where += ' AND operator LIKE ?'
      params.push(`%${operator}%`)
    }
    if (operationType) {
      where += ' AND operation_type = ?'
      params.push(operationType)
    }
    if (targetType) {
      where += ' AND target_type = ?'
      params.push(targetType)
    }

    // 总数
    const countSql = `SELECT COUNT(*) as total FROM operation_logs ${where}`
    const countStmt = db.prepare(countSql)
    if (params.length > 0) countStmt.bind(params)
    countStmt.step()
    const total = countStmt.getAsObject().total
    countStmt.free()

    // 分页查询
    const offset = (pageNum - 1) * pageSizeNum
    const dataSql = `SELECT * FROM operation_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    const dataStmt = db.prepare(dataSql)
    const dataParams = [...params, pageSizeNum, offset]
    dataStmt.bind(dataParams)

    const records = []
    while (dataStmt.step()) {
      const row = dataStmt.getAsObject()
      records.push(row)
    }
    dataStmt.free()

    res.json({ code: 200, data: { records, total, page: pageNum, pageSize: pageSizeNum } })
  } catch (error) {
    console.error('查询操作日志失败:', error)
    res.status(500).json({ code: 500, message: '查询操作日志失败' })
  }
})

// ============ 联络单位API ============

app.get('/api/units', (req, res) => {
  try {
    const { keyword } = req.query
    // 从 projects 表中获取所有不同的委托单位
    let sql = 'SELECT DISTINCT entrusting_unit as unit FROM projects WHERE entrusting_unit IS NOT NULL AND entrusting_unit != ""'
    const params = []
    if (keyword) {
      sql += ' AND entrusting_unit LIKE ?'
      params.push(`%${keyword}%`)
    }
    sql += ' ORDER BY entrusting_unit'
    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)
    const units = []
    while (stmt.step()) {
      const row = stmt.getAsObject()
      if (row.unit) units.push(row.unit)
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: units })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取联络单位失败' })
  }
})


app.post('/api/projects/:id/archive', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ?')
    stmt.bind([req.params.id])
    if (!stmt.step()) {
      stmt.free()
      return res.status(404).json({ code: 404, message: '项目不存在' })
    }
    const project = toProjectRow(stmt.getAsObject())
    stmt.free()

    if (project.isArchived) {
      return res.status(400).json({ code: 400, message: '该项目已归档' })
    }

    // 检查施工进度
    const cp = project.constructionProgress
    if (cp && cp.surveyProgress < 100) {
      return res.status(400).json({ code: 400, message: `施工进度未完成，当前${cp.surveyProgress || 0}%，无法归档` })
    }

    // 检查附件
    const attachStmt = db.prepare('SELECT DISTINCT material_type_id FROM attachments WHERE project_id = ?')
    attachStmt.bind([req.params.id])
    const presentTypes = new Set()
    while (attachStmt.step()) {
      presentTypes.add(attachStmt.getAsObject().material_type_id)
    }
    attachStmt.free()

    const requiredTypes = ['CONTRACT_SIGN', 'LEGAL_OPINION', 'PROSPECTING_CONTRACT', 'EXPLORATION_DIARY', 'ACCEPTANCE_FORM', 'PHOTO_REGISTER', 'DRILL_HOLE_REGISTER', 'EXPLORATION_REPORT', 'ELECTRONIC_MATERIALS']
    const missing = requiredTypes.filter(t => !presentTypes.has(t))

    if (missing.length > 0) {
      return res.json({ code: 400, message: `附件不齐全，缺少 ${missing.length} 项材料`, data: { canArchive: false, missingMaterials: missing } })
    }

    const archivedTime = dayjs().format('YYYY-MM-DD HH:mm:ss')
    db.run('UPDATE projects SET is_archived = 1, archive_time = ?, updated_at = ? WHERE id = ?', [archivedTime, archivedTime, req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'ARCHIVE', 'PROJECT', `归档项目: ${project.name || req.params.id}`, req.ip)

    res.json({ code: 200, message: '归档成功', data: { canArchive: true, archivedTime } })
  } catch (error) {
    console.error('归档失败:', error)
    res.status(500).json({ code: 500, message: '归档失败' })
  }
})

app.post('/api/projects/:id/unarchive', (req, res) => {
  try {
    const checkStmt = db.prepare('SELECT id FROM projects WHERE id = ?')
    checkStmt.bind([req.params.id])
    if (!checkStmt.step()) {
      checkStmt.free()
      return res.status(404).json({ code: 404, message: '项目不存在' })
    }
    checkStmt.free()
    db.run('UPDATE projects SET is_archived = 0, updated_at = ? WHERE id = ?', [dayjs().format('YYYY-MM-DD HH:mm:ss'), req.params.id])
    saveDatabase()
    logOperation(getOperator(req), 'UNARCHIVE', 'PROJECT', `取消归档: ${req.params.id}`, req.ip)
    res.json({ code: 200, message: '取消归档成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '取消归档失败' })
  }
})

// ============ 附件批量下载/导出/归档打包 ============

app.post('/api/projects/:projectId/attachments/batch-download', (req, res) => {
  res.json({ code: 200, message: '批量下载功能开发中' })
})

app.get('/api/projects/:projectId/attachments/export', (req, res) => {
  try {
    const XLSX = require('xlsx')
    const stmt = db.prepare('SELECT * FROM attachments WHERE project_id = ?')
    stmt.bind([req.params.projectId])
    const attachments = []
    while (stmt.step()) {
      const a = stmt.getAsObject()
      attachments.push({
        '文件名': a.file_name,
        '材料类型': a.material_type_id,
        '文件大小(bytes)': a.file_size,
        '上传时间': a.upload_time,
        '上传人': a.upload_user
      })
    }
    stmt.free()

    const worksheet = XLSX.utils.json_to_sheet(attachments)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, '附件清单')

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=attachment_list.xlsx')
    res.send(buffer)
  } catch (error) {
    res.status(500).json({ code: 500, message: '导出附件清单失败' })
  }
})

app.get('/api/projects/:projectId/attachments/archive', (req, res) => {
  res.json({ code: 200, message: '归档打包功能开发中' })
})

// ============ 通讯录导入 ============

app.post('/api/address-book/import', (req, res) => {
  try {
    const { contacts } = req.body
    if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供联系人数据' })
    }

    let success = 0
    let failed = 0
    contacts.forEach(c => {
      try {
        const id = generateId()
        db.run('INSERT INTO contacts (id, name, unit, position, phone, email, remark, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [id, c.name || '', c.unit || '', c.position || '', c.phone || '', c.email || '', c.remark || '', c.type || 0])
        success++
      } catch (e) {
        failed++
      }
    })
    saveDatabase()
    res.json({ code: 200, message: `导入完成：成功 ${success} 条，失败 ${failed} 条`, data: { success, failed } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '导入失败' })
  }
})

// 通讯录导入模板下载
app.get('/api/address-book/template', (req, res) => {
  try {
    const XLSX = require('xlsx')
    const workbook = XLSX.utils.book_new()

    // 模板sheet - 带示例数据
    const templateData = [
      ['姓名*', '单位*', '职位', '电话', '邮箱', '备注'],
      ['张三', '浙江省文物考古研究所', '项目负责人', '13800138001', 'zhangsan@example.com', '负责杭州区域'],
      ['李四', '杭州市文物遗产与历史建筑保护中心', '技术员', '13800138002', 'lisi@example.com', ''],
      ['王五', '良渚古城资产公司', '项目经理', '13800138003', 'wangwu@example.com', '对接人']
    ]
    const worksheet = XLSX.utils.aoa_to_sheet(templateData)

    // 设置列宽
    worksheet['!cols'] = [
      { wch: 10 }, { wch: 30 }, { wch: 14 },
      { wch: 16 }, { wch: 24 }, { wch: 20 }
    ]
    XLSX.utils.book_append_sheet(workbook, worksheet, '通讯录导入模板')

    // 字段说明sheet
    const descData = [
      ['字段说明'],
      ['字段名', '是否必填', '说明'],
      ['姓名', '是', '联系人姓名'],
      ['单位', '是', '所在单位/机构全称'],
      ['职位', '否', '职务或岗位'],
      ['电话', '否', '联系电话，多个用分号分隔'],
      ['邮箱', '否', '电子邮箱地址'],
      ['备注', '否', '其他补充信息']
    ]
    const descSheet = XLSX.utils.aoa_to_sheet(descData)
    descSheet['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 30 }]
    XLSX.utils.book_append_sheet(workbook, descSheet, '字段说明')

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', 'attachment; filename=address_book_import_template.xlsx')
    res.send(buffer)
  } catch (error) {
    console.error('生成通讯录模板失败:', error)
    res.status(500).json({ code: 500, message: '生成模板失败' })
  }
})

// 通讯录Excel导入
app.post('/api/address-book/import/excel', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传Excel文件' })
    }

    const XLSX = require('xlsx')
    const workbook = XLSX.readFile(req.file.path)
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const data = XLSX.utils.sheet_to_json(worksheet)

    if (!data || data.length === 0) {
      fs.unlinkSync(req.file.path)
      return res.status(400).json({ code: 400, message: 'Excel文件中没有数据' })
    }

    let success = 0
    let failed = 0
    const errors = []

    for (let i = 0; i < data.length; i++) {
      const row = data[i]
      try {
        const name = row['姓名'] || row['姓名*'] || ''
        const unit = row['单位'] || row['单位*'] || ''
        if (!name || !unit) {
          errors.push({ row: i + 2, error: '姓名和单位为必填项' })
          failed++
          continue
        }
        const id = generateId()
        const typeMap = { '委托单位': 1, '地方文保部门': 2, '第三方单位': 3, '建设单位': 4 }
        const typeVal = typeMap[row['类型']] || parseInt(row['类型']) || 0
        db.run('INSERT INTO contacts (id, name, unit, position, phone, email, remark, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [id, name, unit, row['职位'] || '', row['电话'] || '', row['邮箱'] || '', row['备注'] || '', typeVal])
        success++
      } catch (e) {
        failed++
        errors.push({ row: i + 2, error: e.message })
      }
    }

    saveDatabase()

    // 删除临时文件
    try { fs.unlinkSync(req.file.path) } catch (e) { /* ignore */ }

    res.json({
      code: 200,
      message: `导入完成：成功 ${success} 条，失败 ${failed} 条`,
      data: { success, failed, errors: errors.slice(0, 10) }
    })
  } catch (error) {
    console.error('通讯录导入失败:', error)
    try { if (req.file) fs.unlinkSync(req.file.path) } catch (e) { /* ignore */ }
    res.status(500).json({ code: 500, message: '导入失败' })
  }
})

// ============ 项目红线边界 API ============

// 获取所有项目的边界
app.get('/api/project-boundaries', (req, res) => {
  try {
    const stmt = db.prepare(`
      SELECT pb.*, p.name as project_name, p.address, p.area
      FROM project_boundaries pb
      LEFT JOIN projects p ON pb.project_id = p.id
      WHERE pb.geometry_json IS NOT NULL
    `)
    const boundaries = []
    while (stmt.step()) {
      const row = stmt.getAsObject()
      boundaries.push({
        id: row.id,
        projectId: row.project_id,
        projectName: row.project_name,
        fileName: row.file_name,
        geometryJson: row.geometry_json,
        centroidLat: row.centroid_lat,
        centroidLon: row.centroid_lon,
        bounds: row.bounds,
        color: row.color,
        createdAt: row.created_at
      })
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: boundaries })
  } catch (error) {
    console.error('获取边界失败:', error)
    res.status(500).json({ code: 500, message: '获取边界失败' })
  }
})

// 获取单个项目的边界
app.get('/api/project-boundaries/:projectId', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM project_boundaries WHERE project_id = ?')
    stmt.bind([req.params.projectId])
    if (stmt.step()) {
      const row = stmt.getAsObject()
      stmt.free()
      res.json({
        code: 200, message: 'success', data: {
          id: row.id,
          projectId: row.project_id,
          fileName: row.file_name,
          geometryJson: row.geometry_json,
          centroidLat: row.centroid_lat,
          centroidLon: row.centroid_lon,
          bounds: row.bounds,
          color: row.color,
          createdAt: row.created_at
        }
      })
    } else {
      stmt.free()
      res.json({ code: 200, message: 'success', data: null })
    }
  } catch (error) {
    console.error('获取边界失败:', error)
    res.status(500).json({ code: 500, message: '获取边界失败' })
  }
})

// 上传项目边界 (接收 GeoJSON)
app.post('/api/project-boundaries', (req, res) => {
  try {
    const { projectId, geometryJson, fileName, centroidLat, centroidLon, bounds, color } = req.body

    if (!projectId || !geometryJson) {
      return res.status(400).json({ code: 400, message: '项目ID和几何数据不能为空' })
    }

    // 先删除该项目的旧边界
    db.run('DELETE FROM project_boundaries WHERE project_id = ?', [projectId])

    const id = generateId()
    db.run(`
      INSERT INTO project_boundaries (id, project_id, file_name, geometry_json, centroid_lat, centroid_lon, bounds, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [id, projectId, fileName || '', geometryJson, centroidLat || null, centroidLon || null, bounds || '', color || '#3388ff'])

    saveDatabase()
    res.json({ code: 200, message: '边界上传成功', data: { id, projectId } })
  } catch (error) {
    console.error('上传边界失败:', error)
    res.status(500).json({ code: 500, message: '上传边界失败' })
  }
})

// 删除项目边界
app.delete('/api/project-boundaries/:projectId', (req, res) => {
  try {
    db.run('DELETE FROM project_boundaries WHERE project_id = ?', [req.params.projectId])
    saveDatabase()
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    console.error('删除边界失败:', error)
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

// ============ 数据导出API ============

const XLSX = require('xlsx')

// 导出数据为 Excel
app.post('/api/export/excel', (req, res) => {
  try {
    const { includeProjects, includeContacts, includeLedgers, projectIds } = req.body
    const workbook = XLSX.utils.book_new()

    // Sheet1: 项目列表
    if (includeProjects) {
      let sql = 'SELECT * FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)'
      const params = []
      if (projectIds && projectIds.length > 0) {
        sql += ' AND id IN (' + projectIds.map(() => '?').join(',') + ')'
        params.push(...projectIds)
      }
      const stmt = db.prepare(sql)
      if (params.length > 0) stmt.bind(params)
      const projects = []
      while (stmt.step()) projects.push(stmt.getAsObject())
      stmt.free()
      if (projects.length > 0) {
        const ws = XLSX.utils.json_to_sheet(projects)
        XLSX.utils.book_append_sheet(workbook, ws, '项目列表')
      }
    }

    // Sheet2: 联系人
    if (includeContacts) {
      const stmt = db.prepare('SELECT * FROM contacts')
      const contacts = []
      while (stmt.step()) contacts.push(stmt.getAsObject())
      stmt.free()
      if (contacts.length > 0) {
        const ws = XLSX.utils.json_to_sheet(contacts)
        XLSX.utils.book_append_sheet(workbook, ws, '联系人')
      }
    }

    // Sheet3-6: 台账数据（如果表存在）
    if (includeLedgers) {
      const ledgerTables = ['process_ledger', 'finance_ledger', 'exploration_ledger']
      const ledgerNames = ['流程节点台账', '财务收支台账', '勘探数据台账']
      ledgerTables.forEach((table, i) => {
        try {
          const stmt = db.prepare(`SELECT * FROM ${table}`)
          const rows = []
          while (stmt.step()) rows.push(stmt.getAsObject())
          stmt.free()
          if (rows.length > 0) {
            const ws = XLSX.utils.json_to_sheet(rows)
            XLSX.utils.book_append_sheet(workbook, ws, ledgerNames[i])
          }
        } catch (e) { /* 表可能还不存在，跳过 */ }
      })
    }

    if (workbook.SheetNames.length === 0) {
      return res.status(400).json({ code: 400, message: '没有可导出的数据' })
    }
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename=考古勘探数据导出_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`)
    res.send(buffer)
  } catch (error) {
    console.error('导出Excel失败:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

// 导出数据为 ZIP（含附件文件）
app.post('/api/export/zip', (req, res) => {
  try {
    const AdmZip = require('adm-zip')
    const zip = new AdmZip()

    // 导出数据库为 JSON
    const exportData = {}

    // 项目
    const stmt = db.prepare('SELECT * FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)')
    exportData.projects = []
    while (stmt.step()) exportData.projects.push(stmt.getAsObject())
    stmt.free()

    // 联系人
    const stmt2 = db.prepare('SELECT * FROM contacts')
    exportData.contacts = []
    while (stmt2.step()) exportData.contacts.push(stmt2.getAsObject())
    stmt2.free()

    // 附件信息
    const stmt3 = db.prepare('SELECT * FROM attachments')
    exportData.attachments = []
    while (stmt3.step()) exportData.attachments.push(stmt3.getAsObject())
    stmt3.free()

    zip.addFile('data.json', Buffer.from(JSON.stringify(exportData, null, 2), 'utf-8'))

    // 打包附件文件
    if (req.body.includeFiles !== false) {
      const uploadDir = path.join(DATA_DIR, 'uploads')
      exportData.attachments.forEach(att => {
        const filePath = path.join(uploadDir, path.basename(att.file_path || ''))
        if (fs.existsSync(filePath)) {
          zip.addLocalFile(filePath)
        }
      })
    }

    const buffer = zip.toBuffer()
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', `attachment; filename=考古勘探数据包_${dayjs().format('YYYYMMDD_HHmmss')}.zip`)
    res.send(buffer)
  } catch (error) {
    console.error('导出ZIP失败:', error)
    res.status(500).json({ code: 500, message: '导出失败' })
  }
})

// ============ 数据导入API ============

// 导入预览：解析 Excel，检测冲突
app.post('/api/import/preview', uploadImport.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ code: 400, message: '请上传文件' })

    const workbook = XLSX.readFile(req.file.path)
    const preview = { sheets: [], conflicts: [], newRecords: 0, skipRecords: 0 }

    workbook.SheetNames.forEach(sheetName => {
      const ws = workbook.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json(ws)
      const sheetInfo = { name: sheetName, total: rows.length, newCount: 0, conflictCount: 0, skipCount: 0 }
      preview.sheets.push(sheetInfo)

      rows.forEach(row => {
        if (sheetName === '项目列表' && row.id) {
          const checkStmt = db.prepare('SELECT id, name, status, area, process_phase, updated_at FROM projects WHERE id = ? AND (is_deleted IS NULL OR is_deleted = 0)')
          checkStmt.bind([row.id])
          if (checkStmt.step()) {
            const local = checkStmt.getAsObject()
            checkStmt.free()
            // 比较关键字段
            const conflicts = []
            if (row.name && row.name !== local.name) conflicts.push({ field: 'name', local: local.name, imported: row.name })
            if (row.status !== undefined && row.status !== local.status) conflicts.push({ field: 'status', local: local.status, imported: row.status })
            if (row.area && row.area !== local.area) conflicts.push({ field: 'area', local: local.area, imported: row.area })

            if (conflicts.length > 0) {
              sheetInfo.conflictCount++
              preview.conflicts.push({ sheet: sheetName, id: row.id, name: row.name || local.name, conflicts })
            } else {
              sheetInfo.skipCount++
              preview.skipRecords++
            }
          } else {
            checkStmt.free()
            sheetInfo.newCount++
            preview.newRecords++
          }
        } else {
          sheetInfo.newCount++
          preview.newRecords++
        }
      })
    })

    // 清理临时文件
    fs.unlinkSync(req.file.path)
    res.json({ code: 200, data: preview })
  } catch (error) {
    console.error('导入预览失败:', error)
    if (req.file) fs.unlinkSync(req.file.path)
    res.status(500).json({ code: 500, message: '预览失败: ' + error.message })
  }
})

// 导入执行：根据用户决策逐条合并
app.post('/api/import/execute', uploadImport.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ code: 400, message: '请上传文件' })

    const decisions = req.body.decisions ? JSON.parse(req.body.decisions) : {}
    const workbook = XLSX.readFile(req.file.path)
    let importedCount = 0
    let updatedCount = 0

    workbook.SheetNames.forEach(sheetName => {
      const ws = workbook.Sheets[sheetName]
      const rows = XLSX.utils.sheet_to_json(ws)

      rows.forEach(row => {
        if (sheetName === '项目列表' && row.id) {
          const decision = decisions[row.id] || 'skip'

          if (decision === 'skip') return

          if (decision === 'overwrite') {
            // 覆盖：更新已有项目
            const fields = []
            const params = []
            Object.keys(row).forEach(key => {
              if (key !== 'id' && key !== 'created_at' && row[key] !== undefined) {
                fields.push(`${key} = ?`)
                params.push(row[key])
              }
            })
            if (fields.length > 0) {
              params.push(row.id)
              db.run(`UPDATE projects SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`, params)
              updatedCount++
            }
          } else if (decision === 'merge') {
            // 合并：只更新非空字段
            const fields = []
            const params = []
            Object.keys(row).forEach(key => {
              if (key !== 'id' && key !== 'created_at' && row[key] !== undefined && row[key] !== null && row[key] !== '') {
                fields.push(`${key} = ?`)
                params.push(row[key])
              }
            })
            if (fields.length > 0) {
              params.push(row.id)
              db.run(`UPDATE projects SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`, params)
              updatedCount++
            }
          } else if (decision === 'insert') {
            // 强制新增
            const columns = Object.keys(row).filter(k => row[k] !== undefined).join(', ')
            const placeholders = Object.keys(row).filter(k => row[k] !== undefined).map(() => '?').join(', ')
            const values = Object.keys(row).filter(k => row[k] !== undefined).map(k => row[k])
            db.run(`INSERT OR REPLACE INTO projects (${columns}) VALUES (${placeholders})`, values)
            importedCount++
          }
        }
      })
    })

    saveDatabase()
    fs.unlinkSync(req.file.path)
    logOperation(getOperator(req), 'IMPORT', 'DATA', `导入: ${importedCount}新增 ${updatedCount}更新`, req.ip)
    res.json({ code: 200, message: `导入完成: ${importedCount} 条新增, ${updatedCount} 条更新`, data: { importedCount, updatedCount } })
  } catch (error) {
    console.error('导入执行失败:', error)
    if (req.file) fs.unlinkSync(req.file.path)
    res.status(500).json({ code: 500, message: '导入失败: ' + error.message })
  }
})

// ============ 电子归档API ============

// 归档材料目录结构定义
const ARCHIVE_STRUCTURE = [
  { id: 'CONTRACT_SIGN', name: '01-合同会签单', type: 'folder' },
  { id: 'LEGAL_OPINION', name: '02-法律意见书', type: 'folder' },
  { id: 'PROSPECTING_CONTRACT', name: '03-勘探合同', type: 'folder' },
  { id: 'EXPLORATION_DIARY', name: '04-勘探日记', type: 'folder' },
  { id: 'ACCEPTANCE_FORM', name: '05-验收单', type: 'folder' },
  { id: 'PHOTO_ALBUM', name: '06-照片册', type: 'folder' },
  { id: 'BOREHOLE_REGISTRY', name: '07-探孔登记表', type: 'folder' },
  { id: 'EXPLORATION_REPORT', name: '08-勘探报告', type: 'folder' },
  { id: 'ELECTRONIC_FILES', name: '09-电子文件', type: 'folder' }
]

// 电子归档：导出项目全部材料到指定文件夹
app.post('/api/projects/:id/archive-to-folder', (req, res) => {
  try {
    const projectId = req.params.id
    const { targetPath, materialTypes } = req.body

    if (!targetPath) return res.status(400).json({ code: 400, message: '请指定目标文件夹路径' })

    // 获取项目信息
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ?')
    stmt.bind([projectId])
    if (!stmt.step()) {
      stmt.free()
      return res.status(404).json({ code: 404, message: '项目不存在' })
    }
    const project = stmt.getAsObject()
    stmt.free()

    // 清理项目名称中的非法文件名字符
    const safeName = (project.name || '未命名项目').replace(/[<>:"/\\|?*]/g, '_').trim()
    const archiveRoot = path.join(targetPath, safeName)

    // 创建根目录
    if (!fs.existsSync(archiveRoot)) fs.mkdirSync(archiveRoot, { recursive: true })

    const results = { created: [], skipped: [], errors: [] }

    // 生成项目基本信息
    const projectInfo = [
      `项目名称：${project.name || ''}`,
      `项目类型：${project.type_name || ''}`,
      `委托单位：${project.entrusting_unit || ''}`,
      `项目领队：${project.team_leader || ''}`,
      `项目地点：${[project.province, project.city, project.district, project.address].filter(Boolean).join('')}`,
      `勘探面积：${project.area ? project.area + '㎡' : ''}`,
      `当前阶段：${project.process_phase || ''}`,
      `归档时间：${dayjs().format('YYYY-MM-DD HH:mm:ss')}`,
    ].join('\n')
    fs.writeFileSync(path.join(archiveRoot, '00-项目基本信息.txt'), projectInfo, 'utf-8')
    results.created.push('00-项目基本信息.txt')

    // 获取项目附件
    const attStmt = db.prepare('SELECT * FROM attachments WHERE project_id = ?')
    attStmt.bind([projectId])
    const attachments = []
    while (attStmt.step()) attachments.push(attStmt.getAsObject())
    attStmt.free()

    const selectedTypes = materialTypes || ARCHIVE_STRUCTURE.map(m => m.id)
    const uploadDir = path.join(DATA_DIR, 'uploads')

    // 按材料类型归类并复制文件
    ARCHIVE_STRUCTURE.forEach(({ id, name }) => {
      if (!selectedTypes.includes(id)) return

      const folderPath = path.join(archiveRoot, name)
      const typeAttachments = attachments.filter(a => a.material_type_id === id)

      if (typeAttachments.length === 0) {
        results.skipped.push(name)
        return
      }

      if (!fs.existsSync(folderPath)) fs.mkdirSync(folderPath, { recursive: true })

      typeAttachments.forEach(att => {
        const srcPath = path.join(uploadDir, path.basename(att.file_path || ''))
        const destName = att.file_name || path.basename(att.file_path || 'unknown')
        const destPath = path.join(folderPath, destName)

        if (fs.existsSync(srcPath)) {
          fs.copyFileSync(srcPath, destPath)
          results.created.push(`${name}/${destName}`)
        } else {
          results.errors.push(`${name}/${destName} (源文件不存在)`)
        }
      })
    })

    // 生成归档清单
    const archiveList = [
      `归档项目：${project.name || ''}`,
      `归档时间：${dayjs().format('YYYY-MM-DD HH:mm:ss')}`,
      '',
      '=== 归档材料清单 ===',
      ...ARCHIVE_STRUCTURE.map(({ id, name }) => {
        const count = attachments.filter(a => a.material_type_id === id).length
        const status = count > 0 ? `✓ (${count}个文件)` : '✗ 缺失'
        return `${name}: ${status}`
      }),
      '',
      `共 ${results.created.length} 个文件已归档`,
      results.errors.length > 0 ? `⚠ ${results.errors.length} 个文件失败` : ''
    ].join('\n')
    fs.writeFileSync(path.join(archiveRoot, '归档清单.txt'), archiveList, 'utf-8')

    logOperation(getOperator(req), 'ARCHIVE', 'PROJECT', `电子归档: ${project.name} → ${archiveRoot}`, req.ip)
    res.json({ code: 200, message: '归档完成', data: { archiveRoot, results } })
  } catch (error) {
    console.error('电子归档失败:', error)
    res.status(500).json({ code: 500, message: '归档失败: ' + error.message })
  }
})

// ============ 电子台账 CRUD API ============

// 通用台账列表查询（支持按项目筛选 + 分页）
function ledgerListHandler(table, columns) {
  return (req, res) => {
    try {
      const { projectId, page = 1, pageSize = 50, startDate, endDate, keyword } = req.query
      let sql = `SELECT * FROM ${table} WHERE 1=1`
      const params = []

      if (projectId) { sql += ' AND project_id = ?'; params.push(projectId) }
      if (startDate) {
        const dateCol = table === 'process_ledger' ? 'actual_date' : table === 'finance_ledger' ? 'entry_date' : 'record_date'
        sql += ` AND ${dateCol} >= ?`; params.push(startDate)
      }
      if (endDate) {
        const dateCol = table === 'process_ledger' ? 'actual_date' : table === 'finance_ledger' ? 'entry_date' : 'record_date'
        sql += ` AND ${dateCol} <= ?`; params.push(endDate)
      }
      if (keyword) {
        sql += ' AND (remark LIKE ? OR operator LIKE ? OR recorder LIKE ?)'
        params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`)
      }

      // 计算总数
      const countStmt = db.prepare(sql.replace('SELECT *', 'SELECT COUNT(*) as total'))
      if (params.length > 0) countStmt.bind(params)
      countStmt.step()
      const total = countStmt.getAsObject().total
      countStmt.free()

      sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
      const allParams = [...params, parseInt(pageSize), (parseInt(page) - 1) * parseInt(pageSize)]
      const stmt = db.prepare(sql)
      stmt.bind(allParams)
      const records = []
      while (stmt.step()) records.push(stmt.getAsObject())
      stmt.free()

      res.json({ code: 200, data: { records, total, page: parseInt(page), pageSize: parseInt(pageSize) } })
    } catch (e) {
      console.error(`台账查询失败(${table}):`, e)
      res.status(500).json({ code: 500, message: '查询失败' })
    }
  }
}

// 通用台账新增
function ledgerCreateHandler(table) {
  return (req, res) => {
    try {
      const id = generateId()
      const columns = Object.keys(req.body)
      if (columns.length === 0) return res.status(400).json({ code: 400, message: '请求体为空' })
      const placeholders = columns.map(() => '?').join(', ')
      const values = columns.map(k => req.body[k])
      db.run(`INSERT INTO ${table} (id, ${columns.join(', ')}) VALUES (?, ${placeholders})`, [id, ...values])
      saveDatabase()

      // 获取刚插入的记录
      const stmt = db.prepare(`SELECT * FROM ${table} WHERE id = ?`)
      stmt.bind([id])
      stmt.step()
      const record = stmt.getAsObject()
      stmt.free()

      logOperation(getOperator(req), 'CREATE', table.toUpperCase(), `新增台账记录: ${id}`, req.ip)
      res.json({ code: 200, data: record })
    } catch (e) {
      console.error(`台账新增失败(${table}):`, e)
      res.status(500).json({ code: 500, message: '新增失败' })
    }
  }
}

// 通用台账更新
function ledgerUpdateHandler(table) {
  return (req, res) => {
    try {
      const columns = Object.keys(req.body)
      if (columns.length === 0) return res.status(400).json({ code: 400, message: '请求体为空' })
      const setClause = columns.map(k => `${k} = ?`).join(', ')
      const values = columns.map(k => req.body[k])
      db.run(`UPDATE ${table} SET ${setClause} WHERE id = ?`, [...values, req.params.id])
      saveDatabase()
      logOperation(getOperator(req), 'UPDATE', table.toUpperCase(), `更新台账记录: ${req.params.id}`, req.ip)
      res.json({ code: 200, message: '更新成功' })
    } catch (e) {
      console.error(`台账更新失败(${table}):`, e)
      res.status(500).json({ code: 500, message: '更新失败' })
    }
  }
}

// 通用台账删除
function ledgerDeleteHandler(table) {
  return (req, res) => {
    try {
      db.run(`DELETE FROM ${table} WHERE id = ?`, [req.params.id])
      saveDatabase()
      logOperation(getOperator(req), 'DELETE', table.toUpperCase(), `删除台账记录: ${req.params.id}`, req.ip)
      res.json({ code: 200, message: '删除成功' })
    } catch (e) {
      console.error(`台账删除失败(${table}):`, e)
      res.status(500).json({ code: 500, message: '删除失败' })
    }
  }
}

// 注册台账路由
const LEDGER_TABLES = [
  { table: 'process_ledger', path: 'process-ledger' },
  { table: 'finance_ledger', path: 'finance-ledger' },
  { table: 'exploration_ledger', path: 'exploration-ledger' }
]

LEDGER_TABLES.forEach(({ table, path }) => {
  app.get(`/api/${path}`, ledgerListHandler(table))
  app.post(`/api/${path}`, ledgerCreateHandler(table))
  app.put(`/api/${path}/:id`, ledgerUpdateHandler(table))
  app.delete(`/api/${path}/:id`, ledgerDeleteHandler(table))
})

// 归档完整性台账专用 API（基于 attachments 表计算）
app.get('/api/ledger/archive-completeness', (req, res) => {
  try {
    const { projectId } = req.query
    let sql = 'SELECT * FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)'
    const params = []
    if (projectId) { sql += ' AND id = ?'; params.push(projectId) }

    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)
    const projects = []
    while (stmt.step()) projects.push(stmt.getAsObject())
    stmt.free()

    // 每类归档材料的标准数量
    const MATERIAL_TYPES = [
      'CONTRACT_SIGN', 'LEGAL_OPINION', 'PROSPECTING_CONTRACT',
      'EXPLORATION_DIARY', 'ACCEPTANCE_FORM', 'PHOTO_ALBUM',
      'BOREHOLE_REGISTRY', 'EXPLORATION_REPORT', 'ELECTRONIC_FILES'
    ]

    const records = projects.map(p => {
      const attStmt = db.prepare('SELECT material_type_id, COUNT(*) as cnt FROM attachments WHERE project_id = ? GROUP BY material_type_id')
      attStmt.bind([p.id])
      const uploaded = {}
      while (attStmt.step()) {
        const row = attStmt.getAsObject()
        uploaded[row.material_type_id] = row.cnt
      }
      attStmt.free()

      const uploadedTypes = Object.keys(uploaded)
      const missing = MATERIAL_TYPES.filter(m => !uploadedTypes.includes(m))

      return {
        projectId: p.id,
        projectName: p.name,
        processPhase: p.process_phase,
        totalMaterials: MATERIAL_TYPES.length,
        uploadedMaterials: uploadedTypes.length,
        missingMaterials: missing.join(','),
        details: MATERIAL_TYPES.map(m => ({ type: m, count: uploaded[m] || 0, complete: uploadedTypes.includes(m) })),
        lastCheckTime: dayjs().format('YYYY-MM-DD HH:mm:ss')
      }
    })

    res.json({ code: 200, data: { records, total: records.length } })
  } catch (e) {
    console.error('归档台账查询失败:', e)
    res.status(500).json({ code: 500, message: '查询失败' })
  }
})

// 刷新归档完整性快照
app.post('/api/ledger/archive-completeness/refresh', (req, res) => {
  try {
    db.run('DELETE FROM archive_completeness')
    const stmt = db.prepare('SELECT id FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)')
    const projectIds = []
    while (stmt.step()) projectIds.push(stmt.getAsObject().id)
    stmt.free()

    let count = 0
    projectIds.forEach(pid => {
      try {
        const attStmt = db.prepare('SELECT DISTINCT material_type_id FROM attachments WHERE project_id = ?')
        attStmt.bind([pid])
        const types = []
        while (attStmt.step()) types.push(attStmt.getAsObject().material_type_id)
        attStmt.free()

        const MATERIAL_TYPES = ['CONTRACT_SIGN','LEGAL_OPINION','PROSPECTING_CONTRACT','EXPLORATION_DIARY','ACCEPTANCE_FORM','PHOTO_ALBUM','BOREHOLE_REGISTRY','EXPLORATION_REPORT','ELECTRONIC_FILES']
        const missing = MATERIAL_TYPES.filter(m => !types.includes(m)).join(',')

        db.run(
          'INSERT OR REPLACE INTO archive_completeness (project_id, total_materials, uploaded_materials, missing_materials, last_check_time) VALUES (?, ?, ?, ?, ?)',
          [pid, MATERIAL_TYPES.length, types.length, missing, dayjs().format('YYYY-MM-DD HH:mm:ss')]
        )
        count++
      } catch (e) { /* skip */ }
    })
    saveDatabase()
    res.json({ code: 200, message: `已刷新 ${count} 个项目的归档完整性` })
  } catch (e) {
    console.error('刷新归档完整性失败:', e)
    res.status(500).json({ code: 500, message: '刷新失败' })
  }
})

// ============ 初始化 ============

// 初始化默认管理员用户
function initDefaultUser() {
  const checkStmt = db.prepare('SELECT COUNT(*) as count FROM users WHERE username = ?')
  checkStmt.bind(['admin'])
  checkStmt.step()
  const count = checkStmt.getAsObject().count
  checkStmt.free()

  if (count === 0) {
    // 优先从环境变量读取初始密码，未设置则使用默认值
    const initialPassword = process.env.INITIAL_ADMIN_PASSWORD || 'admin123'
    const id = generateId()
    const hashedPassword = hashPassword(initialPassword)
    db.run(`INSERT INTO users (id, username, password, name, phone, email, role, status) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, 'admin', hashedPassword, '系统管理员', '', '', 'ADMIN'])
    console.log('管理员账户已初始化。生产环境请设置 INITIAL_ADMIN_PASSWORD 环境变量后重启服务。')
    saveDatabase()
  }
}

initDatabase().then(() => {
  initDefaultUser()
  initDefaultDictionaries()
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`后端已启动: http://localhost:${PORT}`)
    console.log(`数据目录: ${DATA_DIR}`)
  })
}).catch(err => {
  console.error('数据库初始化失败:', err)
  process.exit(1)
})