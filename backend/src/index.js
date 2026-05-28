const express = require('express')
const cors = require('cors')
const multer = require('multer')
const initSqlJs = require('sql.js')
const { v4: uuidv4 } = require('uuid')
const path = require('path')
const fs = require('fs')
const dayjs = require('dayjs')
const crypto = require('crypto')

const app = express()
const PORT = 3002

app.use(cors())
app.use(express.json({ verify: (req, res, buf) => {
  req.rawBody = buf
}}))
app.use(express.urlencoded({ extended: true, inflate: true }))
app.use('/uploads', express.static(path.join(__dirname, '../uploads')))

// 设置响应编码为UTF-8
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  next()
})

// 根路径
app.get('/', (req, res) => {
  res.json({ message: '考古勘探项目管理平台后端API', version: '1.0.0' })
})

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads')
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }
    cb(null, uploadDir)
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}${path.extname(file.originalname)}`
    cb(null, uniqueName)
  }
})
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024  // 100MB (doc limit, largest of our formats)
  }
})

const DB_PATH = path.join(__dirname, 'data.db')

const generateId = () => uuidv4()

const toProjectRow = (p) => {
  let businessProgress = null
  let constructionProgress = null
  try {
    businessProgress = p.business_progress ? JSON.parse(p.business_progress) : null
    constructionProgress = p.construction_progress ? JSON.parse(p.construction_progress) : null
  } catch (e) {}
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
    businessProgress,
    constructionProgress,
    isArchived: p.is_archived === 1,
    // 阶段时间字段（甘特图用）
    contractSignTime: p.contract_sign_time,
    surveyStartTime: p.survey_start_time,
    constructionStartTime: p.construction_start_time,
    reportSubmitTime: p.report_submit_time,
    archiveTime: p.archive_time
  }
}

const toAttachmentRow = (a) => ({
  fileId: a.id,
  fileName: a.file_name,
  fileSize: a.file_size,
  uploadTime: a.upload_time,
  uploadUser: a.upload_user,
  downloadUrl: `/uploads/${path.basename(a.file_path)}`,
  md5Hash: a.md5_hash,
  originalSize: a.original_size,
  integrityVerified: a.integrity_verified === 1
})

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

  // 增加阶段时间字段（甘特图用）
  const phaseColumns = [
    { name: 'contract_sign_time', sql: 'ALTER TABLE projects ADD COLUMN contract_sign_time TEXT' },
    { name: 'survey_start_time', sql: 'ALTER TABLE projects ADD COLUMN survey_start_time TEXT' },
    { name: 'construction_start_time', sql: 'ALTER TABLE projects ADD COLUMN construction_start_time TEXT' },
    { name: 'report_submit_time', sql: 'ALTER TABLE projects ADD COLUMN report_submit_time TEXT' },
    { name: 'archive_time', sql: 'ALTER TABLE projects ADD COLUMN archive_time TEXT' }
  ]
  phaseColumns.forEach(col => {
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
    { name: 'integrity_verified', sql: 'ALTER TABLE attachments ADD COLUMN integrity_verified INTEGER DEFAULT 0' }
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

  saveDatabase()
  console.log('Database initialized')
}

function saveDatabase() {
  if (db) {
    const data = db.export()
    fs.writeFileSync(DB_PATH, Buffer.from(data))
  }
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
    const { page = 1, pageSize = 20, keyword, includeArchived, status, type, entrustingUnit, personnel, location, commissionStartTime, commissionEndTime, sortField, sortOrder } = req.query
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
      // location 可以是逗号分隔的多个区域名
      const locs = location.split(',').filter(Boolean)
      if (locs.length > 0) {
        const locConditions = locs.map(() => '(province LIKE ? OR city LIKE ? OR district LIKE ? OR address LIKE ?)')
        sql += ` AND (${locConditions.join(' OR ')})`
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

    // 排序
    const allowedSortFields = { commissionTime: 'commission_time', createdAt: 'created_at', name: 'name', area: 'area', processPhase: 'process_phase', urgency: 'urgency' }
    const sortCol = allowedSortFields[sortField] || 'created_at'
    const sortDir = sortOrder === 'ascending' ? 'ASC' : sortOrder === 'descending' ? 'DESC' : 'DESC'
    sql += ` ORDER BY ${sortCol} ${sortDir}`

    // 计算总数
    let countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total')
    const countStmt = db.prepare(countSql)
    if (params.length > 0) countStmt.bind(params)
    countStmt.step()
    const count = countStmt.getAsObject().total
    countStmt.free()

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

    res.json({ code: 200, message: 'success', data: { records: projects, total: count, page: parseInt(page), pageSize: parseInt(pageSize) } })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '获取项目列表失败' })
  }
})

// ============ 统计API兼容路径 ============

app.get('/api/statistics', (req, res) => {
  try {
    let total = 0, normal = 0
    let stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0')
    stmt.step(); total = stmt.getAsObject().count; stmt.free()
    stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND status = 1')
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
    const stmt = db.prepare('SELECT * FROM projects WHERE is_archived = 0 ORDER BY created_at DESC')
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
      '委托单位': p.entrustingUnit,
      '地方文保所': p.localHeritageOffice,
      '建设单位': p.constructionUnit,
      '项目领队': p.teamLeader,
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

    const countStmt = db.prepare('SELECT COUNT(*) as total FROM projects WHERE is_archived = 1')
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

app.get('/api/projects/:id', (req, res) => {
  try {
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ?')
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
    const { name, type, typeName, commissionTime, province, city, district, address, area, remark, entrustingUnit, localHeritageOffice, constructionUnit, teamLeader, businessProgress, constructionProgress, status = 1, urgency = 1, processPhase = 1 } = req.body

    // Convert undefined to null for sql.js binding
    const safeVal = (v) => (v === undefined ? null : v)

    const sql = `INSERT INTO projects (id, name, type, type_name, commission_time, province, city, district, address, area, remark, status, urgency, process_phase, entrusting_unit, local_heritage_office, construction_unit, team_leader, business_progress, construction_progress)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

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
      constructionProgress ? JSON.stringify(constructionProgress) : null
    ]

    db.run(sql, params)
    saveDatabase()
    res.json({ code: 200, message: '创建成功', data: { projectId: id } })
  } catch (error) {
    console.error('Create project error:', error)
    res.status(500).json({ code: 500, message: '创建项目失败' })
  }
})

