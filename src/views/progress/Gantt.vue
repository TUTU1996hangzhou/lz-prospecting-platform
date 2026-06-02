<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { getProjectList } from '../../api/project'
import dayjs from 'dayjs'
import quarterOfYear from 'dayjs/plugin/quarterOfYear'
import weekOfYear from 'dayjs/plugin/weekOfYear'
import isoWeek from 'dayjs/plugin/isoWeek'
dayjs.extend(quarterOfYear)
dayjs.extend(weekOfYear)
dayjs.extend(isoWeek)

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const projectList = ref([])
const ganttViewMode = ref('quarter')
const searchKeyword = ref('')
const expandedIds = ref(new Set())

// Refs for scroll sync
const leftBodyRef = ref(null)
const rightHeaderRef = ref(null)
const rightContainerRef = ref(null)

// Scroll sync flags to prevent infinite loop
let isSyncingLeft = false
let isSyncingRight = false

// ===== Constants =====
const ROW_HEIGHT = 50
const SUB_ROW_HEIGHT = 40
const HEADER_HEIGHT_1 = 40
const HEADER_HEIGHT_2 = 32
const LEFT_WIDTH = 320

const MILESTONE_NODES = [
  { key: 'projectDispatchTime',   label: '项目下发',  subPhase: 1,  color: '#4A7AB5' },
  { key: 'contractSignTime',      label: '合同签订',  subPhase: 1,  color: '#2D5B99' },
  { key: 'surveyStartTime',       label: '踏勘开始',  subPhase: 3,  color: '#5CA06A' },
  { key: 'constructionStartTime', label: '进场勘探',  subPhase: 5,  color: '#E8A83E' },
  { key: 'projectCompletionTime', label: '勘探完工',  subPhase: 6,  color: '#D97706' },
  { key: 'projectAcceptanceTime', label: '项目验收',  subPhase: 6,  color: '#B45309' },
  { key: 'reportSubmitTime',      label: '报告提交',  subPhase: 7,  color: '#9333EA' },
  { key: 'approvalTime',          label: '审核通过',  subPhase: 8,  color: '#7C3AED' },
  { key: 'invoiceTime',           label: '开票收款',  subPhase: 9,  color: '#34D399' },
  { key: 'archiveTime',           label: '项目归档',  subPhase: 10, color: '#059669' },
]

// 10子阶段定义（对应 PROJECT_PHASES 常量）
const SUB_PHASES = [
  { id: 1,  name: '合同待签订', mainPhase: 1, color: '#5B8DC9', barColor: '#4A7AB5' },
  { id: 2,  name: '踏勘待进行', mainPhase: 2, color: '#6ECF7A', barColor: '#5CA06A' },
  { id: 3,  name: '踏勘已完成', mainPhase: 2, color: '#3A7D44', barColor: '#3A7D44' },
  { id: 4,  name: '进场待审批', mainPhase: 3, color: '#F5C963', barColor: '#E8A83E' },
  { id: 5,  name: '勘探进行中', mainPhase: 3, color: '#D97706', barColor: '#D97706' },
  { id: 6,  name: '勘探已完成', mainPhase: 3, color: '#B45309', barColor: '#B45309' },
  { id: 7,  name: '报告待审核', mainPhase: 4, color: '#A855F7', barColor: '#9333EA' },
  { id: 8,  name: '报告已审批', mainPhase: 4, color: '#7C3AED', barColor: '#7C3AED' },
  { id: 9,  name: '结款待完成', mainPhase: 5, color: '#34D399', barColor: '#34D399' },
  { id: 10, name: '已归档',     mainPhase: 5, color: '#059669', barColor: '#059669' },
]

// 主阶段颜色（5个大阶段）
const MAIN_PHASE_COLORS = {
  1: '#2D5B99',
  2: '#3A7D44',
  3: '#D97706',
  4: '#7C3AED',
  5: '#059669',
}

// 主阶段名称
const MAIN_PHASE_NAMES = {
  1: '合同签订',
  2: '现场踏勘',
  3: '进场勘探',
  4: '报告审核',
  5: '结款归档',
}

// ===== View config =====
const VIEW_CONFIG = {
  quarter: { colWidth: 160, label: '季度' },
  month:   { colWidth: 100, label: '月' },
  week:    { colWidth: 120, label: '周' },
  day:     { colWidth: 36,  label: '日' },
}

