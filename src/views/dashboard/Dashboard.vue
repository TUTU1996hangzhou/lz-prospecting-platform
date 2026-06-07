<!-- 决策看板 — 30秒了解全局：6个KPI + 4个ECharts图表 + 进行中项目 + 收款进度 + 30s自动刷新 -->
<script setup>
import { ref, onMounted, onUnmounted, computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useProjectStore } from '../../stores/project'
import { useDictionaryStore } from '../../stores/dictionary'
import { deriveSubStatus, getPhaseName, getSubStatusName } from '../../constants/project'
import * as echarts from 'echarts'

const router = useRouter()
const projectStore = useProjectStore()
const dictStore = useDictionaryStore()

const loading = ref(true)
const autoRefresh = ref(true)       // 自动刷新开关
let refreshTimer = null            // 定时器ID

const chartPhaseRef = ref(null)
const chartDistrictRef = ref(null)
const chartRegionRef = ref(null)
const chartTrendRef = ref(null)
const chartInstances = []

const phases = computed(() => dictStore.projectPhases)

const loadData = async () => {
  loading.value = true
  try {
    // dictStore 已由 App.vue 预加载，此处仅确保缓存有效（10min TTL）
    // 两个请求并行，不互相等待
    await Promise.all([
      dictStore.loadAll(),
      projectStore.fetchAllProjects()
    ])
  } catch (error) {
    console.error('加载数据失败', error)
  } finally {
    loading.value = false
    await nextTick()
    setTimeout(() => initCharts(), 100)
  }
}

// ===== 金额计算 =====
const totalContractAmount = computed(() => {
  return projectStore.list.reduce((sum, p) => {
    const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
    return sum + (bp.totalAmount || 0)
  }, 0)
})

const totalReceived = computed(() => {
  return projectStore.list.reduce((sum, p) => {
    const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
    return sum + (bp.receivedAmount || 0)
  }, 0)
})

const paymentRate = computed(() => {
  if (totalContractAmount.value === 0) return 0
  return Math.round((totalReceived.value / totalContractAmount.value) * 100)
})

function formatMoney(amount) {
  if (amount >= 10000) return (amount / 10000).toFixed(1) + '万'
  return amount.toLocaleString()
}

// ===== KPI 卡片 =====
const kpiCards = computed(() => [
  { title: '项目总数', value: projectStore.list.length, icon: 'Folder', color: '#409EFF', glow: 'hsl(217 91% 60% / 0.20)', suffix: '个' },
  { title: '进行中', value: projectStore.activeProjects.length, icon: 'Loading', color: '#E6A23C', glow: 'hsl(38 92% 50% / 0.20)', suffix: '个' },
  { title: '已完成', value: projectStore.completedProjects.length, icon: 'CircleCheck', color: '#67C23A', glow: 'hsl(142 71% 45% / 0.20)', suffix: '个' },
  { title: '合同总额', value: formatMoney(totalContractAmount.value), icon: 'Money', color: '#F56C6C', glow: 'hsl(0 81% 59% / 0.20)', suffix: '元' },
  { title: '已收款', value: formatMoney(totalReceived.value), icon: 'Wallet', color: '#909399', glow: 'hsl(0 0% 60% / 0.20)', suffix: '元' },
  { title: '收款完成率', value: paymentRate.value, icon: 'TrendCharts', color: '#409EFF', glow: 'hsl(217 91% 60% / 0.20)', suffix: '%' }
])

// ===== 阶段分布 =====
const phaseData = computed(() => {
  const counts = {}
  projectStore.list.forEach(p => {
    const phase = p.processPhase ?? 1
    counts[phase] = (counts[phase] || 0) + 1
  })
  return phases.value
    .filter(p => counts[p.id] > 0)
    .map(p => ({ name: p.name, count: counts[p.id], color: p.color }))
})

// ===== 区县分布 =====
const normalizeDistrict = (d) => {
  if (!d) return '未分类'
  if (d.includes('经济开发区') || d.includes('开发区')) return '婺城区'
  if (d.includes('技术开发区')) return '婺城区'
  return d
}

const districtStats = computed(() => {
  const map = {}
  projectStore.list.forEach(p => {
    const district = normalizeDistrict(p.district) || normalizeDistrict(p.city) || '未分类'
    map[district] = (map[district] || 0) + 1
  })
  return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
})

