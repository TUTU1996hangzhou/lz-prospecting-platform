/**
 * 数据库和文件定时备份脚本 (Node.js 版本)
 * 支持 Windows 和 Linux/Mac
 *
 * 用法: node backup.js [备份目录]
 *
 * 定时任务设置:
 * - Linux/Mac: crontab -e → 添加 0 3 * * * /path/to/node /path/to/backup.js
 * - Windows: 打开"任务计划程序" → 创建基本任务 → 设置每天凌晨3点运行
 */

const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

// 配置
const BACKUP_DIR = process.argv[2] || path.join(__dirname, 'backups')
const DB_PATH = path.join(__dirname, 'backend/src/data.db')
const UPLOADS_DIR = path.join(__dirname, 'backend/uploads')
const RETAIN_DAYS = 30

// 备份函数
function createBackup() {
  const date = new Date()
  const dateStr = date.toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const backupName = `backup_${dateStr}`
  const backupPath = path.join(BACKUP_DIR, backupName)

  console.log('========== 开始备份 ==========')
  console.log(`时间: ${date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`)

  // 创建备份目录
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true })
  }
  if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(backupPath, { recursive: true })
  }

  // 备份数据库
  if (fs.existsSync(DB_PATH)) {
    console.log(`备份数据库: ${DB_PATH}`)
    const dbStats = fs.statSync(DB_PATH)
    fs.copyFileSync(DB_PATH, path.join(backupPath, 'data.db'))
    console.log(`数据库备份完成 (${formatBytes(dbStats.size)})`)
  } else {
    console.log(`警告: 数据库文件不存在: ${DB_PATH}`)
  }

  // 备份上传文件
  if (fs.existsSync(UPLOADS_DIR)) {
    console.log(`备份上传文件: ${UPLOADS_DIR}`)

    // 使用 tar 压缩（如果可用）
    try {
      const uploadsTar = path.join(backupPath, 'uploads.tar.gz')
      execSync(`tar -czf "${uploadsTar}" -C "${path.dirname(UPLOADS_DIR)}" "${path.basename(UPLOADS_DIR)}"`, { stdio: 'pipe' })
      console.log('上传文件备份完成')
    } catch (e) {
      // Windows 不一定有 tar，直接复制
      const destUploads = path.join(backupPath, 'uploads')
      copyDir(UPLOADS_DIR, destUploads)
      console.log('上传文件备份完成 (直接复制)')
    }
  } else {
    console.log(`警告: 上传目录不存在: ${UPLOADS_DIR}`)
  }

  // 生成备份信息
  const info = {
    backupTime: dateStr,
    dbPath: DB_PATH,
    uploadsPath: UPLOADS_DIR,
    dbSize: fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0,
    backupPath: backupPath
  }
  fs.writeFileSync(path.join(backupPath, 'info.json'), JSON.stringify(info, null, 2))

  // 清理旧备份
  cleanupOldBackups()

  console.log('')
  console.log('========== 备份完成 ==========')
  console.log(`备份位置: ${backupPath}`)
  listBackups()
}

// 复制目录
function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true })
  }
  const entries = fs.readdirSync(src, { withFileTypes: true })
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

// 清理旧备份（保留最近N天）
function cleanupOldBackups() {
  console.log('')
  console.log(`清理${RETAIN_DAYS}天前的备份...`)

  if (!fs.existsSync(BACKUP_DIR)) return

  const entries = fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
  const now = Date.now()
  const msPerDay = 24 * 60 * 60 * 1000

  let deletedCount = 0
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith('backup_')) continue

    const fullPath = path.join(BACKUP_DIR, entry.name)
    const stats = fs.statSync(fullPath)
    const age = now - stats.mtimeMs

    if (age > RETAIN_DAYS * msPerDay) {
      fs.rmSync(fullPath, { recursive: true, force: true })
      console.log(`  已删除: ${entry.name}`)
      deletedCount++
    }
  }

  console.log(`清理完成 (删除 ${deletedCount} 个旧备份)`)
}

// 显示当前备份列表
function listBackups() {
  console.log('')
  console.log('当前备份列表:')

  if (!fs.existsSync(BACKUP_DIR)) {
    console.log('  (无)')
    return
  }

  const entries = fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name.startsWith('backup_'))
    .sort((a, b) => b.name.localeCompare(a.name))

  if (entries.length === 0) {
    console.log('  (无)')
    return
  }

  entries.slice(0, 10).forEach(entry => {
    const fullPath = path.join(BACKUP_DIR, entry.name)
    const stats = fs.statSync(fullPath)
    const size = getDirSize(fullPath)
    const date = stats.mtime.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    console.log(`  ${entry.name} - ${formatBytes(size)} - ${date}`)
  })

  if (entries.length > 10) {
    console.log(`  ... 还有 ${entries.length - 10} 个备份`)
  }

  console.log('')
  console.log(`备份总数: ${entries.length} (保留最近${RETAIN_DAYS}天)`)
}

// 计算目录大小
function getDirSize(dir) {
  let size = 0
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      size += getDirSize(fullPath)
    } else {
      size += fs.statSync(fullPath).size
    }
  }
  return size
}

// 格式化字节
function formatBytes(bytes) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

// 执行备份
try {
  createBackup()
} catch (error) {
  console.error('备份失败:', error.message)
  process.exit(1)
}