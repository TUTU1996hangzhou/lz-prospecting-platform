/**
 * 真实数据导入脚本
 * 从素材/目录下的Excel文件导入真实项目数据，替换掉seed-projects.js编造的假数据
 *
 * 数据源:
 *   1. 素材/database_export.xlsx — 早期数据库导出（7个项目 + 13个联系人 + 3个用户）
 *   2. 素材/2026年考古勘探项目(2).xlsx — 原始项目登记表（34个项目）
 *
 * 用法: cd backend && node seed-real-data.js
 */

const initSqlJs = require('sql.js')
const path = require('path')
const fs = require('fs')
const XLSX = require('xlsx')
const crypto = require('crypto')

const DB_PATH = path.join(__dirname, 'src', 'data.db')
const EXCEL_EXPORT = path.join(__dirname, '..', '..', '素材', 'database_export.xlsx')
const EXCEL_PROJECTS = path.join(__dirname, '..', '..', '素材', '2026年考古勘探项目(2).xlsx')

// ========== 工具函数 ==========

function generateId() {
  return crypto.randomUUID()
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  // 注意：必须与后端 index.js 中 hashPassword 的顺序一致：password + salt
  const hash = crypto.createHash('sha256').update(password + salt).digest('hex')
  return `${salt}:${hash}`
}

/** 解析各种日期格式为 YYYY-MM-DD HH:mm:ss */
function parseDate(val) {
  if (!val) return null
  if (val instanceof Date) {
    return val.toISOString().replace('T', ' ').substring(0, 19)
  }
  const s = String(val).trim()
  if (!s || s === '/' || s === '-') return null

  // 处理 "2026.02.28" 格式
  const dotMatch = s.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/)
  if (dotMatch) {
    return `${dotMatch[1]}-${dotMatch[2].padStart(2, '0')}-${dotMatch[3].padStart(2, '0')}`
  }

  // 处理 "3.19入场勘探" 这种混合文本 — 提取日期部分
  const mixedMatch = s.match(/^(\d{1,2})\.(\d{1,2})/)
  if (mixedMatch) {
    // 假设是当前年份
    const year = new Date().getFullYear()
    return `${year}-${mixedMatch[1].padStart(2, '0')}-${mixedMatch[2].padStart(2, '0')}`
  }

  // 处理 "2026-03-05" 格式
  const dashMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (dashMatch) {
    return `${dashMatch[1]}-${dashMatch[2].padStart(2, '0')}-${dashMatch[3].padStart(2, '0')}`
  }

  // 处理 "2026/03/05" 格式
  const slashMatch = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/)
  if (slashMatch) {
    return `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`
  }

  return null
}

/** 从文本中提取面积数字 */
function extractArea(text) {
  if (!text) return null
  const match = String(text).match(/([\d,.]+)\s*(?:平方米|m²|㎡)/i)
  if (match) return parseFloat(match[1].replace(/,/g, ''))
  return null
}

/** 从"合同签署方"解析委托单位和施工单位 */
function parseContractParties(text) {
  if (!text) return { entrustingUnit: null, constructionUnit: null }
  const lines = text.split(/\n/).map(l => l.trim())
  let entrustingUnit = null
  let constructionUnit = null
  for (const line of lines) {
    if (line.startsWith('甲方：') || line.startsWith('甲方:')) {
      entrustingUnit = line.replace(/^甲方[：:]/, '').trim()
    } else if (line.startsWith('乙方：') || line.startsWith('乙方:')) {
      constructionUnit = line.replace(/^乙方[：:]/, '').trim()
    }
  }
  return { entrustingUnit, constructionUnit }
}

/** 解析"项目地点"为 city + district */
function parseLocation(text) {
  if (!text) return { city: null, district: null }
  // 去掉"市"、"县"、"区"等后缀来分割
  // 例如 "金华市经济开发区" -> city=金华市, district=经济开发区
  // 例如 "金华市武义县" -> city=金华市, district=武义县
  const match = text.match(/^(.{2,3}?(?:市|州))(.+)$/)
  if (match) {
    return { city: match[1], district: match[2] }
  }
  return { city: text, district: null }
}

// ========== 主逻辑 ==========