// ===== Fetch data =====
const fetchProjectList = async () => {
  loading.value = true
  try {
    const res = await getProjectList({ page: 1, pageSize: 1000 })
    projectList.value = res.data?.records || []
  } catch (e) {
    console.error('获取项目列表失败:', e)
  } finally {
    loading.value = false
  }
}

// ===== Search filter =====
const filteredProjects = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return projectList.value
  return projectList.value.filter(p => (p.name || '').toLowerCase().includes(kw))
})

// ===== Statistics =====
const stats = computed(() => {
  const total = filteredProjects.value.length
  const archived = filteredProjects.value.filter(p => p.archiveTime).length
  const inProgress = total - archived
  return { total, inProgress, archived }
})

// ===== Format helper =====
const formatArea = (v) => v != null ? Number(v).toLocaleString() : '0'

// ===== Toggle expand =====
const toggleExpand = (id) => {
  const s = new Set(expandedIds.value)
  if (s.has(id)) {
    s.delete(id)
  } else {
    s.add(id)
  }
  expandedIds.value = s
}

// ===== Sub-phase helpers =====
const getSubPhaseName = (subPhaseId) => {
  const sp = SUB_PHASES.find(s => s.id === subPhaseId)
  return sp ? sp.name : '未知'
}

const getSubPhaseTagType = (subPhaseId, currentSubPhase) => {
  if (subPhaseId < currentSubPhase) return 'success'
  if (subPhaseId === currentSubPhase) return 'warning'
  return 'info'
}

// ===== Build gantt project rows =====
const ganttProjects = computed(() => {
  return filteredProjects.value
    .map((p, idx) => {
      // Build 10-sub-phase bars from milestone pairs
      // 里程碑顺序映射到子阶段：项目下发→合同签订=子阶段1(合同待签订), 合同签订→踏勘=子阶段2(踏勘待进行)...
      const MILESTONE_PAIRS = [
        { startKey: 'projectDispatchTime',   endKey: 'contractSignTime',      subPhase: 1 },
        { startKey: 'contractSignTime',      endKey: 'surveyStartTime',       subPhase: 2 },
        { startKey: 'surveyStartTime',       endKey: 'constructionStartTime', subPhase: 3 },
        { startKey: 'constructionStartTime', endKey: 'projectCompletionTime', subPhase: 4 },
        { startKey: 'projectCompletionTime', endKey: 'projectAcceptanceTime', subPhase: 5 },
        { startKey: 'projectAcceptanceTime', endKey: 'reportSubmitTime',     subPhase: 6 },
        { startKey: 'reportSubmitTime',      endKey: 'approvalTime',         subPhase: 7 },
        { startKey: 'approvalTime',          endKey: 'invoiceTime',         subPhase: 8 },
        { startKey: 'invoiceTime',           endKey: 'archiveTime',         subPhase: 9 },
      ]
      const bars = []
      for (const seg of MILESTONE_PAIRS) {
        const startVal = p[seg.startKey]
        const endVal = p[seg.endKey]
        if (startVal && endVal) {
          const startDate = dayjs(startVal)
          const endDate = dayjs(endVal)
          if (endDate.isAfter(startDate) || endDate.isSame(startDate, 'day')) {
            const spDef = SUB_PHASES.find(s => s.id === seg.subPhase)
            bars.push({
              startKey: seg.startKey,
              endKey: seg.endKey,
              subPhase: seg.subPhase,
              mainPhase: spDef?.mainPhase || 1,
              label: spDef?.name || `子阶段${seg.subPhase}`,
              color: spDef?.barColor || '#999',
              startDate,
              endDate,
            })
          }
        }
      }

      // Build milestone diamonds
      const milestones = MILESTONE_NODES.map(n => ({
        key: n.key,
        label: n.label,
        subPhase: n.subPhase,
        color: n.color,
        date: p[n.key] ? dayjs(p[n.key]) : null,
      }))

      // Calculate project progress
      const progress = p.constructionProgress?.surveyProgress || 0
      // Determine current sub-phase from processPhase
      const currentSubPhase = p.processPhase || 1

      return {
        id: p.projectId,
        index: idx + 1,
        name: p.name || '未命名项目',
        area: p.area,
        progress,
        currentSubPhase,
        bars,
        milestones,
        isArchived: !!p.archiveTime,
        raw: p,
      }
    })
})