app.put('/api/projects/:id', (req, res) => {
  try {
    const { name, type, typeName, commissionTime, province, city, district, address, area, remark, status, urgency, processPhase, entrustingUnit, localHeritageOffice, constructionUnit, teamLeader, businessProgress, constructionProgress, contractSignTime, surveyStartTime, constructionStartTime, reportSubmitTime, archiveTime } = req.body

    const sql = `UPDATE projects SET name = ?, type = ?, type_name = ?, commission_time = ?, province = ?, city = ?, district = ?, address = ?, area = ?, remark = ?, status = ?, urgency = ?, process_phase = ?, entrusting_unit = ?, local_heritage_office = ?, construction_unit = ?, team_leader = ?, business_progress = ?, construction_progress = ?, contract_sign_time = ?, survey_start_time = ?, construction_start_time = ?, report_submit_time = ?, archive_time = ?, updated_at = datetime('now') WHERE id = ?`

    const params = [name, type, typeName, commissionTime, province, city, district, address, area, remark, status, urgency, processPhase, entrustingUnit, localHeritageOffice, constructionUnit, teamLeader, businessProgress ? JSON.stringify(businessProgress) : null, constructionProgress ? JSON.stringify(constructionProgress) : null, contractSignTime || null, surveyStartTime || null, constructionStartTime || null, reportSubmitTime || null, archiveTime || null, req.params.id]

    db.run(sql, params)
    saveDatabase()
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    console.error('Error:', error)
    res.status(500).json({ code: 500, message: '更新项目失败' })
  }
})

