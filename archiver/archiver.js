/**
 * 良渚古城勘探项目归档工具
 * 功能：打包归档文件、按规范重命名、生成归档清单
 * 使用：node archiver.js
 */

const fs = require('fs')
const path = require('path')
const readline = require('readline')
const crypto = require('crypto')

// ============ 配置 ============
const CONFIG = {
  dbPath: path.join(__dirname, '..', 'backend', 'src', 'data.db'),
  uploadsDir: path.join(__dirname, '..', 'uploads'),
  outputDir: path.join(__dirname, 'output'),
  // 归档材料命名规范（按材料类型）
  materialNames: {
    'CONTRACT_SIGN': '01_合同会签单',
    'LEGAL_OPINION': '02_法律意见书',
    'PROSPECTING_CONTRACT': '03_考古勘探项目合同',
    'EXPLORATION_DIARY': '04_勘探日记',
    'ACCEPTANCE_FORM': '05_考古勘探项目验收单',
    'PHOTO_REGISTER': '06_照相登记表',
    'DRILL_HOLE_REGISTER': '07_探孔登记表',
    'EXPLORATION_REPORT': '08_考古勘探报告',
    'ELECTRONIC_MATERIALS': '09_电子材料扫描件'
  }
}

// ============ 工具函数 ============
function sanitizeFileName(name) {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\s+/g, '_').trim()
}

function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return (bytes / Math.pow(1024, i)).toFixed(1) + ' ' + units[i]
}

function getDateString() {
  const now = new Date()
  return `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`
}

// ============ 数据库 ============
let db = null

async function initDatabase() {
  const initSqlJs = require('sql.js')
  const SQL = await initSqlJs()
  const dbPath = CONFIG.dbPath
  if (!fs.existsSync(dbPath)) {
    console.error('数据库文件不存在:', dbPath)
    process.exit(1)
  }
  const buffer = fs.readFileSync(dbPath)
  db = new SQL.Database(buffer)
  console.log('数据库已连接')
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql)
  if (params.length > 0) stmt.bind(params)
  const results = []
  while (stmt.step()) {
    results.push(stmt.getAsObject())
  }
  stmt.free()
  return results
}

// ============ 核心功能 ============

// 1. 列出所有可归档项目
function listProjects(keyword = '') {
  let sql = "SELECT id, name, type, area, is_archived, created_at FROM projects WHERE (is_deleted IS NULL OR is_deleted = 0)"
  const params = []
  if (keyword) {
    sql += " AND name LIKE ?"
    params.push(`%${keyword}%`)
  }
  sql += " ORDER BY created_at DESC"
  return queryAll(sql, params)
}

// 2. 获取项目附件列表
function getProjectAttachments(projectId) {
  return queryAll(
    `SELECT a.*, p.name as project_name
     FROM attachments a
     JOIN projects p ON a.project_id = p.id
     WHERE a.project_id = ?
     ORDER BY a.material_type_id, a.file_name`,
    [projectId]
  )
}

// 3. 获取项目详情
function getProjectDetail(projectId) {
  const results = queryAll("SELECT * FROM projects WHERE id = ?", [projectId])
  return results[0] || null
}

// 4. 检查归档完整性
function checkArchiveCompleteness(attachments) {
  const requiredTypes = Object.keys(CONFIG.materialNames)
  const existingTypes = new Set(attachments.map(a => a.material_type_id))
  const missing = requiredTypes.filter(t => !existingTypes.has(t))
  const complete = requiredTypes.filter(t => existingTypes.has(t))
  return {
    isComplete: missing.length === 0,
    complete,
    missing,
    total: requiredTypes.length,
    completeCount: complete.length
  }
}