// ===== Compute range start/end from project data =====
const computeRange = computed(() => {
  const projects = ganttProjects.value
  const mode = ganttViewMode.value
  const now = dayjs()

  if (projects.length === 0) {
    // Default range when no data
    if (mode === 'quarter') {
      return { start: now.startOf('year'), end: now.endOf('year') }
    } else if (mode === 'month') {
      return { start: now.subtract(3, 'month').startOf('month'), end: now.add(3, 'month').endOf('month') }
    } else if (mode === 'week') {
      return { start: now.subtract(4, 'week').startOf('week'), end: now.add(4, 'week').endOf('week') }
    } else {
      return { start: now.subtract(14, 'day').startOf('day'), end: now.add(14, 'day').endOf('day') }
    }
  }

  // Find earliest and latest milestone dates
  let earliest = null
  let latest = null
  for (const p of projects) {
    for (const m of p.milestones) {
      if (m.date) {
        if (!earliest || m.date.isBefore(earliest)) earliest = m.date
        if (!latest || m.date.isAfter(latest)) latest = m.date
      }
    }
  }
  if (!earliest) earliest = now
  if (!latest) latest = now

  let rangeStart, rangeEnd

  if (mode === 'quarter') {
    rangeStart = earliest.startOf('quarter')
    rangeEnd = latest.endOf('quarter')
    // At least cover current year
    const yearStart = now.startOf('year')
    const yearEnd = now.endOf('year')
    if (rangeStart.isAfter(yearStart)) rangeStart = yearStart
    if (rangeEnd.isBefore(yearEnd)) rangeEnd = yearEnd
  } else if (mode === 'month') {
    rangeStart = earliest.startOf('month')
    rangeEnd = latest.endOf('month')
    // At least cover ±3 months from now
    const minStart = now.subtract(3, 'month').startOf('month')
    const minEnd = now.add(3, 'month').endOf('month')
    if (rangeStart.isAfter(minStart)) rangeStart = minStart
    if (rangeEnd.isBefore(minEnd)) rangeEnd = minEnd
  } else if (mode === 'week') {
    rangeStart = earliest.startOf('week')
    rangeEnd = latest.endOf('week')
    // At least cover ±4 weeks from now
    const minStart = now.subtract(4, 'week').startOf('week')
    const minEnd = now.add(4, 'week').endOf('week')
    if (rangeStart.isAfter(minStart)) rangeStart = minStart
    if (rangeEnd.isBefore(minEnd)) rangeEnd = minEnd
  } else {
    rangeStart = earliest.startOf('day')
    rangeEnd = latest.endOf('day')
    // At least cover ±14 days from now
    const minStart = now.subtract(14, 'day').startOf('day')
    const minEnd = now.add(14, 'day').endOf('day')
    if (rangeStart.isAfter(minStart)) rangeStart = minStart
    if (rangeEnd.isBefore(minEnd)) rangeEnd = minEnd
  }

  return { start: rangeStart, end: rangeEnd }
})

