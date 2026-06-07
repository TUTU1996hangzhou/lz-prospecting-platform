// migrate-phases.mjs
// 良渚勘探平台 - 阶段体系迁移脚本
// 执行方式：node migrate-phases.mjs
// 前置条件：已在 lz-prospecting-platform 目录下运行

import initSqlJs from 'sql.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const DB_PATH = path.join(__dirname, 'server/src/data.db')
const BACKUP_PATH = path.join(__dirname, 'server/src', `data_backup_${Date.now()}.db`)
const LOG_PATH = path.join(__dirname, 'migration-log.json')

async function migrate() {
  // 1. 检查数据库是否存在
  if (!fs.existsSync(DB_PATH)) {
    console.error(`❌ 数据库文件不存在: ${DB_PATH}`)
    process.exit(1)
  }

  const SQL = await initSqlJs()

  // 2. 备份原始数据库
  fs.copyFileSync(DB_PATH, BACKUP_PATH)
  console.log(`✅ 数据库已备份到: ${BACKUP_PATH}`)

  // 3. 加载数据库
  const buffer = fs.readFileSync(DB_PATH)
  const db = new SQL.Database(buffer)

  // ========== 第一部分：字典表初始化 ==========
  console.log('\n===== 字典表初始化 =====')

  // 删除旧的「项目阶段」字典（旧10条）
  db.run("DELETE FROM dictionaries WHERE dict_type = '项目阶段'")
  console.log('🗑️  已删除旧「项目阶段」字典条目')

  // 删除可能已存在的新字典（防重复运行）
  for (let i = 1; i <= 5; i++) {
    db.run(`DELETE FROM dictionaries WHERE dict_type = '阶段子状态_${i}'`)
  }
  db.run("DELETE FROM dictionaries WHERE dict_type = '阶段颜色'")

  const insertDict = (dictType, label, value, sortOrder) => {
    db.run(
      "INSERT INTO dictionaries (id, dict_type, item_label, item_value, sort_order) VALUES (lower(hex(randomblob(16))), ?, ?, ?, ?)",
      [dictType, label, String(value), sortOrder]
    )
  }

  // 插入5大阶段
  const phases = [
    ['项目阶段', '合同签订', 1, 1],
    ['项目阶段', '现场踏勘', 2, 2],
    ['项目阶段', '进场勘探', 3, 3],
    ['项目阶段', '报告审核', 4, 4],
    ['项目阶段', '结款归档', 5, 5],
  ]
  phases.forEach(([t, l, v, s]) => insertDict(t, l, v, s))
  console.log(`✅ 已插入 5 条「项目阶段」字典`)

  // 插入子状态
  const subStatuses = [
    ['阶段子状态_1', '待签订', 1, 1], ['阶段子状态_1', '已签订', 2, 2],
    ['阶段子状态_2', '待踏勘', 3, 1], ['阶段子状态_2', '踏勘完成', 4, 2],
    ['阶段子状态_3', '待审批', 5, 1], ['阶段子状态_3', '勘探中', 6, 2],
    ['阶段子状态_3', '勘探完工', 7, 3], ['阶段子状态_3', '项目验收', 8, 4],
    ['阶段子状态_4', '待审核', 9, 1], ['阶段子状态_4', '已审批', 10, 2],
    ['阶段子状态_5', '待结款', 11, 1], ['阶段子状态_5', '已归档', 12, 2],
  ]
  subStatuses.forEach(([t, l, v, s]) => insertDict(t, l, v, s))
  console.log(`✅ 已插入 12 条子状态字典`)

  // 插入阶段颜色
  const colors = [
    ['阶段颜色', '#2D5B99', 1, 1], ['阶段颜色', '#3A7D44', 2, 2],
    ['阶段颜色', '#D97706', 3, 3], ['阶段颜色', '#7C3AED', 4, 4],
    ['阶段颜色', '#059669', 5, 5],
  ]
  colors.forEach(([t, l, v, s]) => insertDict(t, l, v, s))
  console.log(`✅ 已插入 5 条阶段颜色字典`)

  // 尝试插入 dictionary_type_labels（如果表存在）
  try {
    const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='dictionary_type_labels'")
    if (tables.length && tables[0].values.length) {
      const typeLabels = [
        ['项目阶段', '项目阶段'],
        ['阶段子状态_1', '合同签订 · 子状态'],
        ['阶段子状态_2', '现场踏勘 · 子状态'],
        ['阶段子状态_3', '进场勘探 · 子状态'],
        ['阶段子状态_4', '报告审核 · 子状态'],
        ['阶段子状态_5', '结款归档 · 子状态'],
        ['阶段颜色', '阶段配色'],
      ]
      typeLabels.forEach(([dt, dn]) => {
        db.run(
          "INSERT OR REPLACE INTO dictionary_type_labels (dict_type, display_name) VALUES (?, ?)",
          [dt, dn]
        )
      })
      console.log(`✅ 已更新 dictionary_type_labels`)
    }
  } catch (e) {
    console.log(`ℹ️  dictionary_type_labels 表不存在，跳过`)
  }

  // ========== 第二部分：项目数据迁移 ==========
  console.log('\n===== 项目数据迁移 =====')

  const result = db.exec('SELECT * FROM projects')
  if (!result.length || !result[0].values.length) {
    console.log('⚠️  数据库中没有项目数据')
    const data = db.export()
    fs.writeFileSync(DB_PATH, Buffer.from(data))
    db.close()
    return
  }

  const columns = result[0].columns
  const rows = result[0].values
  const colIndex = (name) => columns.indexOf(name)

  const migrationLog = []
  let changed = 0, unchanged = 0, needManualReview = 0

  for (const row of rows) {
    const id = row[colIndex('projectId')] || row[colIndex('id')]
    const name = row[colIndex('name')] || row[colIndex('projectName')] || id
    const oldPhase = row[colIndex('processPhase')] || 1

    let businessProgress = {}
    try {
      businessProgress = JSON.parse(row[colIndex('businessProgress')] || '{}')
    } catch { businessProgress = {} }

    const getField = (fieldName) => {
      const idx = colIndex(fieldName)
      return idx >= 0 ? row[idx] : null
    }
    const contractSignTime = getField('contractSignTime')
    const surveyEndTime = getField('surveyEndTime')
    const constructionStartTime = getField('constructionStartTime')
    const projectCompletionTime = getField('projectCompletionTime')
    const projectAcceptanceTime = getField('projectAcceptanceTime')
    const reportSubmitTime = getField('reportSubmitTime')
    const approvalTime = getField('approvalTime')
    const archiveTime = getField('archiveTime')

    let newPhase = oldPhase
    let reason = ''
    let needsReview = false

    if (oldPhase === 1) {
      newPhase = 1
      reason = '旧阶段1(合同签订) → 新阶段1(合同签订)，保持不变'
      unchanged++
    } else if (oldPhase === 5) {
      const totalAmount = businessProgress.totalAmount || 0
      const receivedAmount = businessProgress.receivedAmount || 0
      const paymentProgress = businessProgress.paymentProgress || 0

      if (receivedAmount > 0 && totalAmount > 0 && receivedAmount >= totalAmount * 0.9 && archiveTime) {
        newPhase = 5; reason = '收款≥90%且有归档时间 → 结款归档'
      } else if (receivedAmount > 0 || paymentProgress > 0) {
        newPhase = 5; reason = `有收款记录(${receivedAmount}/${totalAmount}) → 结款归档`
      } else if (projectAcceptanceTime) {
        newPhase = 4; reason = '有验收时间 → 报告审核(已审批)'
      } else if (approvalTime) {
        newPhase = 4; reason = '有审批时间 → 报告审核(已审批)'
      } else if (reportSubmitTime) {
        newPhase = 4; reason = '有报告提交时间 → 报告审核(待审核)'
      } else if (projectCompletionTime) {
        newPhase = 3; reason = '仅有完工时间，无后续节点 → 进场勘探(勘探完工)'
      } else {
        newPhase = 3; reason = '信息不足，默认 → 进场勘探(勘探中) [需人工确认]'
        needsReview = true; needManualReview++
      }
      changed++
    } else if (oldPhase === 2) {
      newPhase = 2; reason = '旧2(现场踏勘) → 新2(现场踏勘)'; unchanged++
    } else if (oldPhase === 3) {
      newPhase = 3; reason = '旧3(方案编制)已废弃 → 并入新3(进场勘探)'; changed++
    } else if (oldPhase === 4) {
      newPhase = 3; reason = '旧4(进场勘探) → 新3(进场勘探)'; changed++
    } else if (oldPhase === 6) {
      newPhase = 3; reason = '旧6(项目验收) → 新3(进场勘探-项目验收子状态)'; changed++
    } else if (oldPhase === 7) {
      newPhase = 4; reason = '旧7(报告编制) → 新4(报告审核)'; changed++
    } else if (oldPhase === 8) {
      newPhase = 4; reason = '旧8(报告审核) → 新4(报告审核)'; changed++
    } else if (oldPhase === 9) {
      newPhase = 5; reason = '旧9(开票收款) → 新5(结款归档)'; changed++
    } else if (oldPhase === 10) {
      newPhase = 5; reason = '旧10(项目归档) → 新5(结款归档)'; changed++
    } else {
      newPhase = oldPhase; reason = `未知阶段值 ${oldPhase}，保持不变`; unchanged++
    }

    if (newPhase !== oldPhase) {
      db.run('UPDATE projects SET processPhase = ? WHERE projectId = ?', [newPhase, id])
      console.log(`🔄 项目[${id}] "${name}": ${oldPhase} → ${newPhase} (${reason})`)
    } else {
      console.log(`✓  项目[${id}] "${name}": 保持 ${oldPhase} (${reason})`)
    }

    migrationLog.push({
      projectId: id, projectName: name, oldPhase, newPhase,
      reason, needsReview, businessProgress,
      milestones: {
        contractSignTime, surveyEndTime, constructionStartTime,
        projectCompletionTime, projectAcceptanceTime,
        reportSubmitTime, approvalTime, archiveTime
      }
    })
  }

  // ========== 第三部分：保存 & 验证 ==========
  console.log('\n===== 保存数据库 =====')
  const data = db.export()
  fs.writeFileSync(DB_PATH, Buffer.from(data))

  // 输出迁移日志
  fs.writeFileSync(LOG_PATH, JSON.stringify(migrationLog, null, 2))

  // 验证字典数据
  const dictCheck = db.exec("SELECT dict_type, COUNT(*) as cnt FROM dictionaries WHERE dict_type = '项目阶段' OR dict_type LIKE '阶段子状态%' OR dict_type = '阶段颜色' GROUP BY dict_type ORDER BY dict_type")
  console.log('\n===== 字典验证 =====')
  if (dictCheck.length) {
    dictCheck[0].values.forEach(([type, count]) => {
      console.log(`  ${type}: ${count} 条`)
    })
  }

  // 验证项目阶段分布
  const phaseCheck = db.exec("SELECT processPhase, COUNT(*) as cnt FROM projects GROUP BY processPhase ORDER BY processPhase")
  console.log('\n===== 项目阶段分布 =====')
  if (phaseCheck.length) {
    phaseCheck[0].values.forEach(([phase, count]) => {
      console.log(`  processPhase=${phase}: ${count} 个项目`)
    })
  }

  console.log('\n===== 迁移完成 =====')
  console.log(`总项目数: ${rows.length}`)
  console.log(`已变更: ${changed}`)
  console.log(`未变更: ${unchanged}`)
  console.log(`需人工确认: ${needManualReview}`)
  console.log(`迁移日志: ${LOG_PATH}`)
  console.log(`数据库备份: ${BACKUP_PATH}`)

  db.close()
}

migrate().catch(console.error)
