<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getProjectList } from '../../api/project'
import { PROJECT_PHASES } from '../../constants/project'

const router = useRouter()
const loading = ref(false)
const projectList = ref([])

// 5个主阶段（概览卡片）
const mainPhases = [
  { id: 1, name: '合同签订', icon: 'Document', color: '#2D5B99', subRange: [1, 1] },
  { id: 2, name: '现场踏勘', icon: 'Location', color: '#3A7D44', subRange: [2, 3] },
  { id: 3, name: '进场勘探', icon: 'Tools', color: '#D97706', subRange: [4, 6] },
  { id: 4, name: '报告审核', icon: 'DocumentCopy', color: '#7C3AED', subRange: [7, 8] },
  { id: 5, name: '结款归档', icon: 'Money', color: '#059669', subRange: [9, 10] }
]

const fetchProjectList = async () => {
  loading.value = true
  try {
    const res = await getProjectList({ page: 1, pageSize: 100 })
    projectList.value = res.data?.records || []
  } catch (error) {
    console.error('获取项目列表失败:', error)
  } finally {
    loading.value = false
  }
}

// 根据 processPhase 获取阶段详情（10子阶段）
const getCurrentPhaseInfo = (project) => {
  const phase = project.processPhase || 1
  const phaseDef = PROJECT_PHASES.find(p => p.id === phase)
  return {
    id: phase,
    name: phaseDef?.name || '未知',
    icon: phaseDef?.icon || 'QuestionFilled',
    description: phaseDef?.description || ''
  }
}

// 获取主阶段 ID（从 10 子阶段映射到 5 主阶段）
const getMainPhaseId = (subPhase) => {
  if (subPhase <= 1) return 1
  if (subPhase <= 3) return 2
  if (subPhase <= 6) return 3
  if (subPhase <= 8) return 4
  return 5
}

// 获取阶段项目百分比
const getPhasePercentage = (mainPhase) => {
  if (projectList.value.length === 0) return 0
  const [subMin, subMax] = mainPhase.subRange
  const count = projectList.value.filter(p => {
    const sp = p.processPhase || 1
    return sp >= subMin && sp <= subMax && !p.isArchived
  }).length
  return Number((count / projectList.value.length * 100).toFixed(2))
}

// 获取主阶段项目数
const getPhaseProjectCount = (mainPhase) => {
  const [subMin, subMax] = mainPhase.subRange
  return projectList.value.filter(p => {
    const sp = p.processPhase || 1
    return sp >= subMin && sp <= subMax && !p.isArchived
  }).length
}

// 获取子阶段状态标签
const getSubPhaseTag = (project, subPhaseId) => {
  const current = project.processPhase || 1
  const phaseDef = PROJECT_PHASES.find(p => p.id === subPhaseId)
  if (subPhaseId < current) return { text: phaseDef?.name || '已完成', type: 'success' }
  if (subPhaseId === current) return { text: phaseDef?.name || '当前', type: 'warning' }
  return { text: phaseDef?.name || '待处理', type: 'info' }
}

// 获取勘探状态文本
const getExplorationStatus = (project) => {
  const sp = project.processPhase || 1
  if (sp >= 6) return { text: '已完成', type: 'success' }
  if (sp >= 5) return { text: '进行中', type: 'warning' }
  if (sp >= 4) return { text: '待审批', type: 'info' }
  return { text: '-', type: 'info' }
}

// 获取报告状态文本
const getReportStatus = (project) => {
  const sp = project.processPhase || 1
  if (sp >= 8) return { text: '已审批', type: 'success' }
  if (sp >= 7) return { text: '审核中', type: 'primary' }
  return { text: '-', type: 'info' }
}

// 获取结款状态文本
const getPaymentStatus = (project) => {
  const sp = project.processPhase || 1
  if (sp >= 10) return { text: '已归档', type: 'success' }
  if (sp >= 9) return { text: '待结款', type: 'warning' }
  return { text: '-', type: 'info' }
}

// 跳转到项目详情
const handleViewProject = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
}

onMounted(() => {
  fetchProjectList()
})
</script>