// 5. 归档打包
async function archiveProject(projectId, options = {}) {
  const project = getProjectDetail(projectId)
  if (!project) {
    console.error('项目不存在:', projectId)
    return null
  }

  const attachments = getProjectAttachments(projectId)
  if (attachments.length === 0) {
    console.log('该项目没有附件文件')
    return null
  }

  const completeness = checkArchiveCompleteness(attachments)
  const projectName = sanitizeFileName(project.name || project.project_name || projectId)
  const dateStr = getDateString()
  const archiveDir = path.join(CONFIG.outputDir, `${dateStr}_${projectName}`)

  // 创建输出目录
  if (!fs.existsSync(archiveDir)) {
    fs.mkdirSync(archiveDir, { recursive: true })
  }

  // 复制并重命名文件
  const results = []
  const manifest = {
    projectName: project.name || projectId,
    projectId: projectId,
    archiveDate: new Date().toISOString(),
    completeness: completeness,
    files: []
  }

  for (const att of attachments) {
    const materialName = CONFIG.materialNames[att.material_type_id] || att.material_type_id
    const ext = path.extname(att.file_name)
    const newFileName = `${materialName}${ext}`
    const srcPath = att.file_path
    const destPath = path.join(archiveDir, newFileName)

    let copied = false
    let fileSize = 0

    if (srcPath && fs.existsSync(srcPath)) {
      try {
        fs.copyFileSync(srcPath, destPath)
        const stats = fs.statSync(destPath)
        fileSize = stats.size
        copied = true
      } catch (e) {
        console.error(`  ✗ 复制失败: ${att.file_name} → ${newFileName}: ${e.message}`)
      }
    } else {
      // 尝试在 uploads 目录下搜索
      const possiblePaths = [
        path.join(CONFIG.uploadsDir, att.file_name),
        path.join(CONFIG.uploadsDir, path.basename(srcPath || '')),
        path.join(CONFIG.uploadsDir, att.id + ext)
      ]
      for (const tryPath of possiblePaths) {
        if (fs.existsSync(tryPath)) {
          try {
            fs.copyFileSync(tryPath, destPath)
            const stats = fs.statSync(destPath)
            fileSize = stats.size
            copied = true
            break
          } catch (e) {}
        }
      }
    }

    const result = {
      srcName: att.file_name,
      destName: newFileName,
      materialType: att.material_type_id,
      materialName,
      copied,
      size: fileSize
    }
    results.push(result)
    manifest.files.push(result)

    if (copied) {
      console.log(`  ✓ ${att.file_name} → ${newFileName} (${formatFileSize(fileSize)})`)
    } else {
      console.log(`  ✗ ${att.file_name} → ${newFileName} (文件不存在)`)
    }
  }

  // 生成归档清单
  const manifestContent = generateManifest(project, manifest)
  const manifestPath = path.join(archiveDir, '归档清单.txt')
  fs.writeFileSync(manifestPath, manifestContent, 'utf-8')
  console.log(`  ✓ 归档清单已生成: 归档清单.txt`)

  // 打包 ZIP
  const zipPath = path.join(CONFIG.outputDir, `${dateStr}_${projectName}.zip`)
  await createZip(archiveDir, zipPath, manifest)
  console.log(`\n  ✓ 归档包已生成: ${zipPath}`)

  return {
    archiveDir,
    zipPath,
    manifest,
    results
  }
}

// 6. 生成归档清单
function generateManifest(project, manifest) {
  const lines = []
  lines.push('=' .repeat(60))
  lines.push('  良渚古城资产公司 · 勘探项目归档清单')
  lines.push('='.repeat(60))
  lines.push('')
  lines.push(`  项目名称: ${project.name || project.project_name || '未命名'}`)
  lines.push(`  项目编号: ${project.id}`)
  lines.push(`  归档日期: ${new Date().toLocaleString('zh-CN')}`)
  lines.push(`  材料完整性: ${manifest.completeness.completeCount}/${manifest.completeness.total}`)
  if (manifest.completeness.missing.length > 0) {
    lines.push(`  缺失材料: ${manifest.completeness.missing.map(m => CONFIG.materialNames[m] || m).join(', ')}`)
  }
  lines.push('')
  lines.push('-'.repeat(60))
  lines.push('  序号  材料类型                    文件名                    大小')
  lines.push('-'.repeat(60))

  let index = 1
  for (const f of manifest.files) {
    const status = f.copied ? '  ' : '✗ '
    lines.push(`  ${status}${String(index).padStart(2,'0')}  ${f.materialName.padEnd(26)} ${f.destName.padEnd(22)} ${formatFileSize(f.size)}`)
    index++
  }
  lines.push('-'.repeat(60))
  lines.push(`  共 ${manifest.files.length} 份材料，成功 ${manifest.files.filter(f=>f.copied).length} 份`)
  lines.push('='.repeat(60))
  return lines.join('\n')
}

// 7. 创建 ZIP
async function createZip(sourceDir, zipPath, manifest) {
  const archiver = require('archiver')
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath)
    const archive = archiver('zip', { zlib: { level: 9 } })

    output.on('close', resolve)
    archive.on('error', reject)

    archive.pipe(output)
    archive.directory(sourceDir, path.basename(manifest.projectName || 'archive'))
    archive.finalize()
  })
}

// ============ 交互式命令行 ============
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

function question(prompt) {
  return new Promise(resolve => rl.question(prompt, resolve))
}

