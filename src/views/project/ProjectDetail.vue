<!-- 项目详情 — 阶段色带 + 里程碑时间线 + 勘探日志 + 事件 + 联系人 + 附件 -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getProjectDetail, updateProject } from '@/api/project'
import { getAddressBookList, updateContact, addContact } from '@/api/addressBook'
import { useDictionaryStore } from '@/stores/dictionary'
import { deriveSubStatus, getSubStatusName } from '@/constants/project'
import ProjectEventModal from '@/components/ProjectEventModal.vue'
import ProjectAttachmentModal from '@/components/ProjectAttachmentModal.vue'
import PhaseTransitionDialog from './PhaseTransitionDialog.vue'
import ProjectEditDialog from './ProjectEditDialog.vue'

const route = useRoute()
const router = useRouter()
const dictStore = useDictionaryStore()

const projectId = route.params.id
const loading = ref(false)
const projectData = ref(null)
const contactList = ref([])

// ===== 弹窗控制 =====
const showEditDialog = ref(false)
const showPhaseDialog = ref(false)
const showEventModal = ref(false)
const showAttachmentModal = ref(false)
const targetPhase = ref(1)

// ===== 字典阶段 =====
const phases = computed(() => dictStore.projectPhases)

/** 从字典获取阶段颜色 */
function phaseColor(id) {
  const p = phases.value.find(x => x.id === id)
  return p ? p.color : '#909399'
}

/** 当前阶段 */
const currentPhaseId = computed(() => projectData.value?.processPhase || 1)
const currentSubStatus = computed(() => {
  if (!projectData.value) return ''
  return getSubStatusName(deriveSubStatus(projectData.value))
})

/** 金额 */
const totalAmount = computed(() => {
  const bp = projectData.value?.businessProgress
  const obj = typeof bp === 'string' ? JSON.parse(bp || '{}') : (bp || {})
  return obj.totalAmount || 0
})
const receivedAmount = computed(() => {
  const bp = projectData.value?.businessProgress
  const obj = typeof bp === 'string' ? JSON.parse(bp || '{}') : (bp || {})
  return obj.receivedAmount || 0
})
const paymentRate = computed(() => totalAmount.value > 0 ? Math.round((receivedAmount.value / totalAmount.value) * 100) : 0)

/** 里程碑时间线 */
const milestones = computed(() => {
  if (!projectData.value) return []
  const p = projectData.value
  const nodes = [
    { field: 'contractSignTime', name: '合同签订', pid: 1 },
    { field: 'surveyStartTime', name: '踏勘开始', pid: 2 },
    { field: 'surveyEndTime', name: '踏勘完成', pid: 2 },
    { field: 'constructionStartTime', name: '进场施工', pid: 3 },
    { field: 'projectCompletionTime', name: '勘探完工', pid: 3 },
    { field: 'projectAcceptanceTime', name: '项目验收', pid: 3 },
    { field: 'reportSubmitTime', name: '报告提交', pid: 4 },
    { field: 'approvalTime', name: '审批通过', pid: 4 },
    { field: 'archiveTime', name: '项目归档', pid: 5 },
    { field: 'invoiceTime', name: '开票', pid: 5 }
  ]
  return nodes.filter(n => p[n.field]).map(n => ({ ...n, date: p[n.field], color: phaseColor(n.pid) }))
})

/** 勘探日志 */
const dailyLogs = computed(() => projectData.value?.constructionProgress?.dailyLogs || [])

// ===== 阶段操作 =====
function handlePhaseTransition(phaseId) {
  targetPhase.value = phaseId
  showPhaseDialog.value = true
}

// ===== 数据加载 =====
async function fetchDetail() {
  loading.value = true
  try {
    const res = await getProjectDetail(projectId)
    projectData.value = res.data || res
  } catch (e) {
    ElMessage.error('加载项目详情失败')
  } finally {
    loading.value = false
  }
}

async function fetchContacts() {
  try {
    const res = await getAddressBookList({ pageSize: 100 })
    contactList.value = res.data?.records || []
  } catch { /* 通讯录加载失败不影响主体 */ }
}