async function main() {
  console.log('=== 真实数据导入脚本 ===\n')

  // 检查文件是否存在
  if (!fs.existsSync(EXCEL_EXPORT)) {
    console.error('未找到:', EXCEL_EXPORT)
    process.exit(1)
  }
  if (!fs.existsSync(EXCEL_PROJECTS)) {
    console.error('未找到:', EXCEL_PROJECTS)
    process.exit(1)
  }

  // 初始化数据库
  const SQL = await initSqlJs()
  const fileBuffer = fs.readFileSync(DB_PATH)
  const db = new SQL.Database(fileBuffer)

  // ========== 第1步：清空假数据 ==========
  console.log('[1/5] 清空现有假数据...')
  db.run('DELETE FROM project_boundaries')
  db.run('DELETE FROM events')
  db.run('DELETE FROM attachments')
  db.run('DELETE FROM projects')
  db.run('DELETE FROM contacts')
  // 保留 admin 用户，删除其他
  db.run("DELETE FROM users WHERE username != 'admin'")
  console.log('  已清空 projects, events, attachments, contacts, 非admin users\n')

  // ========== 第2步：从 database_export 导入用户 ==========
  console.log('[2/5] 导入用户...')
  const exportWb = XLSX.readFile(EXCEL_EXPORT)

  const usersSheet = exportWb.Sheets['users']
  const usersData = XLSX.utils.sheet_to_json(usersSheet, { header: 1 })
  const userHeaders = usersData[0]
  let userCount = 0
  for (let i = 1; i < usersData.length; i++) {
    const row = usersData[i]
    if (!row || !row[0]) continue
    const obj = {}
    userHeaders.forEach((h, idx) => { obj[h] = row[idx] })

    const username = obj['用户名']
    if (username === 'admin') continue // 已存在

    const id = obj['主键ID'] || generateId()
    const password = hashPassword(String(obj['密码'] || '123456'))
    const name = obj['姓名/昵称'] || username
    const role = obj['角色'] || 'USER'
    const phone = obj['phone'] || null
    const email = obj['email'] || null
    const status = obj['status'] !== undefined ? obj['status'] : 1

    db.run(
      'INSERT OR IGNORE INTO users (id, username, password, name, role, phone, email, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, username, password, name, role, phone, email, status, new Date().toISOString()]
    )
    userCount++
  }
  console.log(`  导入 ${userCount} 个用户\n`)

  // ========== 第3步：从 database_export 导入联系人 ==========
  console.log('[3/5] 导入联系人...')
  const contactsSheet = exportWb.Sheets['contacts']
  const contactsData = XLSX.utils.sheet_to_json(contactsSheet, { header: 1 })
  const contactHeaders = contactsData[0]
  let contactCount = 0
  for (let i = 1; i < contactsData.length; i++) {
    const row = contactsData[i]
    if (!row || !row[0]) continue
    const obj = {}
    contactHeaders.forEach((h, idx) => { obj[h] = row[idx] })

    const id = obj['主键ID'] || generateId()
    const name = obj['姓名']
    const unit = obj['单位'] || null
    const position = obj['职位'] || null
    const phone = obj['电话'] || null
    const email = obj['邮箱'] || null
    const remark = obj['备注'] || null

    // 根据单位推断联系人类型
    let type = 0
    if (unit) {
      if (unit.includes('文物考古') || unit.includes('文保')) type = 2
      else if (unit.includes('建设') || unit.includes('城投') || unit.includes('交通')) type = 4
    }

    db.run(
      'INSERT OR IGNORE INTO contacts (id, name, unit, position, phone, email, remark, type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, name, unit, position, phone, email, remark, type, new Date().toISOString()]
    )
    contactCount++
  }
  console.log(`  导入 ${contactCount} 个联系人\n`)

  // ========== 第4步：导入项目 ==========
  console.log('[4/6] 导入项目...')

  // 4a. 从 database_export 导入已有项目（已录入系统的7个）
  const projectsSheet = exportWb.Sheets['projects']
  const projectsData = XLSX.utils.sheet_to_json(projectsSheet, { header: 1 })
  const projectHeaders = projectsData[0]
  let projectCount = 0

  for (let i = 1; i < projectsData.length; i++) {
    const row = projectsData[i]
    if (!row || !row[0]) continue
    const obj = {}
    projectHeaders.forEach((h, idx) => { obj[h] = row[idx] })

    const id = obj['主键ID'] || generateId()
    db.run(
      `INSERT OR IGNORE INTO projects (
        id, name, type, type_name, commission_time, start_time, end_time,
        province, city, district, address, area, remark, status, urgency,
        process_phase, entrusting_unit, local_heritage_office, construction_unit,
        team_leader, business_progress, construction_progress, is_archived,
        created_at, updated_at, contract_sign_time, survey_start_time,
        construction_start_time, report_submit_time, archive_time,
        is_deleted, project_dispatch_time, project_completion_time,
        project_acceptance_time, approval_time, invoice_time
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, obj['项目名称'], obj['项目类型编码'] || 'PROSPECTING', obj['项目类型名称'] || '考古勘探项目',
        obj['委托时间'] || null, obj['开始时间'] || null, obj['结束时间'] || null,
        obj['省份'] || '浙江省', obj['城市'] || null, obj['区县'] || null,
        obj['详细地址'] || null, obj['面积(m²)'] || null, obj['备注'] || null,
        obj['项目状态'] !== undefined ? obj['项目状态'] : 1,
        obj['紧急程度'] !== undefined ? obj['紧急程度'] : 1,
        obj['流程阶段'] || 1, obj['委托单位'] || null, obj['本地文物局'] || null,
        obj['施工单位'] || null, obj['项目组长'] || null,
        obj['商务进度(JSON)'] || null, obj['施工进度(JSON)'] || null,
        obj['是否归档'] || 0, obj['创建时间'] || new Date().toISOString(),
        obj['更新时间'] || new Date().toISOString(),
        obj['合同签订时间'] || null, obj['现场踏勘时间'] || null,
        obj['进场勘探时间'] || null, obj['报告审核时间'] || null,
        obj['结款归档时间'] || null, 0,
        obj['项目派工时间'] || null, obj['项目完工时间'] || null,
        obj['项目验收时间'] || null, obj['审批时间'] || null, obj['开票时间'] || null
      ]
    )
    projectCount++
  }
  console.log(`  从 database_export 导入 ${projectCount} 个项目`)

  // 4b. 从原始登记表导入剩余项目
  const regWb = XLSX.readFile(EXCEL_PROJECTS)
  const regSheet = regWb.Sheets[regWb.SheetNames[0]]
  const regData = XLSX.utils.sheet_to_json(regSheet, { header: 1 })
  const regHeaders = regData[1] // 第2行是表头（第1行是标题行）

  // 已导入的项目名称集合（去重用）
  const existingNames = new Set()
  const existStmt = db.prepare('SELECT name FROM projects')
  while (existStmt.step()) existingNames.add(existStmt.getAsObject().name)
  existStmt.free()

  // 表头索引映射
  const hIdx = {}
  regHeaders.forEach((h, idx) => { hIdx[h] = idx })

  let regCount = 0
  for (let i = 2; i < regData.length; i++) {
    const row = regData[i]
    if (!row || !row[0]) continue

    const name = row[hIdx['合同名称']]
    if (!name) continue
    // 跳过已导入的项目
    if (existingNames.has(name)) continue

    const commissionTime = parseDate(row[hIdx['委托时间']])
    const contractSignTime = parseDate(row[hIdx['合同签订日期']])
    const surveyTime = parseDate(row[hIdx['现场踏查日期']])
    const entryTime = parseDate(row[hIdx['进场时间']])
    const completionTime = parseDate(row[hIdx['完工时间']])
    const acceptanceTime = parseDate(row[hIdx['项目验收时间']])
    const reportTime = parseDate(row[hIdx['勘探报告提交']])
    const invoiceTime = parseDate(row[hIdx['发票开具时间']])
    const paymentTime = parseDate(row[hIdx['收款时间']])

    const location = parseLocation(row[hIdx['项目地点']])
    const parties = parseContractParties(row[hIdx['合同签署方']])
    const amount = row[hIdx['金额']] || null
    const teamLeader = row[hIdx['经办人']] || null
    const remark = row[hIdx['备注']] || null
    const area = extractArea(remark)

    // 判断项目进度阶段
    let processPhase = 1
    let isArchived = 0
    if (paymentTime) { processPhase = 10; isArchived = 1 }
    else if (invoiceTime) processPhase = 9
    else if (reportTime) processPhase = 7
    else if (acceptanceTime) processPhase = 6
    else if (completionTime) processPhase = 5
    else if (entryTime) processPhase = 3
    else if (surveyTime) processPhase = 2

    // 商务进度
    const businessProgress = amount ? JSON.stringify({ totalAmount: amount, receivedAmount: 0, paymentProgress: 0 }) : null

    // 施工进度
    let constructionProgress = null
    if (area && completionTime) {
      constructionProgress = JSON.stringify({ surveyProgress: 100, exploredArea: area })
    } else if (area && entryTime) {
      constructionProgress = JSON.stringify({ surveyProgress: 50, exploredArea: Math.round(area * 0.5) })
    }

    const id = generateId()
    const now = new Date().toISOString()

    db.run(
      `INSERT INTO projects (
        id, name, type, type_name, commission_time,
        province, city, district, area, remark, status, urgency,
        process_phase, entrusting_unit, construction_unit,
        team_leader, business_progress, construction_progress, is_archived,
        created_at, updated_at, contract_sign_time, survey_start_time,
        construction_start_time, report_submit_time, archive_time,
        is_deleted, project_completion_time, project_acceptance_time, invoice_time
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, name, 'PROSPECTING', '考古勘探项目', commissionTime,
        '浙江省', location.city, location.district, area, remark, 1, 1,
        processPhase, parties.entrustingUnit, parties.constructionUnit,
        teamLeader, businessProgress, constructionProgress, isArchived,
        now, now, contractSignTime, surveyTime,
        entryTime, reportTime, paymentTime,
        0, completionTime, acceptanceTime, invoiceTime
      ]
    )

    existingNames.add(name)
    regCount++
  }
  console.log(`  从登记表导入 ${regCount} 个项目`)
  console.log(`  共导入 ${projectCount + regCount} 个项目\n`)

  // ========== 第5步：从登记表补充时间数据并生成事件 ==========
  console.log('[5/6] 补充时间数据并生成事件...')

  // 从登记表读取时间数据
  const regWb2 = XLSX.readFile(EXCEL_PROJECTS)
  const regSheet2 = regWb2.Sheets[regWb2.SheetNames[0]]
  const regData2 = XLSX.utils.sheet_to_json(regSheet2, { header: 1 })
  const regHeaders2 = regData2[1]
  const hIdx2 = {}
  regHeaders2.forEach((h, idx) => { hIdx2[h] = idx })

  // 更新已导入项目的时间字段
  let updatedCount = 0
  for (let i = 2; i < regData2.length; i++) {
    const row = regData2[i]
    if (!row || !row[hIdx2['合同名称']]) continue
    const name = row[hIdx2['合同名称']]

    const contractSignTime = parseDate(row[hIdx2['合同签订日期']])
    const surveyTime = parseDate(row[hIdx2['现场踏查日期']])
    const entryTime = parseDate(row[hIdx2['进场时间']])
    const completionTime = parseDate(row[hIdx2['完工时间']])
    const acceptanceTime = parseDate(row[hIdx2['项目验收时间']])
    const reportTime = parseDate(row[hIdx2['勘探报告提交']])
    const invoiceTime = parseDate(row[hIdx2['发票开具时间']])
    const paymentTime = parseDate(row[hIdx2['收款时间']])

    const fields = []
    const params = []
    if (contractSignTime) { fields.push('contract_sign_time = ?'); params.push(contractSignTime) }
    if (surveyTime) { fields.push('survey_start_time = ?'); params.push(surveyTime) }
    if (entryTime) { fields.push('construction_start_time = ?'); params.push(entryTime) }
    if (completionTime) { fields.push('project_completion_time = ?'); params.push(completionTime) }
    if (acceptanceTime) { fields.push('project_acceptance_time = ?'); params.push(acceptanceTime) }
    if (reportTime) { fields.push('report_submit_time = ?'); params.push(reportTime) }
    if (invoiceTime) { fields.push('invoice_time = ?'); params.push(invoiceTime) }
    if (paymentTime) { fields.push('archive_time = ?'); params.push(paymentTime) }

    if (fields.length > 0) {
      params.push(name)
      db.run(`UPDATE projects SET ${fields.join(', ')} WHERE name = ?`, params)
      updatedCount++
    }
  }
  console.log(`  更新了 ${updatedCount} 个项目的时间字段`)

  // 清空旧事件，重新生成
  db.run('DELETE FROM events')
  let eventCount = 0
  const allProjectsStmt = db.prepare('SELECT id, name, contract_sign_time, survey_start_time, construction_start_time, project_completion_time, project_acceptance_time, report_submit_time, invoice_time, archive_time, process_phase FROM projects')
  while (allProjectsStmt.step()) {
    const p = allProjectsStmt.getAsObject()
    const now = new Date().toISOString()
    const events = [
      { time: p.contract_sign_time, type: 'CONTRACT', desc: '合同签订' },
      { time: p.survey_start_time, type: 'SITE_SURVEY', desc: '现场踏勘' },
      { time: p.construction_start_time, type: 'PROSPECTING', desc: '进场勘探' },
      { time: p.project_completion_time, type: 'OTHER', desc: '项目完工' },
      { time: p.project_acceptance_time, type: 'OTHER', desc: '项目验收' },
      { time: p.report_submit_time, type: 'REPORT_SUBMIT', desc: '勘探报告提交' },
      { time: p.invoice_time, type: 'OTHER', desc: '发票开具' },
      { time: p.archive_time, type: 'PAYMENT', desc: '收款完成' }
    ]
    for (const evt of events) {
      if (evt.time) {
        db.run(
          'INSERT INTO events (id, project_id, event, progress, remark, create_time, create_user, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [generateId(), p.id, evt.type, (p.process_phase || 1) * 10, evt.desc, evt.time, 'system', now]
        )
        eventCount++
      }
    }
  }
  allProjectsStmt.free()
  console.log(`  生成 ${eventCount} 条事件记录\n`)

  // ========== 第6步：保存数据库 ==========
  console.log('[6/6] 保存数据库...')
  const data = db.export()
  const buffer = Buffer.from(data)
  fs.writeFileSync(DB_PATH, buffer)
  db.close()

  console.log('\n=== 导入完成 ===')
  console.log(`数据库路径: ${DB_PATH}`)
  console.log(`文件大小: ${(buffer.length / 1024).toFixed(1)} KB`)
}

main().catch(err => {
  console.error('导入失败:', err)
  process.exit(1)
})
