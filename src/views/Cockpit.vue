<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { getProjectList } from '../api/project'
import dayjs from 'dayjs'

const router = useRouter()
const loading = ref(false)
const projectList = ref([])
const currentTime = ref(dayjs().format('HH:mm:ss'))
let timeTimer = null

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

// 更新时钟
const updateTime = () => {
  currentTime.value = dayjs().format('HH:mm:ss')
}

// ============ 核心数据统计 ============

const totalProjects = computed(() => projectList.value.length)

const totalArea = computed(() => {
  return projectList.value.reduce((sum, p) => sum + (p.area || 0), 0)
})

const exploredArea = computed(() => {
  return projectList.value.reduce((sum, p) => {
    return sum + (p.constructionProgress?.exploredArea || 0)
  }, 0)
})

const totalAmount = computed(() => {
  return projectList.value.reduce((sum, p) => {
    return sum + (p.businessProgress?.totalAmount || 0)
  }, 0)
})

const receivedAmount = computed(() => {
  return projectList.value.reduce((sum, p) => {
    return sum + (p.businessProgress?.receivedAmount || 0)
  }, 0)
})

const normalCount = computed(() => projectList.value.filter(p => p.status).length)
const abnormalCount = computed(() => totalProjects.value - normalCount.value)

const phaseStats = computed(() => {
  const phases = [
    { name: '合同签订', count: 0, color: '#2D5B99' },
    { name: '现场踏勘', count: 0, color: '#3A7D44' },
    { name: '进场勘探', count: 0, color: '#D97706' },
    { name: '报告审核', count: 0, color: '#7C3AED' },
    { name: '结款归档', count: 0, color: '#10B981' }
  ]
  projectList.value.forEach(p => {
    const phase = (p.processPhase || 1) - 1
    if (phase >= 0 && phase < phases.length) {
      phases[phase].count++
    }
  })
  return phases
})

const progressStats = computed(() => {
  let notStarted = 0
  let inProgress = 0
  let completed = 0
  projectList.value.forEach(p => {
    const progress = p.constructionProgress?.surveyProgress || 0
    if (progress === 0) notStarted++
    else if (progress < 100) inProgress++
    else completed++
  })
  return { notStarted, inProgress, completed }
})

const todayNewProjects = computed(() => {
  const today = dayjs().format('YYYY-MM-DD')
  return projectList.value.filter(p => {
    const commissionDate = dayjs(p.commissionTime).format('YYYY-MM-DD')
    return commissionDate === today
  }).length
})

const todayProgress = computed(() => {
  const today = dayjs().format('YYYY-MM-DD')
  let totalTodayArea = 0
  projectList.value.forEach(p => {
    const logs = p.constructionProgress?.dailyLogs || []
    logs.forEach(log => {
      if (dayjs(log.date).format('YYYY-MM-DD') === today) {
        totalTodayArea += log.area || 0
      }
    })
  })
  return totalTodayArea
})

const expiringProjects = computed(() => {
  const sevenDaysLater = dayjs().add(7, 'day')
  return projectList.value.filter(p => {
    const endDate = p.constructionProgress?.estimatedCompletion
    if (!endDate) return false
    return dayjs(endDate).isBefore(sevenDaysLater) && dayjs(endDate).isAfter(dayjs())
  }).length
})

const projectsByPhase = computed(() => {
  const phases = {
    1: { name: '合同签订', color: '#2D5B99', projects: [] },
    2: { name: '现场踏勘', color: '#3A7D44', projects: [] },
    3: { name: '进场勘探', color: '#D97706', projects: [] },
    4: { name: '报告审核', color: '#7C3AED', projects: [] },
    5: { name: '结款归档', color: '#10B981', projects: [] }
  }
  projectList.value.forEach(p => {
    const phase = p.processPhase || 1
    if (phases[phase]) {
      phases[phase].projects.push(p)
    }
  })
  return Object.values(phases).filter(phase => phase.projects.length > 0)
})

const formatAmount = (amount) => {
  if (!amount) return '0'
  return Number(amount).toLocaleString()
}

