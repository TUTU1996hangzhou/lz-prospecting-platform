<!-- 进度跟踪 — 阶段全景卡片 + 统一项目列表 + 点击筛选，合并原流程总览+进度管理 -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useDictionaryStore } from '@/stores/dictionary'
import { deriveSubStatus, getPhaseName, getSubStatusName } from '@/constants/project'

const router = useRouter()
const projectStore = useProjectStore()
const dictStore = useDictionaryStore()

const loading = ref(false)
const selectedPhase = ref(null)
const filterPhase = ref(null)
const filterCity = ref(null)
const filterManager = ref(null)
const searchText = ref('')

const phases = computed(() => dictStore.projectPhases)

const cities = computed(() => [...new Set(projectStore.list.map(p => p.city).filter(Boolean))])
const managers = computed(() => [...new Set(projectStore.list.map(p => p.projectManager || p.manager || p.teamLeader).filter(Boolean))])

const filteredProjects = computed(() => {
  let list = projectStore.list
  if (selectedPhase.value) list = list.filter(p => (p.processPhase || 1) === selectedPhase.value)
  if (filterPhase.value) list = list.filter(p => (p.processPhase || 1) === filterPhase.value)
  if (filterCity.value) list = list.filter(p => p.city === filterCity.value)
  if (filterManager.value) list = list.filter(p => (p.projectManager || p.manager || p.teamLeader) === filterManager.value)
  if (searchText.value) list = list.filter(p => (p.projectName || p.name || '').includes(searchText.value))
  return list
})

function getPhaseProjectCount(phaseId) {
  return projectStore.list.filter(p => (p.processPhase || 1) === phaseId).length
}

function getSubs(phaseId) {
  return dictStore.getSubStatuses(phaseId)
}

function getSubCount(phaseId, subId) {
  return projectStore.list.filter(p => (p.processPhase || 1) === phaseId && deriveSubStatus(p) === subId).length
}

function getPhaseColor(phaseId) {
  const phase = phases.value.find(p => p.id === phaseId)
  return phase ? phase.color : '#9ca3af'
}

function getSurveyProgress(project) {
  try {
    const cp = typeof project.constructionProgress === 'string'
      ? JSON.parse(project.constructionProgress || '{}')
      : (project.constructionProgress || {})
    return cp.surveyProgress || 0
  } catch { return 0 }
}

function getPaymentProgress(project) {
  try {
    const bp = typeof project.businessProgress === 'string'
      ? JSON.parse(project.businessProgress || '{}')
      : (project.businessProgress || {})
    if (bp.totalAmount && bp.totalAmount > 0) {
      return Math.round(((bp.receivedAmount || 0) / bp.totalAmount) * 100)
    }
    return bp.paymentProgress || 0
  } catch { return 0 }
}

/** 里程碑时间线数据 */
function getMilestones(project) {
  const items = []
  const MILESTONE_NODES = [
    { field: 'contractSignTime', name: '合同签订', phaseId: 1 },
    { field: 'surveyStartTime', name: '踏勘开始', phaseId: 2 },
    { field: 'surveyEndTime', name: '踏勘完成', phaseId: 2 },
    { field: 'constructionStartTime', name: '进场施工', phaseId: 3 },
    { field: 'projectCompletionTime', name: '勘探完工', phaseId: 3 },
    { field: 'projectAcceptanceTime', name: '项目验收', phaseId: 3 },
    { field: 'reportSubmitTime', name: '报告提交', phaseId: 4 },
    { field: 'approvalTime', name: '审批通过', phaseId: 4 },
    { field: 'paymentTime', name: '结款完成', phaseId: 5 },
    { field: 'archiveTime', name: '项目归档', phaseId: 5 },
  ]

  MILESTONE_NODES.forEach(node => {
    const date = project[node.field]
    if (date) {
      items.push({
        id: node.field,
        name: node.name,
        date: date,
        phaseId: node.phaseId
      })
    }
  })
  return items.sort((a, b) => new Date(a.date) - new Date(b.date))
}

function handleViewProject(project) {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId || project.id } })
}

function handlePhaseClick(phaseId) {
  selectedPhase.value = selectedPhase.value === phaseId ? null : phaseId
}

