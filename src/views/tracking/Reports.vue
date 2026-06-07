<!-- 统计报表 — 面积/收款数据概览 + 一键导出项目台账/人员工作量 -->
<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { useProjectStore } from '@/stores/project'
import { useDictionaryStore } from '@/stores/dictionary'
import { deriveSubStatus, getSubStatusName } from '@/constants/project'
import * as echarts from 'echarts'

const projectStore = useProjectStore()
const dictStore = useDictionaryStore()

const loading = ref(false)
const activeTab = ref('overview')

const phaseChartRef = ref(null)
const paymentChartRef = ref(null)
let phaseChartInstance = null
let paymentChartInstance = null

const phases = computed(() => dictStore.projectPhases)

// ===== 统计表数据 =====
const statsTableData = computed(() => {
  return projectStore.phaseStats.map(phase => ({
    phaseName: phase.name,
    count: phase.count,
    subDetails: phase.subs.map(s => `${s.name}(${s.count})`).join('、') || '-'
  }))
})

// ===== 阶段分布数据 =====
const phaseChartData = computed(() => {
  return projectStore.phaseStats.map(p => ({
    name: p.name,
    value: p.count,
    itemStyle: { color: p.color }
  }))
})

// ===== 收款概览数据 =====
const paymentChartData = computed(() => {
  const totalContract = projectStore.list.reduce((sum, p) => {
    const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
    return sum + (bp.totalAmount || 0)
  }, 0)
  const totalReceived = projectStore.list.reduce((sum, p) => {
    const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
    return sum + (bp.receivedAmount || 0)
  }, 0)
  const pending = Math.max(0, totalContract - totalReceived)
  return [
    { name: '已收款', value: Math.round(totalReceived / 10000), itemStyle: { color: '#10b981' } },
    { name: '待收款', value: Math.round(pending / 10000), itemStyle: { color: '#f59e0b' } }
  ]
})

// ===== 图表初始化 =====
const initCharts = async () => {
  await nextTick()
  setTimeout(() => {
    if (phaseChartRef.value) {
      try {
        phaseChartInstance = echarts.init(phaseChartRef.value)
        phaseChartInstance.setOption({
          tooltip: { trigger: 'item', formatter: '{b}: {c}个 ({d}%)' },
          legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B7280' } },
          series: [{
            type: 'pie', radius: ['40%', '70%'], center: ['50%', '45%'],
            itemStyle: { borderRadius: 8, borderColor: 'rgba(255,255,255,0.6)', borderWidth: 3 },
            label: { show: false },
            emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
            data: phaseChartData.value
          }]
        })
      } catch (e) { console.error('phase chart error:', e) }
    }

    if (paymentChartRef.value) {
      try {
        paymentChartInstance = echarts.init(paymentChartRef.value)
        paymentChartInstance.setOption({
          tooltip: { trigger: 'item', formatter: '{b}: {c}万 ({d}%)' },
          legend: { bottom: 0, textStyle: { fontSize: 12, color: '#6B7280' } },
          series: [{
            type: 'pie', radius: ['40%', '70%'], center: ['50%', '45%'],
            itemStyle: { borderRadius: 8, borderColor: 'rgba(255,255,255,0.6)', borderWidth: 3 },
            label: { show: false },
            emphasis: { label: { show: true, fontSize: 14, fontWeight: 'bold' } },
            data: paymentChartData.value
          }]
        })
      } catch (e) { console.error('payment chart error:', e) }
    }
  }, 100)
}

const handleResize = () => {
  phaseChartInstance?.resize()
  paymentChartInstance?.resize()
}

// ===== 报表导出 =====
function exportReport(type) {
  const projects = projectStore.list
  let csvContent = ''
  let filename = ''

  if (type === 'phase') {
    filename = '阶段统计报表'
    csvContent = '\uFEFF阶段,项目数,子状态分布\n'
    projectStore.phaseStats.forEach(phase => {
      const subStr = phase.subs.map(s => `${s.name}:${s.count}`).join('; ')
      csvContent += `${phase.name},${phase.count},"${subStr}"\n`
    })
  } else if (type === 'payment') {
    filename = '收款统计报表'
    csvContent = '\uFEFF项目名称,合同金额,已收款,收款进度,当前阶段\n'
    projects.forEach(p => {
      const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
      const total = bp.totalAmount || 0
      const received = bp.receivedAmount || 0
      const rate = total > 0 ? Math.round((received / total) * 100) : 0
      const phaseName = phases.value.find(ph => ph.id === (p.processPhase || 1))?.name || '-'
      csvContent += `"${p.projectName || p.name}",${total},${received},${rate}%,${phaseName}\n`
    })
  } else if (type === 'milestone') {
    filename = '里程碑报表'
    csvContent = '\uFEFF项目名称,里程碑,日期,阶段\n'
    const MILESTONE_FIELDS = [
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
    projects.forEach(p => {
      const projName = p.projectName || p.name
      MILESTONE_FIELDS.forEach(ms => {
        if (p[ms.field]) {
          const phaseName = phases.value.find(ph => ph.id === ms.phaseId)?.name || '-'
          csvContent += `"${projName}",${ms.name},${p[ms.field]},${phaseName}\n`
        }
      })
    })
  }

  // 下载 CSV
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  ElMessage.success(`${filename}导出成功`)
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
    await nextTick()
    initCharts()
  }
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  phaseChartInstance?.dispose()
  paymentChartInstance?.dispose()
})
</script>