const formatArea = (area) => {
  if (!area) return '0'
  return Number(area).toLocaleString()
}

const handleProjectClick = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
}

// 返回
const handleBack = () => {
  router.push({ name: 'ProjectList' })
}

onMounted(() => {
  fetchProjectList()
  timeTimer = setInterval(updateTime, 1000)
})

onUnmounted(() => {
  if (timeTimer) clearInterval(timeTimer)
})
</script>

<template>
  <div class="cockpit-page" v-loading="loading">
    <!-- 顶部标题栏 -->
    <div class="cockpit-header">
      <div class="header-left">
        <h1 class="main-title">考古勘探项目管理驾驶舱</h1>
      </div>
      <div class="header-center">
        <span class="date">{{ dayjs().format('YYYY年MM月DD日 dddd') }}</span>
        <span class="time">{{ currentTime }}</span>
      </div>
      <div class="header-right">
        <el-button type="danger" @click="handleBack">返回</el-button>
      </div>
    </div>

    <!-- 核心指标区域 -->
    <div class="core-section">
      <div class="core-bg"></div>
      <div class="core-content">
        <div class="core-item">
          <div class="core-value">{{ totalProjects }}</div>
          <div class="core-label">项目总数</div>
        </div>
        <div class="core-item">
          <div class="core-value">{{ formatArea(totalArea) }}</div>
          <div class="core-label">勘探总面积(m²)</div>
        </div>
        <div class="core-item">
          <div class="core-value">{{ formatAmount(totalAmount) }}</div>
          <div class="core-label">合同总金额(元)</div>
        </div>
        <div class="core-item highlight">
          <div class="core-value">{{ totalArea > 0 ? ((exploredArea / totalArea) * 100).toFixed(1) : 0 }}%</div>
          <div class="core-label">整体完成率</div>
        </div>
        <div class="core-item">
          <div class="core-value success">{{ formatAmount(receivedAmount) }}</div>
          <div class="core-label">已收款(元)</div>
        </div>
      </div>
    </div>

    <!-- 中间区域 -->
    <div class="middle-section">
      <!-- 左侧 - 今日动态 + 阶段分布 -->
      <div class="left-panel">
        <div class="panel-card">
          <div class="panel-header">
            <span class="panel-title">今日动态</span>
          </div>
          <div class="panel-body">
            <div class="dynamic-item">
              <div class="dynamic-icon blue">
                <el-icon><Plus /></el-icon>
              </div>
              <div class="dynamic-info">
                <div class="dynamic-value">{{ todayNewProjects }}</div>
                <div class="dynamic-label">今日新增</div>
              </div>
            </div>
            <div class="dynamic-item">
              <div class="dynamic-icon green">
                <el-icon><TrendCharts /></el-icon>
              </div>
              <div class="dynamic-info">
                <div class="dynamic-value">{{ formatArea(todayProgress) }}</div>
                <div class="dynamic-label">今日勘探(m²)</div>
              </div>
            </div>
            <div class="dynamic-item">
              <div class="dynamic-icon orange">
                <el-icon><Clock /></el-icon>
              </div>
              <div class="dynamic-info">
                <div class="dynamic-value">{{ expiringProjects }}</div>
                <div class="dynamic-label">即将到期</div>
              </div>
            </div>
            <div class="dynamic-item">
              <div class="dynamic-icon red">
                <el-icon><Warning /></el-icon>
              </div>
              <div class="dynamic-info">
                <div class="dynamic-value">{{ abnormalCount }}</div>
                <div class="dynamic-label">异常项目</div>
              </div>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <span class="panel-title">项目状态</span>
          </div>
          <div class="panel-body">
            <div class="status-overview">
              <div class="status-ring">
                <el-progress
                  type="circle"
                  :percentage="totalProjects > 0 ? Math.round((progressStats.completed / totalProjects) * 100) : 0"
                  :stroke-width="10"
                  :color="'#10B981'"
                  :width="140"
                >
                  <template #default>
                    <div class="ring-text">
                      <div class="ring-value">{{ progressStats.completed }}</div>
                      <div class="ring-label">已完成</div>
                    </div>
                  </template>
                </el-progress>
              </div>
              <div class="status-legend">
                <div class="legend-row">
                  <span class="legend-dot" style="background:#606266"></span>
                  <span class="legend-name">未开始</span>
                  <span class="legend-value">{{ progressStats.notStarted }}</span>
                </div>
                <div class="legend-row">
                  <span class="legend-dot" style="background:#D97706"></span>
                  <span class="legend-name">进行中</span>
                  <span class="legend-value">{{ progressStats.inProgress }}</span>
                </div>
                <div class="legend-row">
                  <span class="legend-dot" style="background:#10B981"></span>
                  <span class="legend-name">已完成</span>
                  <span class="legend-value">{{ progressStats.completed }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 中间 - 流程阶段分布 -->
      <div class="center-panel">
        <div class="panel-card full-height">
          <div class="panel-header">
            <span class="panel-title">流程阶段分布</span>
            <span class="panel-sub">{{ totalProjects }} 个项目</span>
          </div>
          <div class="panel-body phase-body">
            <div v-for="phase in phaseStats" :key="phase.name" class="phase-row">
              <div class="phase-info">
                <span class="phase-dot" :style="{ background: phase.color }"></span>
                <span class="phase-name">{{ phase.name }}</span>
                <span class="phase-count">{{ phase.count }} 个</span>
              </div>
              <div class="phase-bar-container">
                <div class="phase-bar" :style="{ width: `${totalProjects > 0 ? (phase.count / totalProjects) * 100 : 0}%`, background: phase.color }"></div>
              </div>
              <span class="phase-percent">{{ totalProjects > 0 ? ((phase.count / totalProjects) * 100).toFixed(1) : 0 }}%</span>
            </div>

            <div class="area-summary">
              <div class="area-item">
                <span class="area-label">已勘探面积</span>
                <span class="area-value success">{{ formatArea(exploredArea) }} m²</span>
              </div>
              <div class="area-item">
                <span class="area-label">剩余面积</span>
                <span class="area-value warning">{{ formatArea(totalArea - exploredArea) }} m²</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧 - 项目列表 -->
      <div class="right-panel">
        <div class="panel-card full-height">
          <div class="panel-header">
            <span class="panel-title">项目总览</span>
          </div>
          <div class="panel-body project-list-body">
            <div
              v-for="project in projectList.slice(0, 12)"
              :key="project.projectId"
              class="project-row"
              @click="handleProjectClick(project)"
            >
              <div class="project-info">
                <div class="project-name">{{ project.name }}</div>
                <div class="project-meta">
                  <span class="project-area">{{ formatArea(project.area) }}m²</span>
                  <span class="project-phase" :style="{ color: phaseStats[project.processPhase - 1]?.color || '#fff' }">
                    {{ ['合同签订', '现场踏勘', '进场勘探', '报告审核', '结款归档'][project.processPhase - 1] || '未知' }}
                  </span>
                </div>
              </div>
              <div class="project-progress">
                <el-progress
                  :percentage="Number((project.constructionProgress?.surveyProgress || 0).toFixed(1))"
                  :stroke-width="6"
                  :color="(project.constructionProgress?.surveyProgress || 0) >= 100 ? '#10B981' : '#D97706'"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 底部阶段项目列表 -->
    <div class="bottom-section">
      <div v-for="phase in projectsByPhase" :key="phase.name" class="phase-section">
        <div class="phase-header" :style="{ borderColor: phase.color }">
          <span class="phase-title">{{ phase.name }}</span>
          <span class="phase-count-badge">{{ phase.projects.length }} 个</span>
        </div>
        <div class="phase-projects">
          <div
            v-for="project in phase.projects"
            :key="project.projectId"
            class="mini-project-card"
            @click="handleProjectClick(project)"
          >
            <div class="mini-project-name">{{ project.name }}</div>
            <div class="mini-project-progress">
              <el-progress
                :percentage="Number((project.constructionProgress?.surveyProgress || 0).toFixed(1))"
                :stroke-width="4"
                :color="(project.constructionProgress?.surveyProgress || 0) >= 100 ? '#52C41A' : phase.color"
              />
            </div>
            <div class="mini-project-info">
              <span>{{ formatArea(project.area) }}m²</span>
              <span>{{ formatAmount(project.businessProgress?.totalAmount) }}元</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  height: 100%;
  overflow: hidden;
}
</style>

