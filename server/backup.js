import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import initSqlJs from 'sql.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// 配置
const BACKUP_DIR = join(__dirname, 'backups')
const RETENTION_DAYS = 7 // 保留天数

// 确保备份目录存在
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
}

/**
 * 创建数据库备份
 * @param {Object} options - 选项
 * @param {string} options.createdBy - 创建人
 * @returns {Promise<Object>} 备份结果
 */
async function createBackup(options = {}) {
  const createdBy = options.createdBy || 'system'
  const dbPath = join(__dirname, '..', 'src', 'data.db')

  if (!fs.existsSync(dbPath)) {
    throw new Error(`数据库文件不存在: ${dbPath}`)
  }

  // 生成备份文件名
  const now = new Date()
  const timestamp = now.toISOString().replace(/[:.]/g, '-').substring(0, 19)
  const fileName = `data_backup_${timestamp}.db`
  const backupPath = join(BACKUP_DIR, fileName)

  // 复制数据库文件
  fs.copyFileSync(dbPath, backupPath)
  const stats = fs.statSync(backupPath)

  // 记录备份信息
  const backupInfo = {
    id: `BK${Date.now()}`,
    fileName,
    filePath: backupPath,
    fileSize: stats.size,
    createdBy,
    createdAt: now.toISOString().replace('T', ' ').substring(0, 19)
  }

  await saveBackupRecord(backupInfo)

  // 清理过期备份
  await cleanOldBackups()

  return backupInfo
}

/**
 * 保存备份记录到 backup_info.json
 * @param {Object} backupInfo - 备份信息
 */
async function saveBackupRecord(backupInfo) {
  const infoFilePath = join(BACKUP_DIR, 'backup_info.json')
  let records = []

  if (fs.existsSync(infoFilePath)) {
    try {
      const content = fs.readFileSync(infoFilePath, 'utf-8')
      records = JSON.parse(content)
    } catch (e) {
      records = []
    }
  }

  records.push(backupInfo)

  // 只保留最近30条记录
  if (records.length > 30) {
    records = records.slice(-30)
  }

  fs.writeFileSync(infoFilePath, JSON.stringify(records, null, 2))
}

/**
 * 获取备份记录列表
 * @returns {Array} 备份记录数组
 */
function getBackupRecords() {
  const infoFilePath = join(BACKUP_DIR, 'backup_info.json')

  if (!fs.existsSync(infoFilePath)) {
    return []
  }

  try {
    const content = fs.readFileSync(infoFilePath, 'utf-8')
    return JSON.parse(content)
  } catch (e) {
    return []
  }
}

/**
 * 清理过期备份
 */
async function cleanOldBackups() {
  const records = getBackupRecords()
  const cutoffDate = new Date()
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS)

  const expiredRecords = records.filter(r => {
    const createdAt = new Date(r.createdAt)
    return createdAt < cutoffDate
  })

  // 删除过期备份文件
  for (const record of expiredRecords) {
    try {
      if (fs.existsSync(record.filePath)) {
        fs.unlinkSync(record.filePath)
        console.log(`已删除过期备份: ${record.fileName}`)
      }
    } catch (e) {
      console.error(`删除备份失败: ${record.fileName}`, e.message)
    }
  }

  // 更新记录文件
  const validRecords = records.filter(r => {
    const createdAt = new Date(r.createdAt)
    return createdAt >= cutoffDate
  })

  const infoFilePath = join(BACKUP_DIR, 'backup_info.json')
  fs.writeFileSync(infoFilePath, JSON.stringify(validRecords, null, 2))

  console.log(`清理了 ${expiredRecords.length} 个过期备份，保留了 ${validRecords.length} 个有效备份`)
}

/**
 * 获取备份文件列表(供API使用)
 * @returns {Array} 备份文件列表
 */
function listBackups() {
  const records = getBackupRecords()
  return records.map(r => ({
    id: r.id,
    fileName: r.fileName,
    fileSize: r.fileSize,
    createdBy: r.createdBy,
    createdAt: r.createdAt
  })).reverse()
}

/**
 * 导入backup.js的Express路由
 * @param {Object} app - Express应用
 */
function setupBackupRoutes(app) {
  // 列出备份
  app.get('/api/backup/list', (req, res) => {
    const backups = listBackups()
    res.json({ code: 200, message: 'success', data: backups })
  })

  // 手动触发备份
  app.post('/api/backup/create', (req, res) => {
    const currentUser = req.headers['x-user-info']
    let userName = 'anonymous'
    try {
      if (currentUser) {
        const user = JSON.parse(decodeURIComponent(currentUser))
        userName = user.name || user.username || 'anonymous'
      }
    } catch (e) {
      // ignore
    }

    createBackup({ createdBy: userName })
      .then(result => {
        res.json({ code: 200, message: '备份成功', data: result })
      })
      .catch(err => {
        res.status(500).json({ code: 500, message: '备份失败: ' + err.message, data: null })
      })
  })

  // 下载备份文件
  app.get('/api/backup/download/:filename', (req, res) => {
    const fileName = req.params.filename
    // 修复正则表达式 - 把 . 放在前面避免冲突
    const safeName = fileName.replace(/[^a-zA-Z0-9_\-.]/g, '')
    const filePath = join(BACKUP_DIR, safeName)

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ code: 404, message: '备份文件不存在', data: null })
    }

    res.download(filePath, fileName)
  })

  console.log('备份API已注册: /api/backup/list, /api/backup/create, /api/backup/download/:filename')
}

// 导出函数
export {
  createBackup,
  listBackups,
  cleanOldBackups,
  setupBackupRoutes
}

// 如果直接运行
if (process.argv[1] && process.argv[1].includes('backup.js')) {
  console.log('开始手动备份...')
  createBackup({ createdBy: 'manual' })
    .then(result => {
      console.log('备份成功:', result)
      process.exit(0)
    })
    .catch(err => {
      console.error('备份失败:', err.message)
      process.exit(1)
    })
}