// ===== 收款统计 =====
const collectionTotal = computed(() => {
  let contract = 0, received = 0
  projectStore.list.forEach(p => {
    let bp = null
    try { bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress) : (p.businessProgress || null) } catch (e) {}
    contract += bp?.totalAmount || 0
    received += bp?.receivedAmount || 0
  })
  return { contract, received, unpaid: Math.max(0, contract - received) }
})

// ===== 月度趋势 =====
const monthlyTrend = computed(() => {
  const map = {}
  projectStore.list.forEach(p => {
    if (p.commissionTime) {
      const month = p.commissionTime.substring(0, 7)
      map[month] = (map[month] || 0) + 1
    }
  })
  const sorted = Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]))
  return { months: sorted.map(([m]) => m), counts: sorted.map(([, c]) => c) }
})

// ===== 进行中项目 =====
const activeProjectCards = computed(() => {
  return projectStore.activeProjects.slice(0, 5).map(p => ({
    id: p.projectId || p.id,
    name: p.projectName || p.name,
    phaseName: getPhaseName(p.processPhase || 1),
    subStatusName: getSubStatusName(deriveSubStatus(p))
  }))
})

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b', '#10b981', '#06b6d4']

const initCharts = () => {
  if (chartPhaseRef.value) {
    try {
      const chart = echarts.init(chartPhaseRef.value)
      chart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}: {c}个 ({d}%)' },
        legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B7280' } },
        series: [{
          type: 'pie', radius: ['40%', '70%'], center: ['50%', '45%'],
          itemStyle: { borderRadius: 8, borderColor: 'rgba(255,255,255,0.6)', borderWidth: 3 },
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
          data: phaseData.value.map((p, i) => ({ name: p.name, value: p.count, itemStyle: { color: p.color || COLORS[i] } }))
        }]
      })
      chartInstances.push(chart)
    } catch (e) { console.error('phase chart error:', e) }
  }

  if (chartDistrictRef.value && districtStats.value.length > 0) {
    try {
      const chart = echarts.init(chartDistrictRef.value)
      chart.setOption({
        tooltip: { trigger: 'axis' },
        grid: { left: 20, right: 20, bottom: 30, top: 10, containLabel: true },
        xAxis: { type: 'category', data: districtStats.value.map(t => t.name), axisLabel: { fontSize: 11, color: '#6B7280' } },
        yAxis: { type: 'value', axisLabel: { fontSize: 11, color: '#9CA3AF' }, splitLine: { lineStyle: { color: 'hsl(220 13% 91% / 0.4)' } } },
        series: [{
          type: 'bar', barWidth: '50%',
          data: districtStats.value.map((t, i) => ({ value: t.value, itemStyle: { color: COLORS[i % COLORS.length], borderRadius: [8, 8, 0, 0] } }))
        }]
      })
      chartInstances.push(chart)
    } catch (e) { console.error('type chart error:', e) }
  }

  if (chartRegionRef.value && collectionTotal.value.contract > 0) {
    try {
      const chart = echarts.init(chartRegionRef.value)
      const { contract, received, unpaid } = collectionTotal.value
      chart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}: ¥{c}万 ({d}%)' },
        legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B7280' } },
        series: [{
          type: 'pie', radius: ['40%', '70%'], center: ['50%', '45%'],
          itemStyle: { borderRadius: 8, borderColor: 'rgba(255,255,255,0.6)', borderWidth: 3 },
          label: { show: false },
          emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
          data: [
            { name: '已收款', value: (received / 10000).toFixed(2), itemStyle: { color: '#10b981' } },
            { name: '待收款', value: (unpaid / 10000).toFixed(2), itemStyle: { color: '#f59e0b' } }
          ]
        }]
      })
      chartInstances.push(chart)
    } catch (e) { console.error('collection chart error:', e) }
  }

  if (chartTrendRef.value && monthlyTrend.value.months.length > 0) {
    try {
      const chart = echarts.init(chartTrendRef.value)
      chart.setOption({
        tooltip: { trigger: 'axis' },
        grid: { left: 20, right: 20, bottom: 30, top: 10, containLabel: true },
        xAxis: { type: 'category', data: monthlyTrend.value.months, axisLabel: { fontSize: 11, color: '#6B7280' } },
        yAxis: { type: 'value', axisLabel: { fontSize: 11, color: '#9CA3AF' }, splitLine: { lineStyle: { color: 'hsl(220 13% 91% / 0.4)' } } },
        series: [{
          type: 'line', data: monthlyTrend.value.counts, smooth: true, symbol: 'circle', symbolSize: 8,
          lineStyle: { color: '#6366f1', width: 3 },
          itemStyle: { color: '#6366f1', borderColor: 'rgba(255,255,255,0.8)', borderWidth: 2 },
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'hsl(239 84% 67% / 0.15)' },
                { offset: 1, color: 'hsl(239 84% 67% / 0.01)' }
              ]
            }
          }
        }]
      })
      chartInstances.push(chart)
    } catch (e) { console.error('trend chart error:', e) }
  }
}