<style scoped lang="scss">
.cockpit-page {
  width: 100%;
  height: 100vh;
  background: linear-gradient(135deg, #0A1628 0%, #1A2A44 50%, #0A1628 100%);
  color: #fff;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

// 顶部标题栏
.cockpit-header {
  height: 80px;
  background: linear-gradient(90deg, rgba(22, 93, 255, 0.3) 0%, rgba(114, 46, 209, 0.3) 100%);
  border-bottom: 2px solid rgba(22, 93, 255, 0.5);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 40px;
  flex-shrink: 0;

  .header-left {
    .main-title {
      font-size: 28px;
      font-weight: 700;
      background: linear-gradient(90deg, #409EFF, #B37FED);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
  }

  .header-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;

    .date {
      font-size: 16px;
      color: #8B9BB4;
    }

    .time {
      font-size: 32px;
      font-weight: 700;
      font-family: 'Arial', sans-serif;
      color: #fff;
      letter-spacing: 4px;
    }
  }

  .header-right {
    :deep(.el-button) {
      padding: 12px 24px;
      font-size: 14px;
    }
  }
}

// 核心指标区域
.core-section {
  height: 140px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  .core-bg {
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, rgba(22, 93, 255, 0.1) 0%, rgba(114, 46, 209, 0.1) 100%);
    border-bottom: 1px solid rgba(22, 93, 255, 0.3);
  }

  .core-content {
    display: flex;
    gap: 60px;
    position: relative;
    z-index: 1;
  }

  .core-item {
    text-align: center;
    padding: 16px 32px;
    background: rgba(22, 58, 102, 0.5);
    border-radius: 12px;
    border: 1px solid rgba(64, 128, 255, 0.3);

    &.highlight {
      background: rgba(22, 93, 255, 0.3);
      border-color: rgba(22, 93, 255, 0.6);
      transform: scale(1.1);
    }

    .core-value {
      font-size: 36px;
      font-weight: 700;
      color: #fff;
      line-height: 1.2;

      &.success {
        color: #52C41A;
      }
    }

    .core-label {
      font-size: 14px;
      color: #8B9BB4;
      margin-top: 8px;
    }
  }
}

// 中间区域
.middle-section {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 0 16px;
  min-height: 0;

  .left-panel {
    width: 280px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .center-panel {
    flex: 1;
  }

  .right-panel {
    width: 400px;
  }
}

.panel-card {
  background: rgba(22, 42, 68, 0.8);
  border: 1px solid rgba(64, 128, 255, 0.3);
  border-radius: 12px;
  overflow: hidden;

  &.full-height {
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  .panel-header {
    padding: 16px 20px;
    background: rgba(22, 93, 255, 0.2);
    border-bottom: 1px solid rgba(64, 128, 255, 0.3);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-shrink: 0;

    .panel-title {
      font-size: 18px;
      font-weight: 600;
      color: #fff;
    }

    .panel-sub {
      font-size: 12px;
      color: #8B9BB4;
    }
  }

  .panel-body {
    padding: 16px;
    flex: 1;
    overflow: hidden;
  }
}

// 今日动态
.dynamic-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px;
  background: rgba(22, 58, 102, 0.5);
  border-radius: 8px;
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }

  .dynamic-icon {
    width: 48px;
    height: 48px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;

    &.blue { background: rgba(22, 93, 255, 0.3); color: #409EFF; }
    &.green { background: rgba(82, 196, 26, 0.3); color: #67C23A; }
    &.orange { background: rgba(250, 140, 22, 0.3); color: #E6A23C; }
    &.red { background: rgba(245, 34, 45, 0.3); color: #F56C6C; }
  }

  .dynamic-info {
    flex: 1;

    .dynamic-value {
      font-size: 24px;
      font-weight: 700;
      color: #fff;
    }

    .dynamic-label {
      font-size: 12px;
      color: #8B9BB4;
    }
  }
}

// 项目状态环形图
.status-overview {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  height: 100%;

  .status-ring {
    :deep(.el-progress-circle__inner) {
      color: #fff;
    }
  }

  .ring-text {
    text-align: center;

    .ring-value {
      font-size: 28px;
      font-weight: 700;
      color: #fff;
    }

    .ring-label {
      font-size: 12px;
      color: #8B9BB4;
    }
  }
}

.status-legend {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .legend-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    background: rgba(22, 58, 102, 0.5);
    border-radius: 6px;

    .legend-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }

    .legend-name {
      flex: 1;
      font-size: 14px;
      color: #8B9BB4;
    }

    .legend-value {
      font-size: 16px;
      font-weight: 600;
      color: #fff;
    }
  }
}

// 流程阶段分布
.phase-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.phase-row {
  display: flex;
  align-items: center;
  gap: 16px;

  .phase-info {
    width: 120px;
    display: flex;
    align-items: center;
    gap: 8px;

    .phase-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }

    .phase-name {
      font-size: 14px;
      color: #fff;
    }

    .phase-count {
      font-size: 12px;
      color: #8B9BB4;
    }
  }

  .phase-bar-container {
    flex: 1;
    height: 16px;
    background: rgba(22, 58, 102, 0.8);
    border-radius: 8px;
    overflow: hidden;

    .phase-bar {
      height: 100%;
      border-radius: 8px;
      transition: width 0.5s ease;
    }
  }

  .phase-percent {
    width: 60px;
    text-align: right;
    font-size: 16px;
    font-weight: 600;
    color: #fff;
  }
}

.area-summary {
  display: flex;
  justify-content: space-around;
  padding: 16px;
  background: rgba(22, 58, 102, 0.5);
  border-radius: 8px;
  margin-top: 16px;

  .area-item {
    text-align: center;

    .area-label {
      display: block;
      font-size: 12px;
      color: #8B9BB4;
      margin-bottom: 4px;
    }

    .area-value {
      font-size: 18px;
      font-weight: 600;

      &.success { color: #67C23A; }
      &.warning { color: #E6A23C; }
    }
  }
}

// 项目列表
.project-list-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}

.project-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: rgba(22, 58, 102, 0.5);
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: rgba(22, 93, 255, 0.3);
  }

  .project-info {
    flex: 1;
    min-width: 0;

    .project-name {
      font-size: 13px;
      color: #fff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .project-meta {
      display: flex;
      gap: 12px;
      font-size: 11px;
      color: #8B9BB4;
      margin-top: 4px;

      .project-phase {
        font-weight: 600;
      }
    }
  }

  .project-progress {
    width: 80px;
  }
}

// 底部阶段项目列表
.bottom-section {
  height: 160px;
  background: rgba(22, 42, 68, 0.6);
  border-top: 1px solid rgba(64, 128, 255, 0.3);
  display: flex;
  gap: 16px;
  padding: 16px;
  overflow-x: auto;
  flex-shrink: 0;
}

.phase-section {
  min-width: 300px;
  display: flex;
  flex-direction: column;

  .phase-header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 2px solid;
    margin-bottom: 12px;

    .phase-title {
      font-size: 16px;
      font-weight: 600;
      color: #fff;
    }

    .phase-count-badge {
      padding: 2px 8px;
      background: rgba(22, 93, 255, 0.3);
      border-radius: 10px;
      font-size: 11px;
      color: #8B9BB4;
    }
  }

  .phase-projects {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    flex: 1;
  }
}

.mini-project-card {
  min-width: 160px;
  padding: 12px;
  background: rgba(22, 58, 102, 0.6);
  border-radius: 8px;
  border: 1px solid rgba(64, 128, 255, 0.2);
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    background: rgba(22, 93, 255, 0.3);
    transform: translateY(-2px);
  }

  .mini-project-name {
    font-size: 12px;
    color: #fff;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-bottom: 8px;
  }

  .mini-project-progress {
    margin-bottom: 8px;
  }

  .mini-project-info {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: #8B9BB4;
  }
}
</style>