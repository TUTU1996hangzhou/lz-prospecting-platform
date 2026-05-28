<script setup>
import { ref, computed, onMounted, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getProjectList, getProjectStatistics } from '../api/project'
import dayjs from 'dayjs'

const router = useRouter()
const loading = ref(false)
const activeTab = ref('overview')
const ganttViewMode = ref('month') // 'month' or 'day'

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

// 流程阶段分布
const phaseDistribution = computed(() => {
  const phases = {
    1: { name: '合同签订', count: 0, projects: [] },
    2: { name: '现场踏勘', count: 0, projects: [] },
    3: { name: '进场勘探', count: 0, projects: [] },
    4: { name: '报告审核', count: 0, projects: [] },
    5: { name: '结款归档', count: 0, projects: [] }
  }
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

// ============ 甘特图数据 ============

// 阶段配色常量
const PHASE_COLORS = {
  1: { bg: '#2D5B99', border: '#1a3d66', label: '合同签订' },
  2: { bg: '#3A7D44', border: '#2a5930', label: '现场踏勘' },
  3: { bg: '#D97706', border: '#a85c04', label: '进场勘探' },
  4: { bg: '#7C3AED', border: '#5b2db3', label: '报告审核' },
  5: { bg: '#10B981', border: '#0d7a57', label: '结款归档' }
}

// 生成甘特图数据 — 每个项目包含多个阶段段
const ganttData = computed(() => {
  return filteredProjects.value
    .filter(p => p.processPhase >= 1)
    .map(p => {
      // 构建5个阶段的时段
      const segments = []
      const phaseTimes = [
        { phase: 1, time: p.contractSignTime, label: '合同签订' },
        { phase: 2, time: p.surveyStartTime, label: '现场踏勘' },
        { phase: 3, time: p.constructionStartTime, label: '进场勘探' },
        { phase: 4, time: p.reportSubmitTime, label: '报告审核' },
        { phase: 5, time: p.archiveTime, label: '结款归档' }
      ]

      // 过滤有时间的阶段，按时间排序
      const validPhases = phaseTimes.filter(pt => pt.time)
      validPhases.sort((a, b) => dayjs(a.time).valueOf() - dayjs(b.time).valueOf())

      // 构建连续时间段：每个阶段的起止为当前阶段时间到下一阶段时间
      for (let i = 0; i < validPhases.length; i++) {
        const start = dayjs(validPhases[i].time)
        const end = i < validPhases.length - 1 ? dayjs(validPhases[i + 1].time) : dayjs(p.endTime || dayjs().add(30, 'day').toISOString())
        if (end.isAfter(start)) {
          segments.push({
            phase: validPhases[i].phase,
            label: validPhases[i].label,
            startDate: start,
            endDate: end,
            color: PHASE_COLORS[validPhases[i].phase] || PHASE_COLORS[1]
          })
        }
      }

      // 如果没有任何阶段时间，回退到旧逻辑 — 单色条
      if (segments.length === 0) {
        const startDate = p.commissionTime ? dayjs(p.commissionTime) : null
        const endDate = p.endTime ? dayjs(p.endTime) : dayjs().add(30, 'day')
        if (startDate) {
          segments.push({
            phase: p.processPhase,
            label: getPhaseName(p.processPhase),
            startDate,
            endDate,
            color: PHASE_COLORS[p.processPhase] || PHASE_COLORS[1]
          })
        }
      }

      // 整体起止时间
      const allStarts = segments.map(s => s.startDate)
      const allEnds = segments.map(s => s.endDate)
      const overallStart = allStarts.length > 0 ? dayjs(Math.min(...allStarts.map(d => d.valueOf()))) : null
      const overallEnd = allEnds.length > 0 ? dayjs(Math.max(...allEnds.map(d => d.valueOf()))) : null

      return {
        projectId: p.projectId,
        projectName: p.name,
        startDate: overallStart,
        endDate: overallEnd,
        phase: p.processPhase,
        phaseName: getPhaseName(p.processPhase),
        progress: p.constructionProgress?.surveyProgress || 0,
        status: p.status ? 'normal' : 'abnormal',
        area: p.area,
        segments
      }
    })
    .filter(p => p.startDate && p.endDate)
    .sort((a, b) => {
      if (a.startDate && b.startDate) {
        return a.startDate.valueOf() - b.startDate.valueOf()
      }
      return 0
    })
})

// 甘特图时间范围
const ganttDateRange = computed(() => {
  const dates = ganttData.value
    .filter(d => d.startDate || d.endDate)
    .flatMap(d => [d.startDate, d.endDate])
    .filter(d => d)

  if (dates.length === 0) {
    return {
      start: dayjs().startOf('month'),
      end: dayjs().endOf('month').add(1, 'month')
    }
  }

  const minDate = dayjs(Math.min(...dates.map(d => d.valueOf())))
  const maxDate = dayjs(Math.max(...dates.map(d => d.valueOf())))

  let start = minDate.startOf('month').subtract(1, 'week')
  let end = maxDate.endOf('month').add(1, 'month')

  // 日视图时限制范围不超过62天
  if (ganttViewMode.value === 'day') {
    const totalDays = end.diff(start, 'day')
    if (totalDays > 62) {
      end = start.add(62, 'day')
    }
  }

  return { start, end }
})

// 生成月份刻度
const ganttMonths = computed(() => {
  const months = []
  let current = ganttDateRange.value.start.startOf('month')
  const end = ganttDateRange.value.end

  if (ganttViewMode.value === 'day') {
    // 日视图：显示每一天
    let currentDay = ganttDateRange.value.start.startOf('day')
    const endDay = ganttDateRange.value.end.endOf('day')
    while (currentDay.isBefore(endDay)) {
      months.push({
        date: currentDay.format('YYYY-MM-DD'),
        label: currentDay.format('MM/DD'),
        width: 40,
        isToday: currentDay.isSame(dayjs(), 'day')
      })
      currentDay = currentDay.add(1, 'day')
    }
  } else {
    // 月视图：显示每一月
    while (current.isBefore(end)) {
      months.push({
        date: current.format('YYYY-MM'),
        label: current.format('YYYY年MM月'),
        width: 120,
        isToday: false
      })
      current = current.add(1, 'month')
    }
  }
  return months
})

// 获取甘特图行的宽度
const getGanttRowWidth = (project) => {
  if (!project.startDate || !project.endDate) return 0
  const totalDays = ganttDateRange.value.end.diff(ganttDateRange.value.start, 'day')
  const projectDays = project.endDate.diff(project.startDate, 'day')
  return (projectDays / totalDays) * 100
}

// 获取甘特图行的左边偏移
const getGanttRowLeft = (project) => {
  if (!project.startDate) return 0
  const totalDays = ganttDateRange.value.end.diff(ganttDateRange.value.start, 'day')
  const offsetDays = project.startDate.diff(ganttDateRange.value.start, 'day')
  return (offsetDays / totalDays) * 100
}

// 计算分段甘特条的位置和宽度
const getSegmentLeft = (project, segment) => {
  if (!segment.startDate) return 0
  const totalDays = ganttDateRange.value.end.diff(ganttDateRange.value.start, 'day')
  const offsetDays = segment.startDate.diff(ganttDateRange.value.start, 'day')
  return (offsetDays / totalDays) * 100
}

const getSegmentWidth = (project, segment) => {
  if (!segment.startDate || !segment.endDate) return 0
  const totalDays = ganttDateRange.value.end.diff(ganttDateRange.value.start, 'day')
  const segDays = segment.endDate.diff(segment.startDate, 'day')
  return Math.max((segDays / totalDays) * 100, 0.5) // 最小0.5%确保可见
}

// 获取今日在甘特图中的位置百分比
const getTodayPosition = () => {
  const today = dayjs()
  const range = ganttDateRange.value
  if (today.isBefore(range.start) || today.isAfter(range.end)) return -1
  const totalDays = range.end.diff(range.start, 'day')
  const daysFromStart = today.diff(range.start, 'day')
  return (daysFromStart / totalDays) * 100
}

// 获取阶段名称
const getPhaseName = (phase) => {
  const names = { 1: '合同签订', 2: '现场踏勘', 3: '进场勘探', 4: '报告审核', 5: '结款归档' }
  return names[phase] || '未知'
}

// 甘特图颜色 - 匹配浙江省考古勘探项目配色
const getGanttColor = (phase, status) => {
  // 核心阶段配色
  const phaseColors = {
    1: { bg: '#2D5B99', border: '#1a3d66', sub: '#6B9BD3' },  // 项目启动与合同签订
    2: { bg: '#3A7D44', border: '#2a5930', sub: '#7CBF86' },  // 现场踏勘
    3: { bg: '#D97706', border: '#a85c04', sub: '#F5A623' },  // 进场勘探(核心)
    4: { bg: '#7C3AED', border: '#5b2db3', sub: '#A78BFA' },  // 报告审核及项目回款
    5: { bg: '#10B981', border: '#0d7a57', sub: '#6EE7B7' }   // 结款归档
  }

  if (status === 'abnormal') {
    return { bg: '#DC2626', border: '#b91c1c' } // 异常/整改
  }

  return phaseColors[phase] || phaseColors[1]
}

// 获取阶段主色
const getPhaseMainColor = (phase) => {
  const colors = {
    1: '#2D5B99',
    2: '#3A7D44',
    3: '#D97706',
    4: '#7C3AED',
    5: '#10B981'
  }
  return colors[phase] || colors[1]
}

// 获取阶段副色
const getPhaseSubColor = (phase) => {
  const colors = {
    1: '#6B9BD3',
    2: '#7CBF86',
    3: '#F5A623',
    4: '#A78BFA',
    5: '#6EE7B7'
  }
  return colors[phase] || colors[1]
}

// 点击甘特图项目跳转到详情
const handleGanttClick = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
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
    ElMessage.success(`${type}报表导出成功（模拟）`)
  } catch {
    // 取消导出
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

      <!-- 流程阶段分析 -->
      <el-tab-pane label="流程阶段分析" name="phase">
        <el-card class="stat-section">
          <template #header>
            <div class="card-header">
              <span>各阶段项目分布</span>
            </div>
          </template>
          <div class="phase-distribution">
            <div v-for="phase in phaseDistribution" :key="phase.name" class="phase-item">
              <div class="phase-info">
                <span class="phase-name">{{ phase.name }}</span>
                <span class="phase-count">{{ phase.count }}个项目</span>
              </div>
              <div class="phase-bar">
                <div
                  class="phase-bar-fill"
                  :style="{
                    width: `${projectStatusStats.total > 0 ? (phase.count / projectStatusStats.total) * 100 : 0}%`,
                    backgroundColor: phase.name === '合同签订' ? '#2D5B99' :
                                    phase.name === '现场踏勘' ? '#3A7D44' :
                                    phase.name === '进场勘探' ? '#D97706' :
                                    phase.name === '报告审核' ? '#7C3AED' : '#10B981'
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

      <!-- 项目甘特图 -->
      <el-tab-pane label="项目甘特图" name="gantt">
        <el-card class="stat-section gantt-card">
          <template #header>
            <div class="card-header">
              <span>项目进度甘特图</span>
              <div class="gantt-header-right">
                <el-radio-group v-model="ganttViewMode" size="small">
                  <el-radio-button value="month">月视图</el-radio-button>
                  <el-radio-button value="day">日视图</el-radio-button>
                </el-radio-group>
                <div class="gantt-legend">
                  <span class="legend-item"><span class="legend-dot" style="background:#2D5B99"></span>合同签订</span>
                  <span class="legend-item"><span class="legend-dot" style="background:#3A7D44"></span>现场踏勘</span>
                  <span class="legend-item"><span class="legend-dot" style="background:#D97706"></span>进场勘探</span>
                  <span class="legend-item"><span class="legend-dot" style="background:#7C3AED"></span>报告审核</span>
                  <span class="legend-item"><span class="legend-dot" style="background:#10B981"></span>结款归档</span>
                </div>
              </div>
            </div>
          </template>
          <div class="gantt-container" v-loading="loading">
            <!-- 时间刻度 -->
            <div class="gantt-timeline">
              <div class="gantt-project-name-header">项目名称</div>
              <div class="gantt-timeline-header">
                <div
                  v-for="month in ganttMonths"
                  :key="month.date"
                  class="gantt-month"
                  :class="{ 'is-today': month.isToday }"
                  :style="{ width: `${month.width}px` }"
                >
                  {{ month.label }}
                </div>
              </div>
            </div>

            <!-- 甘特图主体 -->
            <div class="gantt-body">
              <div
                v-for="project in ganttData"
                :key="project.projectId"
                class="gantt-row"
                @click="handleGanttClick(project)"
              >
                <div class="gantt-project-name">
                  <el-tooltip :content="project.projectName" placement="top" :show-after="300">
                    <span class="project-name-text">{{ project.projectName }}</span>
                  </el-tooltip>
                  <span class="project-area">{{ formatArea(project.area) }}m²</span>
                </div>
                <div class="gantt-bars">
                  <!-- 今日线 -->
                  <div
                    v-if="getTodayPosition() >= 0"
                    class="gantt-today-line"
                    :style="{ left: `${getTodayPosition()}%` }"
                  ></div>
                  <!-- 分段彩色条 -->
                  <template v-if="project.segments && project.segments.length > 0">
                    <el-tooltip
                      v-for="(seg, idx) in project.segments"
                      :key="idx"
                      :content="`${seg.label}: ${seg.startDate.format('YYYY/MM/DD')} - ${seg.endDate.format('YYYY/MM/DD')}`"
                      placement="top"
                      :show-after="300"
                    >
                      <div
                        class="gantt-bar gantt-bar-segment"
                        :style="{
                          left: `${getSegmentLeft(project, seg)}%`,
                          width: `${getSegmentWidth(project, seg)}%`,
                          backgroundColor: seg.color.bg,
                          borderColor: seg.color.border
                        }"
                      >
                        <span class="gantt-bar-text">{{ seg.label }}</span>
                      </div>
                    </el-tooltip>
                  </template>
                  <!-- 回退：无分段数据时显示单色条 -->
                  <div
                    v-else-if="project.startDate && project.endDate"
                    class="gantt-bar"
                    :style="{
                      left: `${getGanttRowLeft(project)}%`,
                      width: `${getGanttRowWidth(project)}%`,
                      backgroundColor: getGanttColor(project.phase, project.status).bg,
                      borderColor: getGanttColor(project.phase, project.status).border
                    }"
                  >
                    <div class="gantt-bar-progress" :style="{ width: `${project.progress}%` }"></div>
                    <span class="gantt-bar-text">{{ project.progress }}%</span>
                  </div>
                </div>
              </div>

              <el-empty v-if="ganttData.length === 0" description="暂无项目数据" />
            </div>
          </div>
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

