<script setup>
import { ref, computed, onMounted, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getProjectList, getProjectStatistics, exportProjects } from '../api/project'
import { PROJECT_PHASES } from '../constants/project'
import dayjs from 'dayjs'

const router = useRouter()
const loading = ref(false)
const activeTab = ref('overview')

// 项目列表数据
const projectList = ref([])
const statistics = ref({
  total: 0,
  normal: 0,
  abnormal: 0,
  byType: []
})

// 筛选条件
const filterParams = reactive({
  year: new Date().getFullYear(),
  city: '',
  phase: ''
})

// 年份选项
const yearOptions = computed(() => {
  const currentYear = new Date().getFullYear()
  return Array.from({ length: 5 }, (_, i) => currentYear - i)
})

// 城市选项
const cityOptions = ['金华市', '杭州市', '宁波市', '温州市', '嘉兴市', '湖州市', '绍兴市', '衢州市', '舟山市', '台州市', '丽水市']

// 获取项目列表
const fetchProjectList = async () => {
  loading.value = true
  try {
    const res = await getProjectList({ page: 1, pageSize: 1000 })
    projectList.value = res.data?.records || []
  } catch (error) {
    console.error('获取项目列表失败:', error)
  } finally {
    loading.value = false
  }
}

// 获取统计数据
const fetchStatistics = async () => {
  try {
    const res = await getProjectStatistics()
    if (res.data) {
      statistics.value = res.data
    }
  } catch (error) {
    console.error('获取统计数据失败:', error)
  }
}

// ============ 统计分析计算 ============

// 按年份筛选的项目
const filteredProjects = computed(() => {
  return projectList.value.filter(p => {
    if (filterParams.year) {
      const commissionYear = dayjs(p.commissionTime).year()
      if (commissionYear !== filterParams.year) return false
    }
    if (filterParams.city && p.city !== filterParams.city) return false
    return true
  })
})

// 项目状态统计
const projectStatusStats = computed(() => {
  const total = filteredProjects.value.length
  const normal = filteredProjects.value.filter(p => p.status).length
  const abnormal = total - normal
  return { total, normal, abnormal, normalRate: total > 0 ? ((normal / total) * 100).toFixed(2) : 0 }
})

// 10子阶段颜色映射
const SUB_PHASE_COLORS = {
  1: '#5B8DC9', 2: '#6ECF7A', 3: '#3A7D44',
  4: '#E8A83E', 5: '#D97706', 6: '#B45309',
  7: '#9333EA', 8: '#7C3AED', 9: '#34D399', 10: '#059669'
}

// 流程阶段分布（10子阶段）
const phaseDistribution = computed(() => {
  const phases = {}
  PROJECT_PHASES.forEach(p => {
    phases[p.id] = { id: p.id, name: p.name, count: 0, color: SUB_PHASE_COLORS[p.id] || '#909399', projects: [] }
  })
  filteredProjects.value.forEach(p => {
    const phase = p.processPhase || 1
    if (phases[phase]) {
      phases[phase].count++
      phases[phase].projects.push(p)
    }
  })
  return Object.values(phases)
})

// 勘探进度统计
const explorationProgressStats = computed(() => {
  const stats = {
    notStarted: { name: '未开始', count: 0, totalArea: 0 },
    inProgress: { name: '勘探中', count: 0, totalArea: 0, totalExplored: 0 },
    completed: { name: '已完成', count: 0, totalArea: 0 }
  }
  filteredProjects.value.forEach(p => {
    const progress = p.constructionProgress?.surveyProgress || 0
    const area = p.area || 0
    if (progress === 0) {
      stats.notStarted.count++
      stats.notStarted.totalArea += area
    } else if (progress < 100) {
      stats.inProgress.count++
      stats.inProgress.totalArea += area
      stats.inProgress.totalExplored += (area * progress / 100)
    } else {
      stats.completed.count++
      stats.completed.totalArea += area
    }
  })
  return stats
})

