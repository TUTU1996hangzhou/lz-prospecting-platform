const initSqlJs = require('sql.js')
const path = require('path')
const fs = require('fs')
const XLSX = require('xlsx')

const DB_PATH = path.join(__dirname, 'src', 'data.db')

// 字段中文名映射
const COLUMN_NAMES = {
  projects: {
    id: '主键ID', name: '项目名称', type: '项目类型编码', type_name: '项目类型名称',
    commission_time: '委托时间', start_time: '开始时间', end_time: '结束时间',
    province: '省份', city: '城市', district: '区县', address: '详细地址',
    area: '面积(m²)', remark: '备注', status: '项目状态', urgency: '紧急程度',
    process_phase: '流程阶段', entrusting_unit: '委托单位', local_heritage_office: '本地文物局',
    construction_unit: '施工单位', team_leader: '项目组长',
    business_progress: '商务进度(JSON)', construction_progress: '施工进度(JSON)',
    is_archived: '是否归档', is_deleted: '软删除标记', deleted_at: '删除时间',
    created_at: '创建时间', updated_at: '更新时间',
    contract_sign_time: '合同签订时间', survey_start_time: '现场踏勘时间',
    construction_start_time: '进场勘探时间', report_submit_time: '报告审核时间',
    archive_time: '结款归档时间', project_dispatch_time: '项目派工时间',
    project_completion_time: '项目完工时间', project_acceptance_time: '项目验收时间',
    approval_time: '审批时间', invoice_time: '开票时间'
  },
  attachments: {
    id: '主键ID', project_id: '关联项目ID', material_type_id: '资料类型ID',
    file_name: '文件名', file_size: '文件大小(字节)', file_path: '文件存储路径',
    file_type: '文件类型', version: '版本', upload_time: '上传时间',
    upload_user: '上传人', md5_hash: 'MD5校验值', original_size: '原始大小',
    integrity_verified: '完整性已验证', created_at: '创建时间'
  },
  events: {
    id: '主键ID', project_id: '关联项目ID', event: '事件类型', progress: '进度百分比',
    payment_amount: '付款金额', remark: '备注', create_time: '事件时间',
    create_user: '创建人', created_at: '记录创建时间'
  },
  contacts: {
    id: '主键ID', name: '姓名', unit: '单位', position: '职位',
    phone: '电话', email: '邮箱', remark: '备注', created_at: '创建时间'
  },
  users: {
    id: '主键ID', username: '用户名', password: '密码', name: '姓名/昵称',
    role: '角色', created_at: '创建时间'
  }
}

async function main() {
  const SQL = await initSqlJs()
  const fileBuffer = fs.readFileSync(DB_PATH)
  const database = new SQL.Database(fileBuffer)

  const tablesStmt = database.prepare("SELECT name FROM sqlite_master WHERE type='table'")
  const tables = []
  while (tablesStmt.step()) {
    const t = tablesStmt.getAsObject().name
    if (t !== 'sqlite_sequence') tables.push(t)
  }
  tablesStmt.free()

  const wb = XLSX.utils.book_new()
  for (const tableName of tables) {
    const colsStmt = database.prepare(`PRAGMA table_info(${tableName})`)
    const cols = []
    while (colsStmt.step()) cols.push(colsStmt.getAsObject())
    colsStmt.free()

    const rowsStmt = database.prepare(`SELECT * FROM ${tableName}`)
    const rows = []
    while (rowsStmt.step()) rows.push(rowsStmt.getAsObject())
    rowsStmt.free()

    // 构建带中文表头的worksheet
    const colNames = cols.map(c => c.name)
    const colCnNames = cols.map(c => COLUMN_NAMES[tableName]?.[c.name] || c.name)

    const wsData = [colCnNames]

    // 转换每一行数据
    for (const row of rows) {
      const newRow = colNames.map(col => {
        const val = row[col]
        // JSON字段展开显示
        if (col.endsWith('_progress') && val) {
          try { return JSON.stringify(JSON.parse(val)) }
          catch { return val }
        }
        return val ?? ''
      })
      wsData.push(newRow)
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData)
    XLSX.utils.book_append_sheet(wb, ws, tableName)
  }

  const outPath = path.join(__dirname, 'database_export.xlsx')
  XLSX.writeFile(wb, outPath)
  console.log('已导出:', outPath)
}

main().catch(console.error)