// 甘特图
.gantt-card {
  .gantt-legend {
    display: flex;
    gap: 16px;
    font-size: 12px;
    color: #606266;

    .legend-item {
      display: flex;
      align-items: center;
      gap: 4px;

      .legend-dot {
        width: 12px;
        height: 12px;
        border-radius: 2px;
      }
    }
  }

  .gantt-header-right {
    display: flex;
    align-items: center;
    gap: 20px;
  }
}

.gantt-container {
  overflow-x: auto;
}

.gantt-timeline {
  display: flex;
  border-bottom: 1px solid #E4E7ED;
  background: #FAFAFA;
  position: sticky;
  top: 0;
  z-index: 10;

  .gantt-project-name-header {
    width: 280px;
    min-width: 280px;
    padding: 12px 16px;
    font-weight: 600;
    color: #303133;
    border-right: 1px solid #E4E7ED;
  }

  .gantt-timeline-header {
    display: flex;
    flex: 1;
    overflow-x: auto;

    .gantt-month {
      flex-shrink: 0;
      padding: 12px 8px;
      text-align: center;
      font-size: 12px;
      color: #606266;
      border-right: 1px solid #E4E7ED;

      &.is-today {
        background: #FFF2F0;
        color: #FF4D4F;
        font-weight: 600;
      }
    }
  }
}