// ===== 勘探日志增删 =====
const dailyLogVisible = ref(false)
const dailyLogForm = ref({ date: '', area: null, remark: '', images: [] })
const dailyLogEditIndex = ref(-1)

function openDailyLogDialog() {
  dailyLogEditIndex.value = -1
  dailyLogForm.value = { date: new Date().toISOString().split('T')[0], area: null, remark: '', images: [] }
  dailyLogVisible.value = true
}

function editDailyLog(index) {
  const log = dailyLogs.value[index]
  if (!log) return
  dailyLogEditIndex.value = index
  dailyLogForm.value = { ...log }
  dailyLogVisible.value = true
}

async function saveDailyLog() {
  const cp = { ...projectData.value.constructionProgress }
  const logs = [...(cp.dailyLogs || [])]
  if (dailyLogEditIndex.value >= 0) {
    logs[dailyLogEditIndex.value] = { ...dailyLogForm.value }
  } else {
    logs.push({ ...dailyLogForm.value })
  }
  cp.dailyLogs = logs
  try {
    await updateProject(projectId, { constructionProgress: JSON.stringify(cp) })
    ElMessage.success('保存成功')
    dailyLogVisible.value = false
    fetchDetail()
  } catch { ElMessage.error('保存失败') }
}

async function deleteDailyLog(index) {
  try {
    await ElMessageBox.confirm('确定删除这条勘探记录吗？', '提示', { type: 'warning' })
    const cp = { ...projectData.value.constructionProgress }
    const logs = [...(cp.dailyLogs || [])]
    logs.splice(index, 1)
    cp.dailyLogs = logs
    await updateProject(projectId, { constructionProgress: JSON.stringify(cp) })
    ElMessage.success('已删除')
    fetchDetail()
  } catch { /* 取消 */ }
}

onMounted(() => {
  // dictStore 已在 App.vue 全局预加载，无需重复
  fetchDetail()
  // 联系人按需加载，不在首屏阻塞
})
</script>