// ===== Build header columns (dual-row) =====
const headerColumns = computed(() => {
  const mode = ganttViewMode.value
  const { start: rangeStart, end: rangeEnd } = computeRange.value
  const config = VIEW_CONFIG[mode]

  const upperItems = [] // { label, span (number of lower columns) }
  const lowerItems = [] // { label, key, width }

  if (mode === 'quarter') {
    // Upper: years, Lower: quarters
    let cur = rangeStart.clone()
    const yearMap = new Map()
    const quarters = []
    while (cur.isBefore(rangeEnd) || cur.isSame(rangeEnd, 'day')) {
      const year = cur.year()
      const q = cur.quarter()
      const key = `${year}-Q${q}`
      quarters.push({ label: `Q${q}`, key, width: config.colWidth })
      if (!yearMap.has(year)) {
        yearMap.set(year, 0)
      }
      yearMap.set(year, yearMap.get(year) + 1)
      cur = cur.add(1, 'quarter').startOf('quarter')
    }
    for (const [year, count] of yearMap) {
      upperItems.push({ label: `${year}年`, span: count })
    }
    lowerItems.push(...quarters)
  } else if (mode === 'month') {
    // Upper: years, Lower: months
    let cur = rangeStart.clone()
    const yearMap = new Map()
    const months = []
    while (cur.isBefore(rangeEnd) || cur.isSame(rangeEnd, 'day')) {
      const year = cur.year()
      const month = cur.month() + 1
      const key = cur.format('YYYY-MM')
      months.push({ label: `${month}月`, key, width: config.colWidth })
      if (!yearMap.has(year)) {
        yearMap.set(year, 0)
      }
      yearMap.set(year, yearMap.get(year) + 1)
      cur = cur.add(1, 'month').startOf('month')
    }
    for (const [year, count] of yearMap) {
      upperItems.push({ label: `${year}年`, span: count })
    }
    lowerItems.push(...months)
  } else if (mode === 'week') {
    // Upper: months, Lower: weeks (Mon-Sun)
    let cur = rangeStart.clone().startOf('week')
    const monthMap = new Map()
    const weeks = []
    const seenWeeks = new Set()
    while (cur.isBefore(rangeEnd) || cur.isSame(rangeEnd, 'day')) {
      const weekKey = cur.format('YYYY-WW')
      if (!seenWeeks.has(weekKey)) {
        seenWeeks.add(weekKey)
        const monthLabel = cur.format('YYYY-MM')
        weeks.push({ label: `W${cur.isoWeek()}`, key: weekKey, width: config.colWidth })
        if (!monthMap.has(monthLabel)) {
          monthMap.set(monthLabel, 0)
        }
        monthMap.set(monthLabel, monthMap.get(monthLabel) + 1)
      }
      cur = cur.add(1, 'week').startOf('week')
    }
    for (const [monthKey, count] of monthMap) {
      const [y, m] = monthKey.split('-')
      upperItems.push({ label: `${y}年${parseInt(m)}月`, span: count })
    }
    lowerItems.push(...weeks)
  } else {
    // Day view: Upper = months, Lower = days
    let cur = rangeStart.clone()
    const monthMap = new Map()
    const days = []
    const today = dayjs().format('YYYY-MM-DD')
    while (cur.isBefore(rangeEnd) || cur.isSame(rangeEnd, 'day')) {
      const monthLabel = cur.format('YYYY-MM')
      const dayOfWeek = cur.day()
      const key = cur.format('YYYY-MM-DD')
      days.push({
        label: `${cur.date()}`,
        key,
        width: config.colWidth,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
        isToday: key === today,
      })
      if (!monthMap.has(monthLabel)) {
        monthMap.set(monthLabel, 0)
      }
      monthMap.set(monthLabel, monthMap.get(monthLabel) + 1)
      cur = cur.add(1, 'day')
    }
    for (const [monthKey, count] of monthMap) {
      const [y, m] = monthKey.split('-')
      upperItems.push({ label: `${y}年${parseInt(m)}月`, span: count })
    }
    lowerItems.push(...days)
  }

  const totalWidth = lowerItems.reduce((sum, item) => sum + item.width, 0)

  return { upperItems, lowerItems, totalWidth }
})

// ===== Day width for positioning =====
const dayPixelWidth = computed(() => {
  const mode = ganttViewMode.value
  if (mode === 'day') return VIEW_CONFIG.day.colWidth
  if (mode === 'week') return VIEW_CONFIG.week.colWidth / 7
  if (mode === 'month') {
    // Approximate: average days per month column
    return VIEW_CONFIG.month.colWidth / 30
  }
  // Quarter: average days per quarter column
  return VIEW_CONFIG.quarter.colWidth / 90
})

// ===== Position calculator =====
const rangeStartDayjs = computed(() => computeRange.value.start)

function getPixelOffset(date) {
  const days = dayjs(date).diff(rangeStartDayjs.value, 'day', true)
  return days * dayPixelWidth.value
}

// ===== Today line offset =====
const todayOffset = computed(() => {
  return getPixelOffset(dayjs())
})

// ===== Compute bar positions for each project =====
const ganttRows = computed(() => {
  const colWidth = dayPixelWidth.value
  return ganttProjects.value.map(p => {
    const positionedBars = p.bars.map(bar => {
      const left = getPixelOffset(bar.startDate)
      const right = getPixelOffset(bar.endDate)
      const width = Math.max(right - left, 4)
      return {
        ...bar,
        left,
        width,
        tooltipText: `${bar.label}: ${bar.startDate.format('YYYY/MM/DD')} - ${bar.endDate.format('YYYY/MM/DD')}`,
      }
    })

    const positionedMilestones = p.milestones.map(m => {
      if (!m.date) return { ...m, left: null }
      const left = getPixelOffset(m.date)
      return {
        ...m,
        left,
        tooltipText: `${m.label}: ${m.date.format('YYYY/MM/DD')}`,
      }
    })

    return {
      ...p,
      positionedBars,
      positionedMilestones,
    }
  })
})

