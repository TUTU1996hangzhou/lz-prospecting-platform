<template>
  <div class="data-exchange-page">
    <div class="page-header">
      <h2>📤 数据交换</h2>
      <p class="subtitle">数据导出、导入合并、电子归档</p>
    </div>

    <el-tabs v-model="activeTab" type="border-card">
      <!-- ====== 导出 Tab ====== -->
      <el-tab-pane label="📥 导出数据" name="export">
        <div class="tab-content">
          <el-form label-width="140px">
            <el-form-item label="导出内容">
              <el-checkbox-group v-model="exportOptions.contents">
                <el-checkbox label="projects">项目数据</el-checkbox>
                <el-checkbox label="contacts">联系人数据</el-checkbox>
                <el-checkbox label="ledgers">台账数据</el-checkbox>
              </el-checkbox-group>
            </el-form-item>
            <el-form-item label="导出格式">
              <el-radio-group v-model="exportOptions.format">
                <el-radio value="excel">Excel (.xlsx)</el-radio>
                <el-radio value="zip">ZIP 打包（含附件文件）</el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="项目范围">
              <el-select v-model="exportOptions.projectIds" placeholder="全部项目" multiple clearable filterable style="width: 400px">
                <el-option v-for="p in projectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
              </el-select>
              <span class="hint">不选则导出全部</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="exporting" @click="handleExport">
                {{ exporting ? '导出中...' : '开始导出' }}
              </el-button>
            </el-form-item>
          </el-form>
        </div>
      </el-tab-pane>

      <!-- ====== 导入 Tab ====== -->
      <el-tab-pane label="📤 导入数据" name="import">
        <div class="tab-content">
          <!-- 步骤1：选择文件 -->
          <div v-if="importStep === 1">
            <el-upload
              ref="uploadRef"
              :auto-upload="false"
              :limit="1"
              accept=".xlsx,.xls"
              :on-change="handleFileSelect"
              :on-remove="handleFileRemove"
              drag
            >
              <el-icon><UploadFilled /></el-icon>
              <div>拖拽或点击上传 Excel 文件</div>
              <template #tip>
                <div class="el-upload__tip">支持 .xlsx / .xls 格式，从「导出数据」生成的 Excel 文件</div>
              </template>
            </el-upload>
            <el-button type="primary" :disabled="!importFile" :loading="previewing" @click="handlePreview" style="margin-top: 16px">
              {{ previewing ? '解析中...' : '预览导入' }}
            </el-button>
          </div>

          <!-- 步骤2：预览冲突 -->
          <div v-if="importStep === 2">
            <el-descriptions :column="4" border size="small" style="margin-bottom: 20px">
              <el-descriptions-item label="总记录数">{{ previewData.sheets?.reduce((s, sh) => s + sh.total, 0) || 0 }}</el-descriptions-item>
              <el-descriptions-item label="新增"><span style="color: #67c23a">{{ previewData.newRecords || 0 }}</span></el-descriptions-item>
              <el-descriptions-item label="冲突"><span style="color: #e6a23c">{{ previewData.conflicts?.length || 0 }}</span></el-descriptions-item>
              <el-descriptions-item label="跳过"><span style="color: #909399">{{ previewData.skipRecords || 0 }}</span></el-descriptions-item>
            </el-descriptions>

            <!-- 冲突列表 -->
            <div v-if="previewData.conflicts?.length > 0" class="conflict-section">
              <h4>⚠️ 冲突记录（{{ previewData.conflicts.length }} 条）</h4>
              <el-table :data="previewData.conflicts" style="margin-bottom: 16px">
                <el-table-column prop="sheet" label="来源Sheet" width="100" />
                <el-table-column prop="name" label="记录名称" />
                <el-table-column label="冲突字段" width="300">
                  <template #default="{ row }">
                    <el-tag v-for="c in row.conflicts" :key="c.field" size="small" style="margin: 2px">
                      {{ c.field }}: {{ c.local }} → {{ c.imported }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="决策" width="300">
                  <template #default="{ row }">
                    <el-radio-group v-model="conflictDecisions[row.id]" size="small">
                      <el-radio value="keep">保留本地</el-radio>
                      <el-radio value="overwrite">覆盖为导入</el-radio>
                      <el-radio value="merge">合并字段</el-radio>
                    </el-radio-group>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <el-space>
              <el-button @click="importStep = 1">返回重选</el-button>
              <el-button @click="handleQuickDecide('keep')">全部保留本地</el-button>
              <el-button @click="handleQuickDecide('overwrite')">全部覆盖</el-button>
              <el-button type="primary" :loading="importing" @click="handleImport">
                {{ importing ? '导入中...' : '执行导入' }}
              </el-button>
            </el-space>
          </div>

          <!-- 步骤3：完成 -->
          <div v-if="importStep === 3">
            <el-result icon="success" title="导入完成" :sub-title="importResult">
              <template #extra>
                <el-button type="primary" @click="resetImport">继续导入</el-button>
              </template>
            </el-result>
          </div>
        </div>
      </el-tab-pane>

      <!-- ====== 电子归档 Tab ====== -->
      <el-tab-pane label="📁 电子归档" name="archive">
        <div class="tab-content">
          <el-form label-width="140px">
            <el-form-item label="选择项目">
              <el-select v-model="archiveForm.projectId" placeholder="请选择要归档的项目" filterable style="width: 400px" @change="loadProjectArchiveInfo">
                <el-option v-for="p in archivedProjectList" :key="p.projectId" :label="p.name" :value="p.projectId" />
              </el-select>
            </el-form-item>
            <el-form-item label="目标文件夹">
              <el-input v-model="archiveForm.targetPath" placeholder="如 D:\考古归档\" style="width: 400px" />
              <el-tooltip content="在桌面版中可点击右侧按钮选择文件夹" placement="top">
                <el-button style="margin-left: 8px" @click="selectFolder" :disabled="!isElectron">选择文件夹</el-button>
              </el-tooltip>
            </el-form-item>
            <el-form-item label="材料类型">
              <el-checkbox-group v-model="archiveForm.materialTypes">
                <el-checkbox v-for="m in ARCHIVE_MATERIALS" :key="m.id" :label="m.id">{{ m.name.split('-')[1] }}</el-checkbox>
              </el-checkbox-group>
              <el-button text size="small" @click="archiveForm.materialTypes = ARCHIVE_MATERIALS.map(m => m.id)">全选</el-button>
              <el-button text size="small" @click="archiveForm.materialTypes = []">清空</el-button>
            </el-form-item>
            <!-- 材料完整度预览 -->
            <el-form-item v-if="archiveInfo" label="归档预览">
              <el-descriptions :column="3" border size="small">
                <el-descriptions-item label="已上传材料">{{ archiveInfo.uploaded }}/{{ archiveInfo.total }}</el-descriptions-item>
                <el-descriptions-item label="归档文件数">{{ archiveInfo.fileCount }}</el-descriptions-item>
                <el-descriptions-item label="缺失材料">
                  <el-tag v-if="archiveInfo.missing.length === 0" type="success" size="small">齐全</el-tag>
                  <span v-else style="color: #f56c6c">{{ archiveInfo.missing.join(', ') }}</span>
                </el-descriptions-item>
              </el-descriptions>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :disabled="!canArchive" :loading="archiving" @click="handleArchive">
                {{ archiving ? '归档中...' : '开始归档' }}
              </el-button>
            </el-form-item>
          </el-form>

          <!-- 归档结果 -->
          <div v-if="archiveResult" class="archive-result">
            <el-alert :title="archiveResult.message" type="success" :closable="false" />
            <el-descriptions :column="2" border size="small" style="margin-top: 12px">
              <el-descriptions-item label="归档路径">{{ archiveResult.data?.archiveRoot }}</el-descriptions-item>
              <el-descriptions-item label="已创建">{{ archiveResult.data?.results?.created?.length || 0 }} 个文件</el-descriptions-item>
            </el-descriptions>
            <el-button v-if="archiveResult.data?.archiveRoot" style="margin-top: 12px" @click="openArchiveFolder(archiveResult.data.archiveRoot)">
              打开归档文件夹
            </el-button>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import { exportExcel, exportZip, importPreview, importExecute, archiveToFolder } from '@/api/exchange'
import { getProjectList } from '@/api/project'
import { getAttachmentList } from '@/api/attachment'

const activeTab = ref('export')
const isElectron = typeof window !== 'undefined' && window.electronAPI?.isElectron

// ===== 导出 =====
const projectList = ref([])
const exporting = ref(false)
const exportOptions = reactive({
  contents: ['projects', 'contacts'],
  format: 'excel',
  projectIds: []
})

onMounted(async () => {
  try {
    const res = await getProjectList({ page: 1, pageSize: 999 })
    projectList.value = res.data?.records || []
  } catch { /* ignore */ }
})

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

async function handleExport() {
  if (exportOptions.contents.length === 0) {
    ElMessage.warning('请至少选择一项导出内容')
    return
  }
  exporting.value = true
  try {
    const params = {
      includeProjects: exportOptions.contents.includes('projects'),
      includeContacts: exportOptions.contents.includes('contacts'),
      includeLedgers: exportOptions.contents.includes('ledgers'),
      projectIds: exportOptions.projectIds.length > 0 ? exportOptions.projectIds : undefined
    }
    let blob
    let filename
    if (exportOptions.format === 'excel') {
      blob = await exportExcel(params)
      filename = `考古勘探数据导出_${new Date().toISOString().slice(0, 10)}.xlsx`
    } else {
      blob = await exportZip(params)
      filename = `考古勘探数据包_${new Date().toISOString().slice(0, 10)}.zip`
    }
    downloadBlob(blob, filename)
    ElMessage.success('导出成功')
  } catch (e) {
    ElMessage.error('导出失败: ' + (e.message || '未知错误'))
  } finally {
    exporting.value = false
  }
}

// ===== 导入 =====
const importStep = ref(1)
const importFile = ref(null)
const previewing = ref(false)
const importing = ref(false)
const previewData = ref({})
const conflictDecisions = ref({})
const importResult = ref('')

function handleFileSelect(file) {
  importFile.value = file.raw
  importStep.value = 1
  previewData.value = {}
  conflictDecisions.value = {}
}

function handleFileRemove() {
  importFile.value = null
  importStep.value = 1
  previewData.value = {}
}

async function handlePreview() {
  if (!importFile.value) return
  previewing.value = true
  try {
    const res = await importPreview(importFile.value)
    previewData.value = res.data || res
    // 初始化决策：冲突默认选 keep
    if (previewData.value.conflicts) {
      previewData.value.conflicts.forEach(c => { conflictDecisions.value[c.id] = 'keep' })
    }
    importStep.value = 2
  } catch (e) {
    ElMessage.error('预览失败: ' + (e.message || '未知错误'))
  } finally {
    previewing.value = false
  }
}

function handleQuickDecide(decision) {
  if (previewData.value.conflicts) {
    previewData.value.conflicts.forEach(c => { conflictDecisions.value[c.id] = decision })
  }
}

async function handleImport() {
  if (!importFile.value) return
  importing.value = true
  try {
    const res = await importExecute(importFile.value, conflictDecisions.value)
    importResult.value = res.message || '导入完成'
    importStep.value = 3
  } catch (e) {
    ElMessage.error('导入失败: ' + (e.message || '未知错误'))
  } finally {
    importing.value = false
  }
}

function resetImport() {
  importStep.value = 1
  importFile.value = null
  previewData.value = {}
  conflictDecisions.value = {}
  importResult.value = ''
}

// ===== 电子归档 =====
const ARCHIVE_MATERIALS = [
  { id: 'CONTRACT_SIGN', name: '01-合同会签单' },
  { id: 'LEGAL_OPINION', name: '02-法律意见书' },
  { id: 'PROSPECTING_CONTRACT', name: '03-勘探合同' },
  { id: 'EXPLORATION_DIARY', name: '04-勘探日记' },
  { id: 'ACCEPTANCE_FORM', name: '05-验收单' },
  { id: 'PHOTO_ALBUM', name: '06-照片册' },
  { id: 'BOREHOLE_REGISTRY', name: '07-探孔登记表' },
  { id: 'EXPLORATION_REPORT', name: '08-勘探报告' },
  { id: 'ELECTRONIC_FILES', name: '09-电子文件' }
]

const archivedProjectList = computed(() =>
  projectList.value.filter(p => p.isArchived || p.processPhase >= 8)
)

const archiveForm = reactive({
  projectId: '',
  targetPath: '',
  materialTypes: ARCHIVE_MATERIALS.map(m => m.id)
})

const archiveInfo = ref(null)
const archiving = ref(false)
const archiveResult = ref(null)

const canArchive = computed(() => archiveForm.projectId && archiveForm.targetPath && archiveForm.materialTypes.length > 0)

async function loadProjectArchiveInfo() {
  if (!archiveForm.projectId) { archiveInfo.value = null; return }
  try {
    const res = await getAttachmentList(archiveForm.projectId, { pageSize: 999 })
    const attachments = res.data?.records || res.data || []
    const uploadedTypes = new Set(attachments.map(a => a.material_type_id))
    const missing = ARCHIVE_MATERIALS.filter(m => !uploadedTypes.has(m.id)).map(m => m.name.split('-')[1])
    archiveInfo.value = {
      total: ARCHIVE_MATERIALS.length,
      uploaded: new Set(attachments.map(a => a.material_type_id)).size,
      fileCount: attachments.length,
      missing
    }
  } catch {
    archiveInfo.value = { total: ARCHIVE_MATERIALS.length, uploaded: 0, fileCount: 0, missing: ARCHIVE_MATERIALS.map(m => m.name.split('-')[1]) }
  }
}

async function selectFolder() {
  if (!isElectron) return
  try {
    const result = await window.electronAPI.showOpenDialog({
      properties: ['openDirectory']
    })
    if (!result.canceled && result.filePaths.length > 0) {
      archiveForm.targetPath = result.filePaths[0]
    }
  } catch { /* ignore */ }
}

async function handleArchive() {
  if (!canArchive.value) return
  archiving.value = true
  archiveResult.value = null
  try {
    const res = await archiveToFolder(archiveForm.projectId, archiveForm.targetPath, archiveForm.materialTypes)
    archiveResult.value = res.data || res
    ElMessage.success('归档完成')
  } catch (e) {
    ElMessage.error('归档失败: ' + (e.message || '未知错误'))
  } finally {
    archiving.value = false
  }
}

function openArchiveFolder(path) {
  if (isElectron) {
    window.electronAPI.openPath(path)
  } else {
    ElMessage.info('归档路径: ' + path)
  }
}
</script>

<style scoped>
.data-exchange-page { padding: 20px; max-width: 1200px; }
.page-header { margin-bottom: 20px; }
.page-header h2 { margin: 0 0 4px 0; font-size: 22px; }
.subtitle { color: #909399; margin: 0; font-size: 14px; }
.tab-content { padding: 20px 0; min-height: 400px; }
.hint { color: #909399; font-size: 12px; margin-left: 8px; }
.conflict-section { margin: 16px 0; }
.conflict-section h4 { margin: 0 0 8px 0; color: #e6a23c; }
.archive-result { margin-top: 20px; }
</style>