<template>
  <div class="process-page">
    <div class="page-header">
      <div class="page-title">项目流程管理</div>
    </div>

    <el-card v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>项目流程总览</span>
          <span class="project-count">共 {{ projectList.length }} 个项目</span>
        </div>
      </template>

      <!-- 5大主阶段概览 -->
      <div class="main-phases">
        <div
          v-for="phase in mainPhases"
          :key="phase.id"
          class="phase-item"
        >
          <div class="phase-icon" :style="{ backgroundColor: phase.color }">
            <el-icon><component :is="phase.icon" /></el-icon>
          </div>
          <div class="phase-name">{{ phase.name }}</div>
          <div class="phase-count">{{ getPhaseProjectCount(phase) }} 个项目</div>
          <div class="phase-progress">
            <el-progress
              :percentage="getPhasePercentage(phase)"
              :stroke-width="6"
              :color="phase.color"
            />
          </div>
        </div>
      </div>

      <!-- 10子阶段流程统计 -->
      <div class="sub-phases-section">
        <div class="section-title">
          <el-icon><List /></el-icon>
          子阶段分布
        </div>
        <div class="sub-phase-grid">
          <div
            v-for="sp in PROJECT_PHASES"
            :key="sp.id"
            class="sub-phase-card"
            :class="{ 'is-active': projectList.some(p => (p.processPhase || 1) === sp.id) }"
          >
            <div class="sp-icon">
              <el-icon><component :is="sp.icon" /></el-icon>
            </div>
            <div class="sp-info">
              <div class="sp-name">{{ sp.name }}</div>
              <div class="sp-desc">{{ sp.description }}</div>
            </div>
            <div class="sp-count">
              {{ projectList.filter(p => (p.processPhase || 1) === sp.id).length }}
            </div>
          </div>
        </div>
      </div>

      <!-- 项目列表 -->
      <div class="detail-phases">
        <div class="section-title">
          <el-icon><List /></el-icon>
          项目明细
        </div>

        <el-table :data="projectList" stripe border style="width: 100%">
          <el-table-column prop="name" label="项目名称" min-width="220" show-overflow-tooltip />
          <el-table-column label="当前阶段" width="160">
            <template #default="{ row }">
              <el-tag
                :type="row.isArchived ? 'info' : 'primary'"
                size="small"
              >
                {{ getCurrentPhaseInfo(row).name }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="子阶段进度" width="280">
            <template #default="{ row }">
              <el-steps :space="28" :active="(row.processPhase || 1) - 1" finish-status="success" size="small" align-center>
                <el-step v-for="sp in PROJECT_PHASES" :key="sp.id" :title="sp.name.replace('待', '').replace('已', '')" />
              </el-steps>
            </template>
          </el-table-column>
          <el-table-column label="合同" width="80" align="center">
            <template #default="{ row }">
              <el-tag v-if="(row.processPhase || 1) > 1" type="success" size="small">已签</el-tag>
              <el-tag v-else type="warning" size="small">待签</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="踏勘" width="80" align="center">
            <template #default="{ row }">
              <el-tag v-if="(row.processPhase || 1) > 3" type="success" size="small">完成</el-tag>
              <el-tag v-else-if="(row.processPhase || 1) >= 2" type="warning" size="small">进行</el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="勘探" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="getExplorationStatus(row).type" size="small">{{ getExplorationStatus(row).text }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="报告" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="getReportStatus(row).type" size="small">{{ getReportStatus(row).text }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="结款" width="80" align="center">
            <template #default="{ row }">
              <el-tag :type="getPaymentStatus(row).type" size="small">{{ getPaymentStatus(row).text }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="80" fixed="right" align="center">
            <template #default="{ row }">
              <el-button type="primary" link @click="handleViewProject(row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.process-page {
  .page-header {
    margin-bottom: 16px;

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #303133;
    }
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;

    .project-count {
      font-size: 14px;
      color: #909399;
    }
  }
}

.main-phases {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
  margin-bottom: 32px;

  .phase-item {
    text-align: center;
    padding: 20px;
    background: #F5F7FA;
    border-radius: 8px;

    .phase-icon {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 12px;
      font-size: 24px;
      color: #fff;
    }

    .phase-name {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
      margin-bottom: 8px;
    }

    .phase-count {
      font-size: 14px;
      color: #909399;
      margin-bottom: 12px;
    }

    .phase-progress {
      padding: 0 10px;
    }
  }
}

.sub-phases-section {
  margin-bottom: 32px;
}

.sub-phase-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;

  .sub-phase-card {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    background: #fafbfc;
    border-radius: 8px;
    border: 1px solid #ebeef5;
    transition: all 0.2s;

    &.is-active {
      border-color: #409eff;
      background: #f0f5ff;
    }

    .sp-icon {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: #e4e7ed;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      color: #606266;
      flex-shrink: 0;
    }

    .sp-info {
      flex: 1;
      min-width: 0;

      .sp-name {
        font-size: 13px;
        font-weight: 600;
        color: #303133;
      }

      .sp-desc {
        font-size: 11px;
        color: #909399;
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    .sp-count {
      width: 28px;
      height: 28px;
      border-radius: 14px;
      background: #409eff;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 600;
      flex-shrink: 0;
    }
  }
}

.detail-phases {
  .section-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 600;
    color: #303133;
    margin-bottom: 16px;
    padding-left: 12px;
    border-left: 4px solid #165DFF;
  }
}
</style>