<template>
  <div class="project-detail-page" v-loading="loading">
    <!-- ===== 顶部操作栏 ===== -->
    <div class="detail-header-bar">
      <div class="header-left">
        <el-button text @click="router.back()"><el-icon><ArrowLeft /></el-icon>返回</el-button>
        <h2 class="project-name">{{ projectData?.name || projectData?.projectName || '加载中...' }}</h2>
      </div>
      <div class="header-actions">
        <el-button @click="showEditDialog = true"><el-icon><Edit /></el-icon>编辑</el-button>
        <el-button type="primary" @click="handlePhaseTransition(currentPhaseId + 1)" :disabled="currentPhaseId >= 5">
          <el-icon><Right /></el-icon>推进阶段
        </el-button>
        <el-button @click="showEventModal = true"><el-icon><Clock /></el-icon>事件</el-button>
        <el-button @click="showAttachmentModal = true"><el-icon><FolderOpened /></el-icon>附件</el-button>
      </div>
    </div>

    <!-- ===== 阶段状态卡 ===== -->
    <div class="phase-status-card">
      <div class="phase-flow-row">
        <template v-for="(p, i) in phases" :key="p.id">
          <div class="phase-node" :class="{
            active: p.id === currentPhaseId,
            passed: p.id < currentPhaseId,
            future: p.id > currentPhaseId
          }">
            <div class="node-dot" :style="{
              backgroundColor: p.id <= currentPhaseId ? p.color : '#E4E7ED',
              borderColor: p.color
            }">
              <el-icon v-if="p.id < currentPhaseId"><Check /></el-icon>
              <span v-else>{{ p.id }}</span>
            </div>
            <span class="node-name">{{ p.name }}</span>
          </div>
          <div v-if="i < phases.length - 1" class="phase-connector" :class="{ filled: p.id < currentPhaseId }"
            :style="{ '--line-color': p.color }" />
        </template>
      </div>
      <div class="current-phase-info">
        <el-tag :color="phaseColor(currentPhaseId)" effect="dark" size="large">
          {{ phases.find(p => p.id === currentPhaseId)?.name || '未知' }} · {{ currentSubStatus }}
        </el-tag>
      </div>
    </div>

    <!-- ===== 基本信息 + 金额 ===== -->
    <div class="info-grid">
      <div class="info-card">
        <div class="info-label">面积</div>
        <div class="info-value">{{ (projectData?.area || 0).toLocaleString() }} m²</div>
      </div>
      <div class="info-card">
        <div class="info-label">区域</div>
        <div class="info-value">{{ projectData?.district || projectData?.city || '-' }}</div>
      </div>
      <div class="info-card">
        <div class="info-label">委托时间</div>
        <div class="info-value">{{ (projectData?.commissionTime || '-').substring(0, 10) }}</div>
      </div>
      <div class="info-card">
        <div class="info-label">合同总额</div>
        <div class="info-value highlight">¥{{ totalAmount.toLocaleString() }}</div>
      </div>
      <div class="info-card">
        <div class="info-label">已收款</div>
        <div class="info-value highlight green">¥{{ receivedAmount.toLocaleString() }}</div>
      </div>
      <div class="info-card">
        <div class="info-label">收款率</div>
        <div class="info-value">
          <el-progress :percentage="paymentRate" :stroke-width="8" :color="paymentRate >= 80 ? '#10b981' : '#f59e0b'" />
        </div>
      </div>
    </div>

    <!-- ===== 里程碑时间线 ===== -->
    <div class="detail-section" v-if="milestones.length > 0">
      <div class="section-title">里程碑</div>
      <el-timeline>
        <el-timeline-item
          v-for="ms in milestones" :key="ms.field"
          :timestamp="ms.date.substring(0, 10)"
          :color="ms.color"
          placement="top"
        >
          {{ ms.name }}
        </el-timeline-item>
      </el-timeline>
    </div>

    <!-- ===== 勘探日志 ===== -->
    <div class="detail-section">
      <div class="section-header-row">
        <div class="section-title">勘探日志</div>
        <el-button size="small" type="primary" @click="openDailyLogDialog"><el-icon><Plus /></el-icon>添加记录</el-button>
      </div>
      <el-table :data="dailyLogs" border size="small" max-height="400" v-if="dailyLogs.length > 0">
        <el-table-column prop="date" label="日期" width="120" />
        <el-table-column prop="area" label="勘探面积(m²)" width="130" />
        <el-table-column prop="remark" label="备注" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作" width="120">
          <template #default="{ $index }">
            <el-button size="small" link type="primary" @click="editDailyLog($index)">编辑</el-button>
            <el-button size="small" link type="danger" @click="deleteDailyLog($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="empty-hint">暂无勘探日志记录</div>
    </div>

    <!-- ===== 联系人 ===== -->
    <div class="detail-section">
      <div class="section-title">关联联系人</div>
      <el-table :data="contactList" border size="small" max-height="300" v-if="contactList.length > 0">
        <el-table-column prop="name" label="姓名" width="100" />
        <el-table-column prop="unit" label="单位" min-width="150" />
        <el-table-column prop="position" label="职位" width="120" />
        <el-table-column prop="phone" label="电话" width="130" />
        <el-table-column prop="email" label="邮箱" min-width="150" />
      </el-table>
      <div v-else class="empty-hint">暂无联系人</div>
    </div>

    <!-- ===== 弹窗 ===== -->
    <ProjectEditDialog
      :visible="showEditDialog"
      :project="projectData"
      @close="showEditDialog = false"
      @saved="showEditDialog = false; fetchDetail()"
    />
    <PhaseTransitionDialog
      v-if="showPhaseDialog"
      :project="projectData"
      :target-phase="targetPhase"
      @close="showPhaseDialog = false"
      @done="showPhaseDialog = false; fetchDetail()"
    />
    <ProjectEventModal :visible="showEventModal" :project-id="projectId" @close="showEventModal = false" />
    <ProjectAttachmentModal :visible="showAttachmentModal" :project-id="projectId" @close="showAttachmentModal = false" />

    <!-- 勘探日志编辑弹窗 -->
    <el-dialog v-model="dailyLogVisible" :title="dailyLogEditIndex >= 0 ? '编辑勘探记录' : '添加勘探记录'" width="480px">
      <el-form :model="dailyLogForm" label-width="80px">
        <el-form-item label="日期">
          <el-date-picker v-model="dailyLogForm.date" type="date" value-format="YYYY-MM-DD" style="width:100%" />
        </el-form-item>
        <el-form-item label="面积(m²)">
          <el-input-number v-model="dailyLogForm.area" :min="0" :precision="2" style="width:100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="dailyLogForm.remark" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dailyLogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveDailyLog">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.project-detail-page {
  max-width: 1100px;
}

