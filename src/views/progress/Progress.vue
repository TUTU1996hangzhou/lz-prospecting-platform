<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProjectList } from '../../api/project'
import { PROJECT_PHASES } from '../../constants/project'

const router = useRouter()
const loading = ref(false)
const projectList = ref([])

// 10子阶段颜色映射
const SUB_PHASE_COLORS = {
  1: '#5B8DC9', 2: '#6ECF7A', 3: '#3A7D44',
  4: '#E8A83E', 5: '#D97706', 6: '#B45309',
  7: '#9333EA', 8: '#7C3AED', 9: '#34D399', 10: '#059669'
}

const fetchProjectList = async () => {
  loading.value = true
  try {
    const res = await getProjectList({ page: 1, pageSize: 1000 })
    projectList.value = res.data?.records || []
  } catch (error) {
    console.error('获取项目列表失败:', error)
    ElMessage.error('获取项目列表失败，请刷新重试')
  } finally {
    loading.value = false
  }
}

// 格式化金额
const formatAmount = (amount) => {
  if (amount == null) return '-'
  return amount.toLocaleString()
}

// 格式化面积
const formatArea = (area) => {
  if (area == null) return '-'
  return Number(area).toLocaleString()
}

// 项目状态统计
const projectStatusStats = computed(() => {
  const total = projectList.value.length
  const normal = projectList.value.filter(p => p.status).length
  const abnormal = total - normal
  return { total, normal, abnormal, normalRate: total > 0 ? ((normal / total) * 100).toFixed(2) : 0 }
})

// 10子阶段分布
const phaseDistribution = computed(() => {
  const phases = {}
  PROJECT_PHASES.forEach(p => {
    phases[p.id] = { id: p.id, name: p.name, count: 0, color: SUB_PHASE_COLORS[p.id] || '#909399' }
  })
  projectList.value.forEach(p => {
    const phase = p.processPhase || 1
    if (phases[phase]) {
      phases[phase].count++
    }
  })
  return Object.values(phases)
})

// 勘探进度统计
const explorationProgressStats = computed(() => {
  const stats = {
    notStarted: { name: '未开始', count: 0, totalArea: 0 },
    inProgress: { name: '勘探中', count: 0, totalArea: 0 },
    completed: { name: '已完成', count: 0, totalArea: 0 }
  }
  projectList.value.forEach(p => {
    const progress = p.constructionProgress?.surveyProgress || 0
    const area = p.area || 0
    if (progress === 0) {
      stats.notStarted.count++
      stats.notStarted.totalArea += area
    } else if (progress < 100) {
      stats.inProgress.count++
      stats.inProgress.totalArea += area
    } else {
      stats.completed.count++
      stats.completed.totalArea += area
    }
  })
  return stats
})

// 获取子阶段名称
const getSubPhaseName = (subPhaseId) => {
  const sp = PROJECT_PHASES.find(p => p.id === subPhaseId)
  return sp?.name || '未知'
}

const handleViewProject = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
}

onMounted(() => {
  fetchProjectList()
})
</script>