// ===== Scroll to today =====
const scrollToToday = () => {
  const container = rightContainerRef.value
  if (!container) return
  const offset = todayOffset.value
  const containerWidth = container.clientWidth
  container.scrollLeft = offset - containerWidth / 2
  // Also sync header scroll
  if (rightHeaderRef.value) {
    rightHeaderRef.value.scrollLeft = offset - containerWidth / 2
  }
}

// ===== Scroll sync handlers =====
const onLeftScroll = (e) => {
  if (isSyncingRight) return
  isSyncingLeft = true
  const scrollTop = e.target.scrollTop
  if (rightContainerRef.value) {
    rightContainerRef.value.scrollTop = scrollTop
  }
  nextTick(() => { isSyncingLeft = false })
}

const onRightScroll = (e) => {
  if (isSyncingLeft) return
  isSyncingRight = true
  const scrollTop = e.target.scrollTop
  if (leftBodyRef.value) {
    leftBodyRef.value.scrollTop = scrollTop
  }
  // Sync header horizontal scroll
  if (rightHeaderRef.value) {
    rightHeaderRef.value.scrollLeft = e.target.scrollLeft
  }
  nextTick(() => { isSyncingRight = false })
}

const onRightHeaderScroll = (e) => {
  if (rightContainerRef.value) {
    rightContainerRef.value.scrollLeft = e.target.scrollLeft
  }
}

// ===== Row click =====
const handleRowClick = (row) => {
  router.push({ name: 'ProjectDetail', params: { id: row.id } })
}

// ===== Lifecycle =====
onMounted(() => { fetchProjectList() })

watch(() => route.path, async (newPath) => {
  if (newPath === '/gantt') {
    await fetchProjectList()
  }
})
</script>