async function interactiveMode() {
  console.clear()
  console.log('╔══════════════════════════════════════════════════╗')
  console.log('║    良渚古城资产公司 · 勘探项目归档工具 v1.0    ║')
  console.log('╠══════════════════════════════════════════════════╣')
  console.log('║  功能：附件打包 / 规范重命名 / 完整性检查 / ZIP ║')
  console.log('╚══════════════════════════════════════════════════╝')
  console.log('')

  while (true) {
    console.log('')
    console.log('  请选择操作:')
    console.log('  1. 列出所有项目')
    console.log('  2. 搜索项目')
    console.log('  3. 检查项目归档完整性')
    console.log('  4. 打包归档项目')
    console.log('  5. 一键归档（检查+打包）')
    console.log('  0. 退出')
    console.log('')

    const choice = await question('  输入选项 (0-5): ')

    switch (choice.trim()) {
      case '1': {
        const projects = listProjects()
        displayProjects(projects)
        break
      }
      case '2': {
        const keyword = await question('  输入项目名称关键词: ')
        const projects = listProjects(keyword)
        displayProjects(projects)
        break
      }
      case '3': {
        const projects = listProjects()
        displayProjects(projects)
        const id = await question('  输入要检查的项目序号（或输入项目ID）: ')
        const project = resolveProject(projects, id)
        if (project) {
          checkProject(project.id)
        }
        break
      }
      case '4': {
        const projects = listProjects()
        displayProjects(projects)
        const id = await question('  输入要归档的项目序号（或输入项目ID）: ')
        const project = resolveProject(projects, id)
        if (project) {
          console.log(`\n  正在归档: ${project.name}`)
          await archiveProject(project.id)
        }
        break
      }
      case '5': {
        const projects = listProjects()
        displayProjects(projects)
        const id = await question('  输入要一键归档的项目序号（或输入项目ID）: ')
        const project = resolveProject(projects, id)
        if (project) {
          console.log(`\n  [第1步] 完整性检查...`)
          checkProject(project.id)
          console.log(`\n  [第2步] 打包归档...`)
          await archiveProject(project.id)
        }
        break
      }
      case '0':
        console.log('  再见！')
        rl.close()
        process.exit(0)
      default:
        console.log('  无效选项')
    }
  }
}

function displayProjects(projects) {
  if (projects.length === 0) {
    console.log('\n  暂无项目')
    return
  }
  console.log(`\n  ┌────┬──────────────────────────────────────────┬──────────┬──────────────┐`)
  console.log(`  │  # │ 项目名称                                 │ 面积(m²) │ 状态         │`)
  console.log(`  ├────┼──────────────────────────────────────────┼──────────┼──────────────┤`)
  projects.forEach((p, i) => {
    const name = (p.name || '未命名').substring(0, 40).padEnd(40)
    const area = String(p.area || '-').padEnd(8)
    const status = p.is_archived ? '已归档' : '未归档'
    console.log(`  │ ${String(i+1).padStart(2)} │ ${name} │ ${area} │ ${status.padEnd(12)} │`)
  })
  console.log(`  └────┴──────────────────────────────────────────┴──────────┴──────────────┘`)
  console.log(`  共 ${projects.length} 个项目`)
}

function resolveProject(projects, id) {
  // 尝试按序号
  const index = parseInt(id) - 1
  if (index >= 0 && index < projects.length) {
    return projects[index]
  }
  // 尝试按项目ID
  const byId = projects.find(p => p.id === id || p.id.startsWith(id))
  if (byId) return byId
  console.log('  未找到项目')
  return null
}

function checkProject(projectId) {
  const project = getProjectDetail(projectId)
  if (!project) {
    console.log('  项目不存在')
    return
  }
  const attachments = getProjectAttachments(projectId)
  const completeness = checkArchiveCompleteness(attachments)

  console.log(`\n  项目: ${project.name}`)
  console.log(`  ─────────────────────────────────────`)
  console.log(`  材料完整性: ${completeness.completeCount}/${completeness.total}`)
  console.log(`  状态: ${completeness.isComplete ? '✓ 齐全，可以归档' : '✗ 不齐全，缺少以下材料:'}`)

  if (completeness.missing.length > 0) {
    completeness.missing.forEach(m => {
      console.log(`    - ${CONFIG.materialNames[m] || m}`)
    })
  }

  console.log(`\n  现有附件:`)
  attachments.forEach(a => {
    const exists = a.file_path && fs.existsSync(a.file_path)
    const materialName = CONFIG.materialNames[a.material_type_id] || a.material_type_id
    console.log(`    ${exists ? '✓' : '✗'} ${materialName}: ${a.file_name}`)
  })

  return completeness
}

// ============ 命令行模式 ============
async function cliMode() {
  const args = process.argv.slice(2)
  const cmd = args[0]

  switch (cmd) {
    case 'list':
      const projects = listProjects(args[1] || '')
      displayProjects(projects)
      break
    case 'check':
      if (!args[1]) { console.log('用法: node archiver.js check <项目ID>'); break }
      checkProject(args[1])
      break
    case 'archive':
      if (!args[1]) { console.log('用法: node archiver.js archive <项目ID>'); break }
      await archiveProject(args[1])
      break
    case 'all':
      const allProjects = listProjects()
      for (const p of allProjects) {
        console.log(`\n处理: ${p.name}`)
        await archiveProject(p.id)
      }
      break
    default:
      await interactiveMode()
  }
}

// ============ 启动 ============
async function main() {
  await initDatabase()

  // 确保输出目录存在
  if (!fs.existsSync(CONFIG.outputDir)) {
    fs.mkdirSync(CONFIG.outputDir, { recursive: true })
  }

  await cliMode()
}

main().catch(err => {
  console.error('运行错误:', err)
  rl.close()
  process.exit(1)
})