app.delete('/api/projects/:id', (req, res) => {
  try {
    // 软删除：设置 is_deleted = 1 和 deleted_at 时间戳
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
    db.run('UPDATE projects SET is_deleted = 1, deleted_at = ? WHERE id = ?', [now, req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '删除成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '删除失败' })
  }
})

app.get('/api/projects/statistics/summary', (req, res) => {
  try {
    let total = 0, normal = 0
    let stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0')
    stmt.step(); total = stmt.getAsObject().count; stmt.free()
    stmt = db.prepare('SELECT COUNT(*) as count FROM projects WHERE is_archived = 0 AND status = 1')
    stmt.step(); normal = stmt.getAsObject().count; stmt.free()
    res.json({ code: 200, message: 'success', data: { total, normal, abnormal: total - normal } })
  } catch (error) {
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
      { header: '委托单位', key: 'entrustingUnit', width: 30 },
      { header: '地方文保所', key: 'localHeritageOffice', width: 30 },
      { header: '建设单位', key: 'constructionUnit', width: 30 },
      { header: '项目领队', key: 'teamLeader', width: 15 },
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
        entrustingUnit: '浙江省文物考古研究所',
        localHeritageOffice: '杭州市文物局',
        constructionUnit: '杭州良渚古城资产经营管理有限公司',
        teamLeader: '张三',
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
    worksheet['L1'] = { t: 's', v: '委托单位' }
    worksheet['M1'] = { t: 's', v: '地方文保所' }
    worksheet['N1'] = { t: 's', v: '建设单位' }
    worksheet['O1'] = { t: 's', v: '项目领队' }
    worksheet['P1'] = { t: 's', v: '紧急程度' }
    worksheet['Q1'] = { t: 's', v: '所处阶段' }
    worksheet['R1'] = { t: 's', v: '总金额' }
    worksheet['S1'] = { t: 's', v: '已收款' }
    worksheet['T1'] = { t: 's', v: '收款进度' }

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

        const sql = `INSERT INTO projects (id, name, type, type_name, commission_time, start_time, end_time, province, city, district, address, area, remark, status, urgency, process_phase, entrusting_unit, local_heritage_office, construction_unit, team_leader, business_progress, construction_progress)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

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
          row['委托单位'] || '',
          row['地方文保所'] || '',
          row['建设单位'] || '',
          row['项目领队'] || '',
          JSON.stringify(businessProgress),
          JSON.stringify(constructionProgress)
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

// 上传附件
app.post('/api/attachments', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请上传文件' })
    }

    const id = generateId()
    const { project_id, material_type_id, version } = req.body
    const file = req.file

    db.run(`INSERT INTO attachments (id, project_id, material_type_id, file_name, file_size, file_path, file_type, version, upload_time, upload_user, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, project_id, material_type_id, file.originalname, file.size, file.path, file.mimetype, version || 'v1.0', dayjs().format('YYYY-MM-DD HH:mm:ss'), '当前用户', dayjs().format('YYYY-MM-DD HH:mm:ss')])

    saveDatabase()
    res.json({
      code: 200,
      message: '上传成功',
      data: {
        fileId: id,
        fileName: file.originalname,
        fileSize: file.size,
        filePath: file.path,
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
      const path = stmt.getAsObject().file_path
      stmt.free()
      if (path && fs.existsSync(path)) fs.unlinkSync(path)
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
      res.download(filePath)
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

    // 计算文件MD5
    const fileBuffer = fs.readFileSync(file.path)
    const md5Hash = crypto.createHash('md5').update(fileBuffer).digest('hex')

    db.run(`INSERT INTO attachments (id, project_id, material_type_id, file_name, file_size, file_path, file_type, version, upload_time, upload_user, md5_hash, original_size, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, projectId, materialTypeId, file.originalname, file.size, file.path, file.mimetype, version || 'v1.0', dayjs().format('YYYY-MM-DD HH:mm:ss'), '当前用户', md5Hash, file.size, dayjs().format('YYYY-MM-DD HH:mm:ss')])

    saveDatabase()
    res.json({
      code: 200,
      message: '上传成功',
      data: { fileId: id, fileName: file.originalname, fileSize: file.size, downloadUrl: `/uploads/${file.filename}`, md5Hash: md5Hash }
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
    const { keyword } = req.query
    let sql = 'SELECT * FROM contacts WHERE 1=1'
    const params = []
    if (keyword) {
      sql += ' AND (name LIKE ? OR unit LIKE ?)'
      params.push(`%${keyword}%`, `%${keyword}%`)
    }
    sql += ' ORDER BY created_at DESC'
    const stmt = db.prepare(sql)
    if (params.length > 0) stmt.bind(params)
    const contacts = []
    while (stmt.step()) contacts.push(stmt.getAsObject())
    stmt.free()
    res.json({ code: 200, message: 'success', data: contacts })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取通讯录失败' })
  }
})

// 添加联系人
app.post('/api/address-book', (req, res) => {
  try {
    const id = generateId()
    const { name, unit, position, phone, email, remark } = req.body
    db.run(`INSERT INTO contacts (id, name, unit, position, phone, email, remark) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, name, unit, position, phone, email, remark])
    saveDatabase()
    res.json({ code: 200, message: '添加成功', data: { id } })
  } catch (error) {
    res.status(500).json({ code: 500, message: '添加失败' })
  }
})

// 更新联系人
app.put('/api/address-book/:id', (req, res) => {
  try {
    const { name, unit, position, phone, email, remark } = req.body
    db.run(`UPDATE contacts SET name = ?, unit = ?, position = ?, phone = ?, email = ?, remark = ? WHERE id = ?`,
      [name, unit, position, phone, email, remark, req.params.id])
    saveDatabase()
    res.json({ code: 200, message: '更新成功' })
  } catch (error) {
    res.status(500).json({ code: 500, message: '更新失败' })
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

app.get('/api/users', (req, res) => {
  try {
    const stmt = db.prepare('SELECT id, username, name, role, created_at FROM users')
    const users = []
    while (stmt.step()) {
      const u = stmt.getAsObject()
      users.push({ id: u.id, username: u.username, name: u.name, role: u.role, createdAt: u.created_at })
    }
    stmt.free()
    res.json({ code: 200, message: 'success', data: users })
  } catch (error) {
    res.status(500).json({ code: 500, message: '获取用户列表失败' })
  }
})

app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body
    const stmt = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?')
    stmt.bind([username, password])
    if (stmt.step()) {
      const user = stmt.getAsObject()
      stmt.free()
      res.json({ code: 200, message: '登录成功', data: { token: 'mock_token_' + Date.now(), userInfo: { id: user.id, name: user.name, role: user.role } } })
    } else {
      stmt.free()
      res.status(401).json({ code: 401, message: '用户名或密码错误' })
    }
  } catch (error) {
    res.status(500).json({ code: 500, message: '登录失败' })
  }
})

app.post('/api/auth/logout', (req, res) => {
  res.json({ code: 200, message: '登出成功' })
})

app.get('/api/health', (req, res) => {
  res.json({ code: 200, message: 'ok', data: { timestamp: dayjs().format('YYYY-MM-DD HH:mm:ss') } })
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
    db.run('UPDATE projects SET is_archived = 1, updated_at = ? WHERE id = ?', [archivedTime, req.params.id])
    saveDatabase()

    res.json({ code: 200, message: '归档成功', data: { canArchive: true, archivedTime } })
  } catch (error) {
    console.error('归档失败:', error)
    res.status(500).json({ code: 500, message: '归档失败' })
  }
})

app.post('/api/projects/:id/unarchive', (req, res) => {
  try {
    db.run('UPDATE projects SET is_archived = 0, updated_at = ? WHERE id = ?', [dayjs().format('YYYY-MM-DD HH:mm:ss'), req.params.id])
    saveDatabase()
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
        db.run('INSERT INTO contacts (id, name, unit, position, phone, email, remark) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, c.name || '', c.unit || '', c.position || '', c.phone || '', c.email || '', c.remark || ''])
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
        db.run('INSERT INTO contacts (id, name, unit, position, phone, email, remark) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, name, unit, row['职位'] || '', row['电话'] || '', row['邮箱'] || '', row['备注'] || ''])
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

// 初始化默认管理员用户
function initDefaultUser() {
  const checkStmt = db.prepare('SELECT COUNT(*) as count FROM users WHERE username = ?')
  checkStmt.bind(['admin'])
  checkStmt.step()
  const count = checkStmt.getAsObject().count
  checkStmt.free()

  if (count === 0) {
    const id = generateId()
    db.run(`INSERT INTO users (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)`,
      [id, 'admin', 'admin123', '系统管理员', 'ADMIN'])
    console.log('默认管理员账户: admin / admin123')
    saveDatabase()
  }
}

initDatabase().then(() => {
  initDefaultUser()
  app.listen(PORT, () => {
    console.log(`后端服务已启动: http://localhost:${PORT}`)
    console.log(`数据库文件: ${DB_PATH}`)
  })
}).catch(err => {
  console.error('数据库初始化失败:', err)
  process.exit(1)
})