<template>
  <div class="gantt-page">
    <!-- Stats Cards -->
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-value">{{ stats.total }}</div>
        <div class="stat-label">项目总数</div>
      </div>
      <div class="stat-card stat-card--active">
        <div class="stat-value">{{ stats.inProgress }}</div>
        <div class="stat-label">进行中</div>
      </div>
      <div class="stat-card stat-card--archived">
        <div class="stat-value">{{ stats.archived }}</div>
        <div class="stat-label">已归档</div>
      </div>
    </div>

    <!-- Toolbar -->
    <div class="toolbar">
      <div class="toolbar-left">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索项目名称"
          clearable
          style="width: 240px"
          :prefix-icon="'Search'"
          size="default"
        />
      </div>
      <div class="toolbar-right">
        <el-radio-group v-model="ganttViewMode" size="default">
          <el-radio-button value="quarter">季度</el-radio-button>
          <el-radio-button value="month">月</el-radio-button>
          <el-radio-button value="week">周</el-radio-button>
          <el-radio-button value="day">日</el-radio-button>
        </el-radio-group>
        <el-button size="default" @click="scrollToToday" type="primary" plain>今日</el-button>
      </div>
    </div>

    <!-- Legend: 10 sub-phases grouped by 5 main phases -->
    <div class="gantt-legend">
      <div class="legend-group">
        <span class="legend-group-label" style="color:#2D5B99">合同签订</span>
        <span class="legend-item"><span class="legend-dot" style="background:#5B8DC9"></span>待签订</span>
        <span class="legend-item"><span class="legend-dot" style="background:#2D5B99"></span>已签订</span>
      </div>
      <div class="legend-group">
        <span class="legend-group-label" style="color:#3A7D44">现场踏勘</span>
        <span class="legend-item"><span class="legend-dot" style="background:#6ECF7A"></span>待踏勘</span>
        <span class="legend-item"><span class="legend-dot" style="background:#3A7D44"></span>已完成</span>
      </div>
      <div class="legend-group">
        <span class="legend-group-label" style="color:#D97706">进场勘探</span>
        <span class="legend-item"><span class="legend-dot" style="background:#E8A83E"></span>待审批</span>
        <span class="legend-item"><span class="legend-dot" style="background:#D97706"></span>进行中</span>
        <span class="legend-item"><span class="legend-dot" style="background:#B45309"></span>已完成</span>
      </div>
      <div class="legend-group">
        <span class="legend-group-label" style="color:#7C3AED">报告审核</span>
        <span class="legend-item"><span class="legend-dot" style="background:#9333EA"></span>待审核</span>
        <span class="legend-item"><span class="legend-dot" style="background:#7C3AED"></span>已审批</span>
      </div>
      <div class="legend-group">
        <span class="legend-group-label" style="color:#059669">结款归档</span>
        <span class="legend-item"><span class="legend-dot" style="background:#34D399"></span>待结款</span>
        <span class="legend-item"><span class="legend-dot" style="background:#059669"></span>已归档</span>
      </div>
    </div>

    <!-- Gantt Chart -->
    <el-card class="gantt-card" v-loading="loading">
      <div class="gantt-wrapper">
        <!-- ========== LEFT FIXED COLUMN ========== -->
        <div class="gantt-left">
          <!-- Left header (2 rows matching right header height) -->
          <div class="gantt-left-header">
            <div class="left-header-row1">项目信息</div>
            <div class="left-header-row2">
              <span class="col-index">序号</span>
              <span class="col-name">项目名称</span>
              <span class="col-area">面积</span>
            </div>
          </div>
          <!-- Left body (scrollable vertically, synced with right) -->
          <div class="gantt-left-body" ref="leftBodyRef" @scroll="onLeftScroll">
            <div
              v-for="row in ganttRows"
              :key="row.id"
              class="gantt-left-row-group"
            >
              <!-- Main row -->
              <div class="gantt-left-main-row" @click="handleRowClick(row)">
                <span
                  class="expand-btn"
                  :class="{ 'is-expanded': expandedIds.has(row.id) }"
                  @click.stop="toggleExpand(row.id)"
                >▼</span>
                <span class="row-index">{{ row.index }}</span>
                <el-tooltip :content="row.name" placement="top" :show-after="300">
                  <span class="row-name">{{ row.name }}</span>
                </el-tooltip>
                <span class="row-area">{{ formatArea(row.area) }}m²</span>
              </div>
              <!-- Sub rows (sub-phase milestones with bars) -->
              <template v-if="expandedIds.has(row.id)">
                <div
                  v-for="(m, mIdx) in row.positionedMilestones"
                  :key="m.key"
                  class="gantt-left-sub-row"
                >
                  <span class="sub-bullet" :style="{ color: m.color }">●</span>
                  <span class="sub-label">{{ m.label }}</span>
                  <el-tag
                    size="small"
                    :type="getSubPhaseTagType(m.subPhase, row.currentSubPhase)"
                    class="sub-phase-tag"
                    effect="plain"
                  >{{ getSubPhaseName(m.subPhase) }}</el-tag>
                  <span class="sub-date">{{ m.date ? m.date.format('YYYY-MM-DD') : '—' }}</span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- ========== RIGHT SCROLLABLE AREA ========== -->
        <div class="gantt-right">
          <!-- Right header (2 rows, sticky, synced horizontal scroll with body) -->
          <div class="gantt-right-header" ref="rightHeaderRef" @scroll="onRightHeaderScroll">
            <div class="header-inner" :style="{ width: headerColumns.totalWidth + 'px' }">
              <!-- Upper header row -->
              <div class="header-row1">
                <div
                  v-for="(item, idx) in headerColumns.upperItems"
                  :key="'u' + idx"
                  class="header-cell header-cell-upper"
                  :style="{ width: (item.span * VIEW_CONFIG[ganttViewMode].colWidth) + 'px' }"
                >
                  {{ item.label }}
                </div>
              </div>
              <!-- Lower header row -->
              <div class="header-row2">
                <div
                  v-for="(item, idx) in headerColumns.lowerItems"
                  :key="'l' + idx"
                  class="header-cell header-cell-lower"
                  :class="{
                    'is-weekend': item.isWeekend,
                    'is-today': item.isToday,
                  }"
                  :style="{ width: item.width + 'px', minWidth: item.width + 'px' }"
                >
                  {{ item.label }}
                </div>
              </div>
            </div>
          </div>

          <!-- Right body (scrollable both directions) -->
          <div class="gantt-right-body" ref="rightContainerRef" @scroll="onRightScroll">
            <div class="gantt-body-inner" :style="{ width: headerColumns.totalWidth + 'px' }">
              <!-- Today line -->
              <div
                v-if="todayOffset > 0"
                class="today-line"
                :style="{ left: todayOffset + 'px' }"
              ></div>

              <div
                v-for="row in ganttRows"
                :key="row.id"
                class="gantt-row-group"
              >
                <!-- Main row: Gantt bars -->
                <div class="gantt-main-row" @click="handleRowClick(row)">
                  <template v-for="(bar, bIdx) in row.positionedBars" :key="bIdx">
                    <el-tooltip :content="bar.tooltipText" placement="top" :show-after="300">
                      <div
                        class="bar-seg"
                        :style="{
                          left: bar.left + 'px',
                          width: bar.width + 'px',
                          backgroundColor: bar.color,
                        }"
                      >
                        <span v-if="bar.width > 50" class="bar-progress">{{ row.progress }}%</span>
                      </div>
                    </el-tooltip>
                  </template>
                </div>

                <!-- Sub rows: milestone diamonds + sub-phase indicator bars -->
                <template v-if="expandedIds.has(row.id)">
                  <div
                    v-for="(m, mIdx) in row.positionedMilestones"
                    :key="m.key"
                    class="gantt-sub-row"
                  >
                    <!-- Sub-phase background bar for completed/active phases -->
                    <div
                      v-if="m.subPhase <= row.currentSubPhase && row.positionedMilestones[mIdx + 1]"
                      class="sub-phase-bar"
                      :style="{
                        left: m.left + 'px',
                        width: Math.max((row.positionedMilestones[mIdx + 1].left || m.left) - m.left, 4) + 'px',
                        backgroundColor: m.color + '30',
                        borderTop: `2px solid ${m.color}`,
                      }"
                    ></div>
                    <el-tooltip v-if="m.left != null" :content="m.tooltipText" placement="top" :show-after="200">
                      <div
                        class="milestone-diamond"
                        :style="{ left: (m.left - 6) + 'px', backgroundColor: m.color }"
                      >◆</div>
                    </el-tooltip>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <el-empty v-if="!loading && ganttRows.length === 0" description="暂无项目数据" />
    </el-card>
  </div>