// 商务收款统计
const businessPaymentStats = computed(() => {
  let totalAmount = 0
  let receivedAmount = 0
  let pendingAmount = 0
  filteredProjects.value.forEach(p => {
    const bp = p.businessProgress || {}
    totalAmount += bp.totalAmount || 0
    receivedAmount += bp.receivedAmount || 0
  })
  pendingAmount = totalAmount - receivedAmount
  return {
    totalAmount,
    receivedAmount,
    pendingAmount,
    paymentRate: totalAmount > 0 ? ((receivedAmount / totalAmount) * 100).toFixed(2) : 0
  }
})

// 月度项目数量统计
const monthlyProjectStats = computed(() => {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    name: `${i + 1}月`,
    count: 0,
    amount: 0
  }))
  filteredProjects.value.forEach(p => {
    const month = dayjs(p.commissionTime).month() + 1
    if (month >= 1 && month <= 12) {
      months[month - 1].count++
      months[month - 1].amount += p.businessProgress?.totalAmount || 0
    }
  })
  return months
})

// 勘探面积统计
const areaStats = computed(() => {
  let totalArea = 0
  let exploredArea = 0
  filteredProjects.value.forEach(p => {
    totalArea += p.area || 0
    const cp = p.constructionProgress
    if (cp) {
      exploredArea += cp.exploredArea || 0
    }
  })
  return {
    totalArea,
    exploredArea,
    remainingArea: totalArea - exploredArea,
    explorationRate: totalArea > 0 ? ((exploredArea / totalArea) * 100).toFixed(2) : 0
  }
})

// 人员工作量统计
const personnelWorkloadStats = computed(() => {
  const personnelMap = {}
  filteredProjects.value.forEach(p => {
    const leader = p.teamLeader || '未知'
    if (!personnelMap[leader]) {
      personnelMap[leader] = { name: leader, projectCount: 0, totalArea: 0 }
    }
    personnelMap[leader].projectCount++
    personnelMap[leader].totalArea += p.area || 0
  })
  return Object.values(personnelMap).sort((a, b) => b.projectCount - a.projectCount)
})

// 获取阶段名称（10子阶段）
const getPhaseName = (phase) => {
  const sp = PROJECT_PHASES.find(p => p.id === phase)
  return sp?.name || '未知'
}

// 格式化金额
const formatAmount = (amount) => {
  if (!amount) return '0'
  return Number(amount).toLocaleString()
}

// 格式化面积
const formatArea = (area) => {
  if (!area) return '0'
  return Number(area).toLocaleString()
}

// 导出报表
const handleExportReport = async (type) => {
  try {
    await ElMessageBox.confirm(`确定要导出${type}报表吗？`, '导出确认', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'info'
    })

    // 调用后端导出 API，返回 blob 流
    const res = await exportProjects({})

    // 创建下载链接
    const blob = new Blob([res], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `勘探项目${type}报表_${dayjs().format('YYYY-MM-DD')}.xlsx`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)

    ElMessage.success(`${type}报表导出成功`)
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('导出失败，请稍后重试')
    }
  }
}

onMounted(() => {
  fetchProjectList()
  fetchStatistics()
})
</script>