<template>
  <div class="reports-page" v-loading="loading">
    <!-- 页面标题栏 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><TrendCharts /></el-icon>
        </div>
        <div>
          <h2 class="page-title">统计报表</h2>
          <p class="page-desc">数据概览与报表导出</p>
        </div>
      </div>
    </div>

    <div class="reports-card">
      <el-tabs v-model="activeTab">
        <!-- Tab 1: 数据概览 -->
        <el-tab-pane label="数据概览" name="overview">
          <el-row :gutter="20">
            <el-col :span="12">
              <h3 class="chart-title">阶段分布</h3>
              <div ref="phaseChartRef" style="height: 300px;"></div>
            </el-col>
            <el-col :span="12">
              <h3 class="chart-title">收款概览</h3>
              <div ref="paymentChartRef" style="height: 300px;"></div>
            </el-col>
          </el-row>

          <el-row :gutter="20" style="margin-top: 24px;">
            <el-col :span="24">
              <h3 class="chart-title">项目统计表</h3>
              <el-table :data="statsTableData" border stripe>
                <el-table-column prop="phaseName" label="阶段" width="140" />
                <el-table-column prop="count" label="项目数" width="100" align="center" />
                <el-table-column prop="subDetails" label="子状态分布" min-width="300" />
              </el-table>
            </el-col>
          </el-row>
        </el-tab-pane>

        <!-- Tab 2: 报表导出 -->
        <el-tab-pane label="报表导出" name="export">
          <el-row :gutter="20">
            <el-col :span="8">
              <div class="export-card" @click="exportReport('phase')">
                <div class="export-icon" style="background: #6366f115; color: #6366f1;">
                  <el-icon :size="28"><PieChart /></el-icon>
                </div>
                <h3>阶段统计报表</h3>
                <p>导出各阶段项目分布统计</p>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="export-card" @click="exportReport('payment')">
                <div class="export-icon" style="background: #10b98115; color: #10b981;">
                  <el-icon :size="28"><Money /></el-icon>
                </div>
                <h3>收款统计报表</h3>
                <p>导出项目收款情况统计</p>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="export-card" @click="exportReport('milestone')">
                <div class="export-icon" style="background: #f59e0b15; color: #f59e0b;">
                  <el-icon :size="28"><Timer /></el-icon>
                </div>
                <h3>里程碑报表</h3>
                <p>导出项目关键时间节点</p>
              </div>
            </el-col>
          </el-row>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<style scoped lang="scss">
.reports-page {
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

.reports-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  padding: 24px;
}

.chart-title {
  font-size: 15px;
  font-weight: 700;
  color: hsl(224 71% 4%);
  margin: 0 0 14px;
}

// ===== 导出卡片 =====
.export-card {
  background: hsl(0 0% 100% / 0.50);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  padding: 28px 24px;
  text-align: center;
  cursor: pointer;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 4px 16px hsl(0 0% 0% / 0.04);

  &:hover {
    transform: translateY(-4px);
    box-shadow: 0 12px 40px hsl(0 0% 0% / 0.08);

    .export-icon {
      transform: scale(1.08);
    }
  }

  .export-icon {
    width: 56px;
    height: 56px;
    border-radius: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto 16px;
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  h3 {
    font-size: 16px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0 0 8px;
  }

  p {
    font-size: 13px;
    color: hsl(220 9% 55%);
    margin: 0;
  }
}

// ===== 暗色模式 =====
:global(html.dark) {
  .page-title { color: hsl(210 40% 98%); }
  .page-desc { color: hsl(218 18% 50%); }

  .reports-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .chart-title { color: hsl(210 40% 98%); }

  .export-card {
    background: hsl(230 25% 14% / 0.40);
    border-color: hsl(0 0% 100% / 0.06);

    h3 { color: hsl(210 40% 98%); }
  }
}
</style>