// ===== 顶部操作栏 =====
.detail-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 12px;

  .header-left {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .project-name {
    font-size: 22px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    margin: 0;
    letter-spacing: -0.02em;
  }

  .header-actions {
    display: flex;
    gap: 8px;
  }
}

// ===== 阶段状态卡 =====
.phase-status-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  padding: 24px;
  margin-bottom: 16px;
  box-shadow: 0 4px 16px hsl(0 0% 0% / 0.04);
}

.phase-flow-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.phase-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  position: relative;

  .node-dot {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 2px solid;
    font-size: 14px;
    font-weight: 700;
    transition: all 0.3s ease;
  }

  &.passed .node-dot { color: #fff; }
  &.active .node-dot { color: #fff; transform: scale(1.15); box-shadow: 0 0 16px rgba(0,0,0,0.15); }
  &.future .node-dot { background: #E4E7ED; color: #909399; border-color: #E4E7ED; }

  .node-name {
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  &.future .node-name { color: #909399; }
}

.phase-connector {
  width: 40px;
  height: 2px;
  background: #E4E7ED;
  margin: 0 4px;
  margin-bottom: 18px;

  &.filled { background: var(--line-color, #409EFF); }
}

.current-phase-info {
  text-align: center;
}

// ===== 基本信息网格 =====
.info-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 16px;

  @media (max-width: 768px) { grid-template-columns: repeat(2, 1fr); }
}

.info-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 12px;
  padding: 14px 16px;
  box-shadow: 0 2px 8px hsl(0 0% 0% / 0.03);

  .info-label {
    font-size: 12px;
    font-weight: 600;
    color: hsl(220 9% 55%);
    margin-bottom: 4px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .info-value {
    font-size: 16px;
    font-weight: 700;
    color: hsl(224 71% 4%);

    &.highlight { color: hsl(var(--primary-h) var(--primary-s) var(--primary-l)); }
    &.green { color: #10b981; }
  }
}

// ===== 详情区块 =====
.detail-section {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  padding: 20px 24px;
  margin-bottom: 16px;
  box-shadow: 0 4px 16px hsl(0 0% 0% / 0.04);
}

.section-title {
  font-size: 16px;
  font-weight: 700;
  color: hsl(224 71% 4%);
  margin-bottom: 14px;
  padding-left: 12px;
  border-left: 4px solid hsl(var(--primary-h) var(--primary-s) var(--primary-l));
}

.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;

  .section-title { margin-bottom: 0; }
}

.empty-hint {
  text-align: center;
  color: hsl(220 9% 65%);
  font-size: 13px;
  padding: 20px 0;
}

// ===== 暗色模式 =====
:global(html.dark) {
  .project-name { color: hsl(210 40% 98%); }
  .phase-status-card, .info-card, .detail-section {
    background: hsl(230 25% 14% / 0.65);
    border-color: hsl(0 0% 100% / 0.08);
  }
  .info-label { color: hsl(218 18% 58%); }
  .info-value { color: hsl(210 40% 98%); }
  .section-title { color: hsl(210 40% 98%); }
  .empty-hint { color: hsl(218 18% 50%); }
}
</style>
