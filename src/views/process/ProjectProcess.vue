<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getProjectList } from '../../api/project'
import { PROJECT_PHASES } from '../../constants/project'

const router = useRouter()
const loading = ref(false)
const projectList = ref([])

// 5个主要流程阶段
const mainPhases = [
  { id: 1, name: '合同签订', icon: 'Document', color: '#2D5B99' },
  { id: 2, name: '现场踏勘', icon: 'Location', color: '#3A7D44' },
  { id: 3, name: '进场勘探', icon: 'Tools', color: '#D97706' },
  { id: 4, name: '报告审核', icon: 'DocumentCopy', color: '#7C3AED' },
  { id: 5, name: '结款归档', icon: 'Money', color: '#10B981' }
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

// 根据项目流程状态获取阶段进度
const getProjectPhaseProgress = (project) => {
  return project.processPhase || 1
}

// 根据 processPhase 映射阶段名称（兼容后端不返回 processStatus 的情况）
const PHASE_NAME_MAP = {
  1: '合同签订',
  2: '现场踏勘',
  3: '进场勘探',
  4: '报告审核',
  5: '结款归档'
}

// 获取项目当前阶段信息
const getCurrentPhaseInfo = (project) => {
  const phase = project.processPhase || 1
  return { id: phase, name: PHASE_NAME_MAP[phase] || '未知' }
}

// 获取阶段状态
const getPhaseStatus = (project, phaseId) => {
  const currentPhase = project.processPhase || 1
  if (phaseId < currentPhase) return 'completed'
  if (phaseId === currentPhase) return 'current'
  return 'pending'
}

// 获取阶段项目百分比（保留两位小数）
const getPhasePercentage = (phaseId) => {
  if (projectList.value.length === 0) return 0
  const count = getPhaseProjectCount(phaseId)
  return Number((count / projectList.value.length * 100).toFixed(2))
}

// 跳转到项目详情
const handleViewProject = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
}

// 统计各阶段项目数量
const getPhaseProjectCount = (phaseId) => {
  return projectList.value.filter(p => p.processPhase === phaseId && !p.isArchived).length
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

      <!-- 主要流程阶段 -->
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
          <div class="phase-count">{{ getPhaseProjectCount(phase.id) }} 个项目</div>
          <div class="phase-progress">
            <el-progress
              :percentage="getPhasePercentage(phase.id)"
              :stroke-width="6"
              :color="phase.color"
            />
          </div>
        </div>
      </div>

      <!-- 详细流程阶段 -->
      <div class="detail-phases">
        <div class="section-title">
          <el-icon><List /></el-icon>
          详细流程阶段
        </div>

        <el-table :data="projectList" stripe border style="width: 100%">
          <el-table-column prop="name" label="项目名称" min-width="250" show-overflow-tooltip />
          <el-table-column label="当前阶段" width="180">
            <template #default="{ row }">
              <el-tag
                :type="row.isArchived ? 'info' : 'primary'"
                size="small"
              >
                {{ getCurrentPhaseInfo(row).name }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="流程进度" width="200">
            <template #default="{ row }">
              <el-steps :space="50" :active="getProjectPhaseProgress(row) - 1" finish-status="success" size="small">
                <el-step title="合同" />
                <el-step title="踏勘" />
                <el-step title="勘探" />
                <el-step title="报告" />
                <el-step title="归档" />
              </el-steps>
            </template>
          </el-table-column>
          <el-table-column label="合同状态" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.processPhase > 1" type="success" size="small">已签订</el-tag>
              <el-tag v-else type="warning" size="small">待签订</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="踏勘状态" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.processPhase > 2" type="success" size="small">已完成</el-tag>
              <el-tag v-else-if="row.processPhase === 2" type="warning" size="small">待踏勘</el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="勘探进度" width="120">
            <template #default="{ row }">
              <template v-if="row.constructionProgress">
                <el-progress
                  :percentage="Number((row.constructionProgress.surveyProgress || 0).toFixed(2))"
                  :stroke-width="8"
                  :color="row.constructionProgress.surveyProgress === 100 ? '#10B981' : '#D97706'"
                />
              </template>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="验收状态" width="100">
            <template #default="{ row }">
              <el-tag v-if="row.processPhase > 4" type="success" size="small">已验收</el-tag>
              <el-tag v-else-if="row.processPhase === 4" type="warning" size="small">待验收</el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="报告状态" width="120">
            <template #default="{ row }">
              <el-tag v-if="row.processPhase > 4" type="success" size="small">已完成</el-tag>
              <el-tag v-else-if="row.processPhase === 4" type="primary" size="small">审核中</el-tag>
              <el-tag v-else-if="row.processPhase === 3" type="warning" size="small">待编制</el-tag>
              <span v-else>-</span>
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