onMounted(async () => {
  loading.value = true
  try {
    await dictStore.loadAll()
    await projectStore.fetchAllProjects()
  } catch (e) {
    console.error('加载数据失败:', e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="progress-tracking-page" v-loading="loading">
    <!-- 页面标题栏 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><DataLine /></el-icon>
        </div>
        <div>
          <h2 class="page-title">进度跟踪</h2>
          <p class="page-desc">5大阶段全景跟踪，筛选定位项目</p>
        </div>
      </div>
    </div>

    <!-- 区块一：5大阶段全景卡片 -->
    <div class="phase-cards">
      <div
        v-for="phase in phases"
        :key="phase.id"
        class="phase-card"
        :class="{ active: selectedPhase === phase.id }"
        :style="{ borderLeftColor: phase.color }"
        @click="handlePhaseClick(phase.id)"
      >
        <div class="phase-dot" :style="{ backgroundColor: phase.color }"></div>
        <div class="phase-name">{{ phase.name }}</div>
        <div class="phase-count">{{ getPhaseProjectCount(phase.id) }} 个项目</div>
        <div class="sub-statuses">
          <span v-for="sub in getSubs(phase.id)" :key="sub.id" class="sub-tag">
            {{ sub.name }}: {{ getSubCount(phase.id, sub.id) }}
          </span>
        </div>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="filter-bar">
      <el-select v-model="filterPhase" placeholder="阶段筛选" clearable style="width: 180px">
        <el-option v-for="p in phases" :key="p.id" :label="p.name" :value="p.id" />
      </el-select>
      <el-select v-model="filterCity" placeholder="城市筛选" clearable style="width: 180px">
        <el-option v-for="c in cities" :key="c" :label="c" :value="c" />
      </el-select>
      <el-select v-model="filterManager" placeholder="负责人筛选" clearable style="width: 180px">
        <el-option v-for="m in managers" :key="m" :label="m" :value="m" />
      </el-select>
      <el-input v-model="searchText" placeholder="搜索项目名称" clearable prefix-icon="Search" style="width: 240px" />
      <span class="filter-result">共 {{ filteredProjects.length }} 个项目</span>
    </div>

    <!-- 区块二：统一项目列表 -->
    <div class="table-card">
      <el-table
        :data="filteredProjects"
        stripe
        row-key="projectId"
        style="width: 100%"
        @row-click="(row) => handleViewProject(row)"
      >
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="expand-content">
              <h4>里程碑时间线</h4>
              <el-timeline v-if="getMilestones(row).length > 0">
                <el-timeline-item
                  v-for="ms in getMilestones(row)"
                  :key="ms.id"
                  :timestamp="ms.date"
                  placement="top"
                  :color="getPhaseColor(ms.phaseId)"
                >
                  {{ ms.name }}
                </el-timeline-item>
              </el-timeline>
              <div v-else class="no-milestones">暂无里程碑记录</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="projectName" label="项目名称" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.projectName || row.name }}
          </template>
        </el-table-column>
        <el-table-column label="当前阶段" width="120">
          <template #default="{ row }">
            <el-tag size="small" :color="getPhaseColor(row.processPhase || 1)" style="color: #fff; border: none;">
              {{ getPhaseName(row.processPhase || 1) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="子状态" width="120">
          <template #default="{ row }">
            {{ getSubStatusName(deriveSubStatus(row)) }}
          </template>
        </el-table-column>
        <el-table-column prop="city" label="城市" width="100" />
        <el-table-column label="负责人" width="100">
          <template #default="{ row }">
            {{ row.projectManager || row.manager || row.teamLeader || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="勘探进度" width="140">
          <template #default="{ row }">
            <el-progress
              :percentage="getSurveyProgress(row)"
              :stroke-width="10"
              :color="getSurveyProgress(row) >= 100 ? '#10B981' : '#D97706'"
            />
          </template>
        </el-table-column>
        <el-table-column label="商务进度" width="140">
          <template #default="{ row }">
            <el-progress
              :percentage="getPaymentProgress(row)"
              :stroke-width="10"
              :color="getPaymentProgress(row) >= 100 ? '#10B981' : '#409EFF'"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="primary" link @click.stop="handleViewProject(row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<style scoped lang="scss">
.progress-tracking-page {
  max-width: 1440px;
}

.page-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;

  .header-info {
    display: flex;
    align-items: center;
    gap: 14px;

    .header-icon {
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: hsl(0 0% 100% / 0.45);
      backdrop-filter: saturate(180%) blur(16px);
      -webkit-backdrop-filter: saturate(180%) blur(16px);
      border: 1px solid hsl(0 0% 100% / 0.50);
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow:
        0 4px 12px hsl(0 0% 0% / 0.04),
        inset 0 1px 0 0 hsl(0 0% 100% / 0.40);
    }
  }

  .page-title {
    font-size: 24px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    margin: 0;
    letter-spacing: -0.03em;
  }

  .page-desc {
    font-size: 13px;
    color: hsl(220 9% 55%);
    margin: 3px 0 0;
    font-weight: 500;
  }
}

// ===== 5大阶段全景卡片 =====
.phase-cards {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 14px;
  margin-bottom: 24px;

  @media (max-width: 1024px) { grid-template-columns: repeat(3, 1fr); }
  @media (max-width: 640px) { grid-template-columns: 1fr; }
}

.phase-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-left: 4px solid #9ca3af;
  border-radius: 16px;
  padding: 18px 20px;
  cursor: pointer;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);

  &:hover {
    box-shadow: 0 12px 40px hsl(0 0% 0% / 0.08);
    transform: translateY(-2px);
  }

  &.active {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    box-shadow: 0 4px 16px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.12);
  }

  .phase-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
    margin-right: 8px;
  }

  .phase-name {
    font-size: 16px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    display: inline;
  }

  .phase-count {
    font-size: 13px;
    color: hsl(220 9% 55%);
    margin-top: 8px;
    font-weight: 500;
  }

  .sub-statuses {
    margin-top: 10px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;

    .sub-tag {
      font-size: 11px;
      color: hsl(220 9% 55%);
      background: hsl(0 0% 100% / 0.50);
      border: 1px solid hsl(0 0% 100% / 0.55);
      border-radius: 8px;
      padding: 2px 8px;
    }
  }
}

// ===== 筛选栏 =====
.filter-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;

  .filter-result {
    font-size: 13px;
    color: hsl(220 9% 55%);
    font-weight: 500;
    margin-left: auto;
  }
}

// ===== 项目列表 =====
.table-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  overflow: hidden;
  padding: 16px;
}

.expand-content {
  padding: 12px 20px;

  h4 {
    font-size: 14px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0 0 12px;
  }

  .no-milestones {
    color: hsl(220 9% 55%);
    font-size: 13px;
    padding: 12px 0;
  }
}

// ===== 暗色模式 =====
:global(html.dark) {
  .page-title { color: hsl(210 40% 98%); }
  .page-desc { color: hsl(218 18% 50%); }

  .phase-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
    border-left-color: inherit;

    .phase-name { color: hsl(210 40% 98%); }

    .sub-tag {
      background: hsl(230 25% 14% / 0.40);
      border-color: hsl(0 0% 100% / 0.06);
    }
  }

  .table-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .expand-content h4 { color: hsl(210 40% 98%); }
}
</style>