.gantt-body {
  max-height: 500px;
  overflow-y: auto;
}

.gantt-row {
  display: flex;
  border-bottom: 1px solid #F5F7FA;
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: #F5F7FA;
  }

  .gantt-project-name {
    width: 280px;
    min-width: 280px;
    padding: 8px 16px;
    border-right: 1px solid #E4E7ED;
    display: flex;
    flex-direction: column;
    gap: 2px;

    .project-name-text {
      font-size: 13px;
      color: #303133;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .project-area {
      font-size: 11px;
      color: #909399;
    }
  }

  .gantt-bars {
    flex: 1;
    position: relative;
    min-height: 40px;
    padding: 8px 0;
    display: flex;
    align-items: center;
  }
}

.gantt-today-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #FF4D4F;
  z-index: 5;

  &::before {
    content: '今日';
    position: absolute;
    top: -20px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 10px;
    color: #FF4D4F;
    white-space: nowrap;
  }
}

.gantt-bar {
  position: absolute;
  height: 28px;
  border-radius: 4px;
  border: 1px solid;
  display: flex;
  align-items: center;
  overflow: hidden;
  cursor: pointer;
  transition: opacity 0.2s;

  &:hover {
    opacity: 0.8;
  }

  &.gantt-bar-segment {
    border-radius: 3px;
  }

  .gantt-bar-progress {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: rgba(255, 255, 255, 0.3);
    transition: width 0.3s ease;
  }

  .gantt-bar-text {
    position: relative;
    z-index: 1;
    padding: 0 6px;
    font-size: 11px;
    font-weight: 600;
    color: #fff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.statistics-tabs {
  :deep(.el-tabs__header) {
    margin-bottom: 20px;
  }
}
</style>