const handleResize = () => {
  chartInstances.forEach(chart => { try { chart.resize() } catch (e) {} })
}

const handleViewProject = (id) => {
  router.push({ name: 'ProjectDetail', params: { id } })
}

onMounted(() => {
  loadData()
  startAutoRefresh()
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  stopAutoRefresh()
  window.removeEventListener('resize', handleResize)
  chartInstances.forEach(chart => { try { chart.dispose() } catch (e) {} })
})

/** 启动 30s 自动刷新 */
function startAutoRefresh() {
  stopAutoRefresh()
  refreshTimer = setInterval(() => {
    if (autoRefresh.value) loadData()
  }, 30000)
}

function stopAutoRefresh() {
  if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null }
}

function toggleAutoRefresh() {
  autoRefresh.value = !autoRefresh.value
}
</script>

<template>
  <div class="dashboard animate-fade-in" v-loading="loading">
    <!-- 页面标题栏 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><DataAnalysis /></el-icon>
        </div>
        <div>
          <h2 class="page-title">经营决策看板</h2>
          <p class="page-desc">项目数据概览与分析</p>
        </div>
      </div>
      <div class="header-actions">
        <el-tooltip :content="autoRefresh ? '自动刷新中(30s)' : '自动刷新已关闭'" placement="bottom">
          <el-button
            :type="autoRefresh ? 'success' : 'info'"
            :icon="autoRefresh ? 'RefreshRight' : 'Refresh'"
            circle
            size="small"
            @click="toggleAutoRefresh"
          />
        </el-tooltip>
      </div>
    </div>

    <!-- KPI 卡片组 — 6个 -->
    <div class="kpi-grid kpi-grid-6 stagger-children">
      <div v-for="(kpi, index) in kpiCards" :key="index" class="kpi-card">
        <div class="kpi-glow" :style="{ background: kpi.glow }"></div>
        <div class="kpi-header">
          <span class="kpi-title">{{ kpi.title }}</span>
          <div class="kpi-icon" :style="{ background: kpi.color + '15', color: kpi.color }">
            <el-icon :size="18"><component :is="kpi.icon" /></el-icon>
          </div>
        </div>
        <div class="kpi-value" :style="{ color: kpi.color }">
          {{ kpi.value }}<span class="kpi-suffix">{{ kpi.suffix }}</span>
        </div>
      </div>
    </div>

    <!-- 图表区域 -->
    <div class="charts-grid stagger-children">
      <div class="chart-card">
        <div class="chart-accent chart-accent--primary"></div>
        <div class="chart-header">
          <el-icon class="chart-icon chart-icon--primary"><PieChart /></el-icon>
          <h3>项目阶段分布</h3>
        </div>
        <div ref="chartPhaseRef" class="chart-body"></div>
      </div>

      <div class="chart-card">
        <div class="chart-accent chart-accent--success"></div>
        <div class="chart-header">
          <el-icon class="chart-icon chart-icon--success"><Location /></el-icon>
          <h3>区县项目分布</h3>
        </div>
        <div ref="chartDistrictRef" class="chart-body"></div>
      </div>

      <div class="chart-card">
        <div class="chart-accent chart-accent--warning"></div>
        <div class="chart-header">
          <el-icon class="chart-icon chart-icon--warning"><Money /></el-icon>
          <h3>项目收款情况</h3>
        </div>
        <div ref="chartRegionRef" class="chart-body"></div>
      </div>

      <div class="chart-card">
        <div class="chart-accent chart-accent--danger"></div>
        <div class="chart-header">
          <el-icon class="chart-icon chart-icon--danger"><TrendCharts /></el-icon>
          <h3>月度新增趋势</h3>
        </div>
        <div ref="chartTrendRef" class="chart-body"></div>
      </div>
    </div>

    <!-- 进行中项目区块 -->
    <div class="active-section stagger-children">
      <div class="section-card">
        <div class="section-header">
          <el-icon class="section-icon" style="color: #E6A23C"><Loading /></el-icon>
          <h3>进行中项目</h3>
          <span class="section-badge">{{ activeProjectCards.length }}</span>
        </div>
        <div class="active-projects-grid">
          <div
            v-for="p in activeProjectCards"
            :key="p.id"
            class="active-project-card"
            @click="handleViewProject(p.id)"
          >
            <div class="proj-name">{{ p.name }}</div>
            <div class="proj-meta">
              <el-tag size="small" type="warning">{{ p.phaseName }}</el-tag>
              <span class="proj-sub">{{ p.subStatusName }}</span>
            </div>
          </div>
          <div v-if="activeProjectCards.length === 0" class="empty-hint">暂无进行中项目</div>
        </div>
      </div>

      <!-- 收款进度区块 -->
      <div class="section-card">
        <div class="section-header">
          <el-icon class="section-icon" style="color: #10b981"><Wallet /></el-icon>
          <h3>收款进度</h3>
        </div>
        <div class="payment-progress">
          <div class="payment-row">
            <span class="payment-label">合同总额</span>
            <span class="payment-value">{{ formatMoney(totalContractAmount) }} 元</span>
          </div>
          <div class="payment-row">
            <span class="payment-label">已收款</span>
            <span class="payment-value success">{{ formatMoney(totalReceived) }} 元</span>
          </div>
          <div class="payment-row">
            <span class="payment-label">待收款</span>
            <span class="payment-value warning">{{ formatMoney(totalContractAmount - totalReceived) }} 元</span>
          </div>
          <el-progress
            :percentage="paymentRate"
            :stroke-width="16"
            :color="paymentRate >= 80 ? '#10b981' : paymentRate >= 50 ? '#E6A23C' : '#F56C6C'"
            style="margin-top: 16px;"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.dashboard {
  max-width: 1440px;
}