</template>

<style scoped>
.gantt-page {
  padding: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ===== Stats Row ===== */
.stats-row {
  display: flex;
  gap: 16px;
}

.stat-card {
  flex: 1;
  background: #fff;
  border-radius: 8px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 1px solid #e4e7ed;
  box-shadow: 0 1px 4px rgba(0,0,0,0.04);
}

.stat-card--active {
  border-left: 3px solid #409eff;
}

.stat-card--archived {
  border-left: 3px solid #67c23a;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  color: #303133;
  line-height: 1.2;
}

.stat-label {
  font-size: 13px;
  color: #909399;
  margin-top: 4px;
}

/* ===== Toolbar ===== */
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* ===== Legend ===== */
.gantt-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  font-size: 12px;
  padding: 4px 0;
  align-items: center;
}

.legend-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 4px;
  background: #f5f7fa;
}

.legend-group-label {
  font-weight: 600;
  font-size: 12px;
  margin-right: 2px;
  white-space: nowrap;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
  flex-shrink: 0;
}

/* ===== Gantt Card ===== */
.gantt-card {
  flex: 1;
  overflow: hidden;
}

.gantt-card :deep(.el-card__body) {
  padding: 0;
  height: 100%;
}

.gantt-wrapper {
  display: flex;
  height: calc(100vh - 310px);
  min-height: 400px;
  overflow: hidden;
}

/* ===== LEFT FIXED COLUMN ===== */
.gantt-left {
  flex-shrink: 0;
  width: 320px;
  border-right: 2px solid #dcdfe6;
  display: flex;
  flex-direction: column;
  background: #fff;
  z-index: 10;
}

.gantt-left-header {
  flex-shrink: 0;
  border-bottom: 2px solid #dcdfe6;
  background: #f5f7fa;
}

.left-header-row1 {
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 13px;
  color: #303133;
  border-bottom: 1px solid #e4e7ed;
}

.left-header-row2 {
  height: 32px;
  display: flex;
  align-items: center;
  font-size: 12px;
  color: #606266;
  padding: 0 8px;
  gap: 0;
}

.col-index {
  width: 36px;
  text-align: center;
  flex-shrink: 0;
}