<template>
  <div class="progress-page">
    <div class="page-header">
      <div class="page-title">进度管理</div>
    </div>

    <el-card v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>项目进度总览</span>
        </div>
      </template>

      <!-- 商务进度表格 -->
      <div class="section">
        <div class="section-title">
          <el-icon><Money /></el-icon>
          商务进度
        </div>
        <el-table :data="projectList" stripe border style="width: 100%">
          <el-table-column prop="name" label="项目名称" min-width="250" show-overflow-tooltip />
          <el-table-column label="总金额" width="140" align="right">
            <template #default="{ row }">
              <span class="amount">{{ formatAmount(row.businessProgress?.totalAmount) }} 元</span>
            </template>
          </el-table-column>
          <el-table-column label="已收款" width="140" align="right">
            <template #default="{ row }">
              <span class="amount received">{{ formatAmount(row.businessProgress?.receivedAmount) }} 元</span>
            </template>
          </el-table-column>
          <el-table-column label="收款进度" width="150">
            <template #default="{ row }">
              <el-progress
                :percentage="row.businessProgress?.paymentProgress || 0"
                :stroke-width="12"
              />
            </template>
          </el-table-column>
          <el-table-column prop="businessProgress.businessOwner" label="负责人" width="100" />
          <el-table-column label="预计结款" width="120">
            <template #default="{ row }">
              {{ row.businessProgress?.expectedPaymentDate || '-' }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="100" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link @click="handleViewProject(row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 施工进度表格 -->
      <div class="section">
        <div class="section-title">
          <el-icon><Setting /></el-icon>
          施工进度
        </div>
        <el-table :data="projectList" stripe border style="width: 100%">
          <el-table-column prop="name" label="项目名称" min-width="250" show-overflow-tooltip />
          <el-table-column label="勘探进度" width="150">
            <template #default="{ row }">
              <el-progress
                :percentage="row.constructionProgress?.surveyProgress || 0"
                :stroke-width="12"
                :color="row.constructionProgress?.surveyProgress === 100 ? '#10B981' : '#D97706'"
              />
            </template>
          </el-table-column>
          <el-table-column label="当前阶段" width="120">
            <template #default="{ row }">
              <el-tag type="primary" size="small">{{ getSubPhaseName(row.processPhase) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="现场状态" width="100">
            <template #default="{ row }">
              <el-tag
                :type="row.constructionProgress?.siteStatus === '进行中' ? 'success' : row.constructionProgress?.siteStatus === '已完成' ? 'info' : row.processPhase >= 5 ? 'success' : row.processPhase >= 4 ? 'warning' : 'info'"
                size="small"
              >
                {{ row.constructionProgress?.siteStatus || (row.processPhase >= 5 ? '进行中' : row.processPhase > 6 ? '已完成' : '-') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="预计完成" width="120">
            <template #default="{ row }">
              {{ row.constructionProgress?.estimatedCompletion || '-' }}
            </template>
          </el-table-column>
          <el-table-column label="项目进度" width="150">
            <template #default="{ row }">
              <el-progress
                :percentage="row.progress || row.constructionProgress?.surveyProgress || 0"
                :stroke-width="12"
                :color="(row.progress || row.constructionProgress?.surveyProgress || 0) === 100 ? '#10B981' : '#D97706'"
              />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="100" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link @click="handleViewProject(row)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-card>

    <!-- 流程阶段分析（10子阶段） -->
    <el-card class="stat-section" v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>各阶段项目分布（10子阶段）</span>
        </div>
      </template>
      <div class="phase-distribution">
        <div v-for="phase in phaseDistribution" :key="phase.id" class="phase-item">
          <div class="phase-info">
            <span class="phase-dot" :style="{ backgroundColor: phase.color }"></span>
            <span class="phase-name">{{ phase.name }}</span>
            <span class="phase-count">{{ phase.count }}个项目</span>
          </div>
          <div class="phase-bar">
            <div
              class="phase-bar-fill"
              :style="{
                width: `${projectStatusStats.total > 0 ? (phase.count / projectStatusStats.total) * 100 : 0}%`,
                backgroundColor: phase.color
              }"
            ></div>
          </div>
          <span class="phase-percent">
            {{ projectStatusStats.total > 0 ? ((phase.count / projectStatusStats.total) * 100).toFixed(1) : 0 }}%
          </span>
        </div>
      </div>
    </el-card>

    <el-card class="stat-section" v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>勘探进度分布</span>
        </div>
      </template>
      <el-row :gutter="20">
        <el-col :span="8">
          <div class="progress-stat not-started">
            <div class="progress-stat-value">{{ explorationProgressStats.notStarted.count }}</div>
            <div class="progress-stat-label">未开始</div>
            <div class="progress-stat-detail">面积: {{ formatArea(explorationProgressStats.notStarted.totalArea) }} m²</div>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="progress-stat in-progress">
            <div class="progress-stat-value">{{ explorationProgressStats.inProgress.count }}</div>
            <div class="progress-stat-label">勘探中</div>
            <div class="progress-stat-detail">面积: {{ formatArea(explorationProgressStats.inProgress.totalArea) }} m²</div>
          </div>
        </el-col>
        <el-col :span="8">
          <div class="progress-stat completed">
            <div class="progress-stat-value">{{ explorationProgressStats.completed.count }}</div>
            <div class="progress-stat-label">已完成</div>
            <div class="progress-stat-detail">面积: {{ formatArea(explorationProgressStats.completed.totalArea) }} m²</div>
          </div>
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.progress-page {
  .page-header {
    margin-bottom: 16px;

    .page-title {
      font-size: 20px;
      font-weight: 600;
      color: #303133;
    }
  }

  .card-header {
    font-weight: 600;
    color: #303133;
  }

  .section {
    margin-bottom: 32px;

    &:last-child {
      margin-bottom: 0;
    }
  }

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

  .amount {
    font-weight: 600;
    color: #2D5B99;

    &.received {
      color: #10B981;
    }
  }

  .stat-section {
    margin-top: 20px;
  }

  // 流程阶段分布样式
  .phase-distribution {
    .phase-item {
      display: flex;
      align-items: center;
      padding: 10px 0;
      border-bottom: 1px solid rgba(0, 0, 0, 0.04);

      &:last-child {
        border-bottom: none;
      }
    }

    .phase-info {
      width: 140px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 6px;

      .phase-dot {
        width: 8px;
        height: 8px;
        border-radius: 2px;
        flex-shrink: 0;
      }

      .phase-name {
        font-size: 13px;
        color: #303133;
        font-weight: 500;
        white-space: nowrap;
      }

      .phase-count {
        font-size: 11px;
        color: #909399;
        white-space: nowrap;
      }
    }

    .phase-bar {
      flex: 1;
      height: 18px;
      background: #f0f2f5;
      border-radius: 9px;
      overflow: hidden;
      margin: 0 16px;

      .phase-bar-fill {
        height: 100%;
        border-radius: 9px;
        transition: width 0.6s ease;
      }
    }

    .phase-percent {
      width: 55px;
      text-align: right;
      font-size: 13px;
      font-weight: 600;
      color: #303133;
    }
  }

  // 勘探进度分布样式
  .progress-stat {
    text-align: center;
    padding: 20px;
    border-radius: 8px;
    background: #f8f9fb;

    &.not-started {
      background: rgba(144, 147, 153, 0.1);
    }

    &.in-progress {
      background: rgba(217, 119, 6, 0.1);
    }

    &.completed {
      background: rgba(16, 185, 129, 0.1);
    }

    .progress-stat-value {
      font-size: 32px;
      font-weight: 700;
      color: #303133;
    }

    .progress-stat-label {
      font-size: 14px;
      color: #606266;
      margin-top: 8px;
    }

    .progress-stat-detail {
      font-size: 12px;
      color: #909399;
      margin-top: 4px;
    }
  }
}
</style>