// ========== 页面标题栏 ==========
.page-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 28px;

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
    line-height: 1.2;
  }

  .page-desc {
    font-size: 13px;
    color: hsl(220 9% 55%);
    margin: 3px 0 0;
    font-weight: 500;
  }
}

// ========== KPI 卡片组 ==========
.kpi-grid-6 {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 16px;
  margin-bottom: 28px;

  @media (max-width: 1200px) { grid-template-columns: repeat(3, 1fr); }
  @media (max-width: 768px) { grid-template-columns: repeat(2, 1fr); }
  @media (max-width: 480px) { grid-template-columns: 1fr; }
}

.kpi-card {
  position: relative;
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  padding: 20px;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  overflow: hidden;

  &:hover {
    box-shadow:
      0 12px 40px hsl(0 0% 0% / 0.08),
      inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
    transform: translateY(-3px);

    .kpi-glow {
      opacity: 0.35;
      transform: scale(1.1);
    }
  }

  .kpi-glow {
    position: absolute;
    top: -30%;
    right: -20%;
    width: 120px;
    height: 120px;
    border-radius: 50%;
    filter: blur(30px);
    opacity: 0.20;
    transition: all 0.4s ease;
    pointer-events: none;
  }

  .kpi-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  .kpi-title {
    font-size: 11px;
    font-weight: 700;
    color: hsl(220 9% 55%);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .kpi-icon {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  &:hover .kpi-icon {
    transform: scale(1.08);
  }

  .kpi-value {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1;

    .kpi-suffix {
      font-size: 14px;
      font-weight: 600;
      margin-left: 4px;
      opacity: 0.65;
    }
  }
}

// ========== 图表区域 ==========
.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
  margin-bottom: 28px;

  @media (max-width: 768px) { grid-template-columns: 1fr; }
}

.chart-card {
  position: relative;
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  overflow: hidden;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    box-shadow:
      0 12px 40px hsl(0 0% 0% / 0.08),
      inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
    transform: translateY(-3px);

    .chart-accent {
      opacity: 0.25;
    }
  }
}