.col-name {
  flex: 1;
  text-align: center;
  border-left: 1px solid #e4e7ed;
  border-right: 1px solid #e4e7ed;
  padding: 0 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-area {
  width: 80px;
  text-align: center;
  flex-shrink: 0;
}

.gantt-left-body {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}

.gantt-left-row-group {
  border-bottom: 1px solid #ebeef5;
}

.gantt-left-main-row {
  height: 50px;
  display: flex;
  align-items: center;
  padding: 0 6px;
  gap: 4px;
  cursor: pointer;
  transition: background 0.15s;
}

.gantt-left-main-row:hover {
  background: #f0f5ff;
}

.expand-btn {
  width: 20px;
  flex-shrink: 0;
  text-align: center;
  font-size: 10px;
  color: #909399;
  cursor: pointer;
  transition: transform 0.2s;
  user-select: none;
}

.expand-btn.is-expanded {
  transform: rotate(0deg);
}

.expand-btn:not(.is-expanded) {
  transform: rotate(-90deg);
}

.row-index {
  width: 28px;
  text-align: center;
  font-size: 12px;
  color: #909399;
  flex-shrink: 0;
}

.row-name {
  flex: 1;
  font-size: 13px;
  color: #303133;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.row-area {
  width: 72px;
  text-align: right;
  font-size: 11px;
  color: #909399;
  flex-shrink: 0;
}

.gantt-left-sub-row {
  height: 40px;
  display: flex;
  align-items: center;
  padding: 0 6px 0 30px;
  gap: 4px;
  border-top: 1px solid #f2f3f5;
  background: #fafbfc;
  font-size: 12px;
}

.sub-bullet {
  font-size: 14px;
  flex-shrink: 0;
}

.sub-label {
  color: #606266;
  flex-shrink: 0;
  min-width: 56px;
}

.sub-phase-tag {
  flex-shrink: 0;
  transform: scale(0.85);
  transform-origin: left center;
}

.sub-date {
  color: #909399;
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
}

/* ===== RIGHT SCROLLABLE AREA ===== */
.gantt-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.gantt-right-header {
  flex-shrink: 0;
  overflow: hidden;
  background: #f5f7fa;
  border-bottom: 2px solid #dcdfe6;
}

.header-inner {
  display: flex;
  flex-direction: column;
}

.header-row1 {
  display: flex;
  height: 40px;
  border-bottom: 1px solid #e4e7ed;
}

.header-row2 {
  display: flex;
  height: 32px;
}

.header-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: #606266;
  border-right: 1px solid #e4e7ed;
  flex-shrink: 0;
  box-sizing: border-box;
}

.header-cell-upper {
  font-weight: 600;
  font-size: 13px;
  color: #303133;
  border-right: 1px solid #dcdfe6;
}

.header-cell-lower {
  font-size: 11px;
}

.header-cell-lower.is-weekend {
  background: #fafafa;
  color: #c0c4cc;
}

.header-cell-lower.is-today {
  background: #fef0f0;
  color: #f56c6c;
  font-weight: 600;
}

.gantt-right-body {
  flex: 1;
  overflow: auto;
  position: relative;
}

.gantt-body-inner {
  position: relative;
  min-height: 100%;
}

/* ===== Today Line ===== */
.today-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #f56c6c;
  z-index: 8;
  pointer-events: none;
}

.today-line::before {
  content: '今日';
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  font-size: 10px;
  color: #fff;
  background: #f56c6c;
  padding: 1px 4px;
  border-radius: 2px;
  white-space: nowrap;
  z-index: 9;
}

/* ===== Gantt Rows ===== */
.gantt-row-group {
  position: relative;
}

.gantt-main-row {
  height: 50px;
  position: relative;
  border-bottom: 1px solid #ebeef5;
  cursor: pointer;
  transition: background 0.15s;
}

.gantt-main-row:hover {
  background: #f0f5ff;
}

/* ===== Gantt Bars ===== */
.bar-seg {
  position: absolute;
  top: 10px;
  height: 30px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3;
  transition: opacity 0.15s;
  overflow: hidden;
  cursor: pointer;
}

.bar-seg:hover {
  opacity: 0.85;
  filter: brightness(1.1);
}

.bar-progress {
  font-size: 11px;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
  white-space: nowrap;
  pointer-events: none;
}

/* ===== Sub Rows (milestone diamonds) ===== */
.gantt-sub-row {
  height: 40px;
  position: relative;
  border-bottom: 1px solid #f2f3f5;
  background: #fafbfc;
}

.sub-phase-bar {
  position: absolute;
  top: 6px;
  height: 28px;
  border-radius: 3px;
  z-index: 1;
}

.milestone-diamond {
  position: absolute;
  top: 14px;
  width: 12px;
  height: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: #fff;
  z-index: 4;
  cursor: pointer;
  line-height: 1;
  border-radius: 1px;
  transform: rotate(0deg);
}

.milestone-diamond:hover {
  transform: scale(1.3);
  z-index: 5;
}

/* ===== Empty State ===== */
.gantt-card :deep(.el-empty) {
  padding: 60px 0;
}
</style>