<template>
  <div class="statistics-page">
    <div class="page-header">
      <div class="page-title">统计分析</div>
      <div class="header-actions">
        <el-select v-model="filterParams.year" placeholder="选择年份" style="width: 120px" @change="fetchProjectList">
          <el-option v-for="year in yearOptions" :key="year" :label="`${year}年`" :value="year" />
        </el-select>
        <el-select v-model="filterParams.city" placeholder="选择城市" clearable style="width: 120px" @change="fetchProjectList">
          <el-option v-for="city in cityOptions" :key="city" :label="city" :value="city" />
        </el-select>
        <el-button @click="router.back()">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
      </div>
    </div>

    <el-tabs v-model="activeTab" class="statistics-tabs">
      <!-- 总览 -->
      <el-tab-pane label="总览" name="overview">
        <el-row :gutter="20" v-loading="loading">
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="stat-icon total"><el-icon><Folder /></el-icon></div>
              <div class="stat-content">
                <div class="stat-value">{{ projectStatusStats.total }}</div>
                <div class="stat-label">项目总数</div>
              </div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="stat-icon normal"><el-icon><CircleCheck /></el-icon></div>
              <div class="stat-content">
                <div class="stat-value">{{ projectStatusStats.normal }}</div>
                <div class="stat-label">正常项目</div>
              </div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="stat-icon abnormal"><el-icon><Warning /></el-icon></div>
              <div class="stat-content">
                <div class="stat-value">{{ projectStatusStats.abnormal }}</div>
                <div class="stat-label">异常项目</div>
              </div>
            </el-card>
          </el-col>
          <el-col :span="6">
            <el-card class="stat-card">
              <div class="stat-icon rate"><el-icon><Percentage /></el-icon></div>
              <div class="stat-content">
                <div class="stat-value">{{ projectStatusStats.normalRate }}%</div>
                <div class="stat-label">正常率</div>
              </div>
            </el-card>
          </el-col>
        </el-row>

        <!-- 勘探面积统计 -->
        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>勘探面积统计</span>
              <el-button type="primary" link @click="handleExportReport('勘探面积')">
                <el-icon><Download /></el-icon>导出
              </el-button>
            </div>
          </template>
          <el-row :gutter="20">
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value">{{ formatArea(areaStats.totalArea) }}</div>
                <div class="mini-stat-label">总勘探面积(m²)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value">{{ formatArea(areaStats.exploredArea) }}</div>
                <div class="mini-stat-label">已完成(m²)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value">{{ formatArea(areaStats.remainingArea) }}</div>
                <div class="mini-stat-label">剩余(m²)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value">{{ areaStats.explorationRate }}%</div>
                <div class="mini-stat-label">完成率</div>
              </div>
            </el-col>
          </el-row>
          <div class="progress-bar-container">
            <el-progress
              :percentage="Number(areaStats.explorationRate)"
              :stroke-width="20"
              :color="areaStats.explorationRate >= 100 ? '#52C41A' : '#165DFF'"
            />
          </div>
        </el-card>

        <!-- 商务收款统计 -->
        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>商务收款统计</span>
              <el-button type="primary" link @click="handleExportReport('商务收款')">
                <el-icon><Download /></el-icon>导出
              </el-button>
            </div>
          </template>
          <el-row :gutter="20">
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value money">{{ formatAmount(businessPaymentStats.totalAmount) }}</div>
                <div class="mini-stat-label">合同总金额(元)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value money success">{{ formatAmount(businessPaymentStats.receivedAmount) }}</div>
                <div class="mini-stat-label">已收款(元)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value money warning">{{ formatAmount(businessPaymentStats.pendingAmount) }}</div>
                <div class="mini-stat-label">待收款(元)</div>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="mini-stat">
                <div class="mini-stat-value">{{ businessPaymentStats.paymentRate }}%</div>
                <div class="mini-stat-label">收款率</div>
              </div>
            </el-col>
          </el-row>
          <div class="progress-bar-container">
            <el-progress
              :percentage="Number(businessPaymentStats.paymentRate)"
              :stroke-width="20"
              :color="businessPaymentStats.paymentRate >= 100 ? '#52C41A' : '#165DFF'"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <!-- 月度统计 -->
      <el-tab-pane label="月度统计" name="monthly">
        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>月度项目数量统计</span>
              <el-button type="primary" link @click="handleExportReport('月度统计')">
                <el-icon><Download /></el-icon>导出
              </el-button>
            </div>
          </template>
          <div class="monthly-chart">
            <div v-for="month in monthlyProjectStats" :key="month.month" class="month-item">
              <div class="month-bar">
                <div
                  class="month-bar-fill"
                  :style="{ height: `${month.count > 0 ? Math.min((month.count / Math.max(...monthlyProjectStats.map(m => m.count || 1))) * 100, 100) : 0}%` }"
                ></div>
              </div>
              <div class="month-count">{{ month.count }}</div>
              <div class="month-label">{{ month.name }}</div>
            </div>
          </div>
        </el-card>

        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>月度项目明细</span>
            </div>
          </template>
          <el-table :data="monthlyProjectStats" border stripe size="small">
            <el-table-column prop="name" label="月份" width="100" />
            <el-table-column prop="count" label="项目数量" width="120" align="center">
              <template #default="{ row }">
                <el-tag type="primary">{{ row.count }}个</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="amount" label="合同金额" align="right">
              <template #default="{ row }">
                <span class="money-text">{{ formatAmount(row.amount) }} 元</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" align="center">
              <template #default="{ row }">
                <el-button type="primary" link size="small" @click="() => { filterParams.month = row.month }">查看</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- 人员工作量 -->
      <el-tab-pane label="人员工作量" name="personnel">
        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>项目人员工作量统计</span>
              <el-button type="primary" link @click="handleExportReport('人员工作量')">
                <el-icon><Download /></el-icon>导出
              </el-button>
            </div>
          </template>
          <el-table :data="personnelWorkloadStats" border stripe>
            <el-table-column prop="name" label="负责人" width="120" />
            <el-table-column prop="projectCount" label="项目数量" width="120" align="center">
              <template #default="{ row }">
                <el-tag type="primary">{{ row.projectCount }}个</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="totalArea" label="负责总面积" align="right">
              <template #default="{ row }">
                <span class="money-text">{{ formatArea(row.totalArea) }} m²</span>
              </template>
            </el-table-column>
            <el-table-column label="工作量占比" min-width="200">
              <template #default="{ row }">
                <el-progress
                  :percentage="Number((row.totalArea / (areaStats.totalArea || 1) * 100).toFixed(2))"
                  :stroke-width="10"
                />
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <!-- 台账报表 -->
      <el-tab-pane label="台账报表" name="ledger">
        <el-card class="stat-section" v-loading="loading">
          <template #header>
            <div class="card-header">
              <span>项目台账报表</span>
              <div class="header-actions">
                <el-button type="primary" @click="handleExportReport('台账报表')">
                  <el-icon><Download /></el-icon>
                  导出Excel
                </el-button>
              </div>
            </div>
          </template>
          <el-table :data="filteredProjects" border stripe>
            <el-table-column prop="name" label="项目名称" min-width="280" show-overflow-tooltip />
            <el-table-column prop="city" label="所在地市" width="100" align="center" />
            <el-table-column prop="district" label="所在区县" width="100" align="center" />
            <el-table-column label="面积(m²)" width="120" align="right">
              <template #default="{ row }">
                {{ formatArea(row.area) }}
              </template>
            </el-table-column>
            <el-table-column label="合同金额" width="140" align="right">
              <template #default="{ row }">
                {{ formatAmount(row.businessProgress?.totalAmount) }} 元
              </template>
            </el-table-column>
            <el-table-column label="已收款" width="140" align="right">
              <template #default="{ row }">
                <span class="money-text success">{{ formatAmount(row.businessProgress?.receivedAmount) }} 元</span>
              </template>
            </el-table-column>
            <el-table-column label="勘探进度" width="140">
              <template #default="{ row }">
                <el-progress
                  :percentage="Number((row.constructionProgress?.surveyProgress || 0).toFixed(2))"
                  :stroke-width="8"
                  :color="(row.constructionProgress?.surveyProgress || 0) >= 100 ? '#52C41A' : '#165DFF'"
                />
              </template>
            </el-table-column>
            <el-table-column label="当前阶段" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.processPhase === 5 ? 'success' : 'primary'" size="small">
                  {{ getPhaseName(row.processPhase) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="合同签订日期" width="120" align="center">
              <template #default="{ row }">
                {{ row.contractSignTime || '-' }}
              </template>
            </el-table-column>
            <el-table-column label="勘探进场日期" width="120" align="center">
              <template #default="{ row }">
                {{ row.surveyInfo?.entryTime || '-' }}
              </template>
            </el-table-column>
            <el-table-column label="报告提交日期" width="120" align="center">
              <template #default="{ row }">
                {{ row.reportInfo?.submitDate || '-' }}
              </template>
            </el-table-column>
            <el-table-column label="领队" width="100" align="center">
              <template #default="{ row }">
                {{ row.teamLeader || '-' }}
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped lang="scss">
.statistics-page {
  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;

    .page-title {
      font-size: 20px;
      font-weight: 700;
      color: #303133;
      position: relative;
      padding-left: 14px;

      &::before {
        content: '';
        position: absolute;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 22px;
        background: linear-gradient(180deg, #2D5B99, #3d7EFF);
        border-radius: 2px;
      }
    }

    .header-actions {
      display: flex;
      gap: 10px;
      align-items: center;
    }
  }
}

.stat-card {
  .stat-icon {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 26px;
    margin-bottom: 14px;

    &.total { background: linear-gradient(135deg, #E8F3FF, #D4E8FF); color: #2D5B99; }
    &.normal { background: linear-gradient(135deg, #F0F9EB, #E0F5D6); color: #3A7D44; }
    &.abnormal { background: linear-gradient(135deg, #FFF2F0, #FFE4E0); color: #DC2626; }
    &.rate { background: linear-gradient(135deg, #F3F0FF, #E8E0FF); color: #7C3AED; }
  }

  .stat-content {
    .stat-value {
      font-size: 28px;
      font-weight: 700;
      color: #303133;
      line-height: 1.2;
    }
    .stat-label {
      font-size: 14px;
      color: #909399;
      margin-top: 4px;
    }
  }
}

.stat-section {
  margin-top: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.mini-stat {
  text-align: center;
  padding: 16px;

  .mini-stat-value {
    font-size: 24px;
    font-weight: 600;
    color: #303133;

    &.money { color: #165DFF; }
    &.success { color: #52C41A; }
    &.warning { color: #FA8C16; }
  }

  .mini-stat-label {
    font-size: 12px;
    color: #909399;
    margin-top: 4px;
  }
}

.progress-bar-container {
  margin-top: 16px;
  padding: 0 16px;
}

// 流程阶段分布
.phase-distribution {
  display: flex;
  flex-direction: column;
  gap: 16px;

  .phase-item {
    display: flex;
    align-items: center;
    gap: 12px;

    .phase-info {
      width: 120px;
      display: flex;
      flex-direction: column;

      .phase-name {
        font-size: 14px;
        font-weight: 600;
        color: #303133;
      }

      .phase-count {
        font-size: 12px;
        color: #909399;
      }
    }

    .phase-bar {
      flex: 1;
      height: 24px;
      background: #F5F7FA;
      border-radius: 4px;
      overflow: hidden;

      .phase-bar-fill {
        height: 100%;
        border-radius: 4px;
        transition: width 0.3s ease;
      }
    }

    .phase-percent {
      width: 60px;
      text-align: right;
      font-size: 14px;
      font-weight: 600;
      color: #606266;
    }
  }
}

// 勘探进度分布
.progress-stat {
  text-align: center;
  padding: 20px;
  border-radius: 8px;
  background: #F5F7FA;

  .progress-stat-value {
    font-size: 36px;
    font-weight: 600;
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

  &.not-started { background: #FFF2F0; .progress-stat-value { color: #FF4D4F; } }
  &.in-progress { background: #E8F3FF; .progress-stat-value { color: #165DFF; } }
  &.completed { background: #F0F9EB; .progress-stat-value { color: #52C41A; } }
}

// 月度统计
.monthly-chart {
  display: flex;
  justify-content: space-around;
  align-items: flex-end;
  height: 200px;
  padding: 20px 0;

  .month-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;

    .month-bar {
      width: 40px;
      height: 150px;
      background: #F5F7FA;
      border-radius: 4px;
      display: flex;
      align-items: flex-end;

      .month-bar-fill {
        width: 100%;
        background: linear-gradient(180deg, #165DFF, #4080FF);
        border-radius: 4px;
        transition: height 0.3s ease;
        min-height: 4px;
      }
    }

    .month-count {
      font-size: 14px;
      font-weight: 600;
      color: #303133;
    }

    .month-label {
      font-size: 12px;
      color: #909399;
    }
  }
}

.money-text {
  font-weight: 600;
  &.success { color: #52C41A; }
}

.statistics-tabs {
  :deep(.el-tabs__header) {
    margin-bottom: 20px;
  }
}
</style>