// 顶部彩色装饰线 + 光晕
.chart-accent {
  height: 3px;
  width: 100%;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 10%;
    right: 10%;
    height: 30px;
    filter: blur(20px);
    opacity: 0.15;
    transition: opacity 0.4s ease;
    pointer-events: none;
  }

  &--primary {
    background: #6366f1;
    &::after { background: #6366f1; }
  }
  &--success {
    background: #10B981;
    &::after { background: #10B981; }
  }
  &--warning {
    background: #F59E0B;
    &::after { background: #F59E0B; }
  }
  &--danger {
    background: #EF4444;
    &::after { background: #EF4444; }
  }
}

.chart-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 24px 14px;
  border-bottom: 1px solid hsl(220 13% 91% / 0.35);

  h3 {
    font-size: 15px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0;
    letter-spacing: -0.01em;
  }
}

.chart-icon {
  font-size: 18px;
  &--primary { color: #6366f1; }
  &--success { color: #10B981; }
  &--warning { color: #F59E0B; }
  &--danger { color: #EF4444; }
}

.chart-body {
  width: 100%;
  height: 280px;
  padding: 12px;
}

// ========== 进行中项目 + 收款进度 ==========
.active-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;

  @media (max-width: 768px) { grid-template-columns: 1fr; }
}

.section-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  padding: 20px 24px;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    box-shadow:
      0 12px 40px hsl(0 0% 0% / 0.08),
      inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
    transform: translateY(-3px);
  }
}

.section-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;

  h3 {
    font-size: 15px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0;
  }

  .section-icon {
    font-size: 18px;
  }

  .section-badge {
    background: hsl(38 92% 50% / 0.12);
    color: #E6A23C;
    font-size: 12px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 10px;
    margin-left: auto;
  }
}

.active-projects-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.active-project-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-radius: 14px;
  background: hsl(0 0% 100% / 0.45);
  border: 1px solid hsl(0 0% 100% / 0.50);
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: hsl(0 0% 100% / 0.65);
    transform: translateX(4px);
    box-shadow: 0 2px 8px hsl(0 0% 0% / 0.04);
  }

  .proj-name {
    font-size: 14px;
    font-weight: 600;
    color: hsl(224 71% 4%);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 200px;
  }

  .proj-meta {
    display: flex;
    align-items: center;
    gap: 8px;

    .proj-sub {
      font-size: 12px;
      color: hsl(220 9% 55%);
    }
  }
}

.empty-hint {
  text-align: center;
  color: hsl(220 9% 55%);
  font-size: 14px;
  padding: 24px 0;
}

.payment-progress {
  .payment-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid hsl(220 13% 91% / 0.30);

    &:last-of-type {
      border-bottom: none;
    }
  }

  .payment-label {
    font-size: 13px;
    color: hsl(220 9% 55%);
    font-weight: 500;
  }

  .payment-value {
    font-size: 14px;
    font-weight: 700;
    color: hsl(224 71% 4%);

    &.success { color: #10b981; }
    &.warning { color: #f59e0b; }
  }
}

// ========== 暗色模式 ==========
:global(html.dark) {
  .dashboard {
    .page-title { color: hsl(210 40% 98%); }
    .page-desc { color: hsl(218 18% 50%); }

    .header-icon {
      background: hsl(230 25% 14% / 0.60);
      border-color: hsl(0 0% 100% / 0.06);
    }
  }

  .kpi-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);

    .kpi-title { color: hsl(218 18% 55%); }
  }

  .chart-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);

    .chart-header {
      border-bottom-color: hsl(230 20% 22%);
      h3 { color: hsl(210 40% 98%); }
    }
  }

  .section-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);

    .section-header h3 { color: hsl(210 40% 98%); }

    .active-project-card {
      background: hsl(230 25% 14% / 0.40);
      border-color: hsl(0 0% 100% / 0.06);

      .proj-name { color: hsl(210 40% 98%); }
    }
  }

  .payment-row {
    border-bottom-color: hsl(230 20% 22%) !important;
    .payment-value { color: hsl(210 40% 98%); }
  }
}
</style>
