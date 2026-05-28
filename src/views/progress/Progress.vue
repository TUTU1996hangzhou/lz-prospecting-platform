<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getProjectList } from '../../api/project'

const router = useRouter()
const loading = ref(false)
const projectList = ref([])

// 流程阶段名称映射（兼容后端不返回 currentPhase 的情况）
const PHASE_NAMES = { 1: '合同签订', 2: '现场踏勘', 3: '进场勘探', 4: '报告审核', 5: '结款归档' }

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

// 格式化金额
const formatAmount = (amount) => {
  if (amount == null) return '-'
  return amount.toLocaleString()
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
              <el-tag type="primary" size="small">{{ row.constructionProgress?.currentPhase || PHASE_NAMES[row.processPhase] || '-' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="现场状态" width="100">
            <template #default="{ row }">
              <el-tag
                :type="row.constructionProgress?.siteStatus === '进行中' ? 'success' : row.constructionProgress?.siteStatus === '已完成' ? 'info' : row.processPhase === 3 ? 'success' : 'warning'"
                size="small"
              >
                {{ row.constructionProgress?.siteStatus || (row.processPhase === 3 ? '进行中' : row.processPhase > 3 ? '已完成' : '-') }}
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
}
</style>