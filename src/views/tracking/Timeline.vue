<!-- 项目时间线 — 甘特图风格：全部项目横向色带 + 时间轴刻度，点击跳转详情 -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useProjectStore } from '@/stores/project'
import { useDictionaryStore } from '@/stores/dictionary'
import { getPhaseName, deriveSubStatus, getSubStatusName } from '@/constants/project'

const router = useRouter()
const projectStore = useProjectStore()
const dictStore = useDictionaryStore()

const loading = ref(false)

const phases = computed(() => dictStore.projectPhases)

/** 里程碑节点定义 */
const MILESTONE_NODES = [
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

function getPhaseColor(phaseId) {
  const phase = phases.value.find(p => p.id === phaseId)
  return phase ? phase.color : '#9ca3af'
}

/** 全局时间范围 */
const globalDateRange = computed(() => {
  let min = Infinity, max = -Infinity
  projectStore.list.forEach(p => {
    MILESTONE_NODES.forEach(node => {
      if (p[node.field]) {
        const t = new Date(p[node.field]).getTime()
        if (t < min) min = t
        if (t > max) max = t
      }
    })
  })
  if (min === Infinity) {
    min = Date.now() - 365 * 24 * 60 * 60 * 1000
    max = Date.now()
  }
  // 扩展10%的边距
  const range = max - min || 1
  return { min, max, range }
})

/** 每个项目的阶段色带数据 */
const projectGanttData = computed(() => {
  const { min, range } = globalDateRange.value

  return projectStore.list.map(project => {
    // 按日期排序的里程碑
    const milestones = MILESTONE_NODES
      .filter(node => project[node.field])
      .map(node => ({
        ...node,
        date: project[node.field],
        phaseColor: getPhaseColor(node.phaseId)
      }))
      .sort((a, b) => new Date(a.date) - new Date(b.date))

    // 按阶段分组的色带
    const bands = []
    const phaseGroups = {}
    milestones.forEach(ms => {
      if (!phaseGroups[ms.phaseId]) phaseGroups[ms.phaseId] = []
      phaseGroups[ms.phaseId].push(ms)
    })

    // 为每个阶段生成色带（取该阶段第一个和最后一个里程碑的时间）
    phases.value.forEach(phase => {
      const group = phaseGroups[phase.id]
      if (group && group.length > 0) {
        const firstDate = new Date(group[0].date).getTime()
        const lastDate = new Date(group[group.length - 1].date).getTime()
        bands.push({
          phaseId: phase.id,
          phaseName: phase.name,
          color: phase.color,
          leftPct: ((firstDate - min) / range) * 100,
          widthPct: Math.max(((lastDate - firstDate) / range) * 100, 2),
          // 当前项目是否处于此阶段
          isCurrent: (project.processPhase || 1) === phase.id
        })
      }
    })

    const phaseId = project.processPhase || 1
    const subStatus = deriveSubStatus(project)

    return {
      id: project.projectId || project.id,
      name: project.projectName || project.name,
      phaseId,
      phaseName: getPhaseName(phaseId),
      phaseColor: getPhaseColor(phaseId),
      subStatus: getSubStatusName(subStatus),
      bands,
      milestones,
      hasData: milestones.length > 0
    }
  }).sort((a, b) => a.phaseId - b.phaseId || a.name.localeCompare(b.name, 'zh-CN'))
})

/** 生成时间轴刻度 */
const timeAxisTicks = computed(() => {
  const { min, max, range } = globalDateRange.value
  const ticks = []
  const count = 6
  for (let i = 0; i <= count; i++) {
    const t = min + (range * i / count)
    ticks.push(t)
  }
  return ticks
})

function formatTick(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}/${d.getMonth() + 1}`
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  return dateStr.substring(0, 10)
}

function goToDetail(id) {
  router.push({ name: 'ProjectDetail', params: { id } })
}

onMounted(async () => {
  loading.value = true
  try {
    // dictStore 已在 App.vue 预加载，有 10min 缓存
    await projectStore.fetchAllProjects()
  } catch (e) {
    console.error('加载数据失败:', e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="timeline-page" v-loading="loading">
    <!-- 页面标题栏 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><Timer /></el-icon>
        </div>
        <div>
          <h2 class="page-title">项目时间线</h2>
          <p class="page-desc">全部项目甘特图 · 共 {{ projectGanttData.length }} 个项目</p>
        </div>
      </div>
    </div>

    <!-- 图例 -->
    <div class="legend-bar">
      <span v-for="phase in phases" :key="phase.id" class="legend-item">
        <span class="legend-dot" :style="{ backgroundColor: phase.color }"></span>
        {{ phase.name }}
      </span>
    </div>

    <!-- 甘特图主体 -->
    <div v-if="projectGanttData.length > 0" class="gantt-container">
      <div class="gantt-scroll">
        <!-- 时间轴刻度 -->
        <div class="gantt-header">
          <div class="gantt-name-col">项目名称</div>
          <div class="gantt-timeline-col">
            <div class="tick-row">
              <span
                v-for="(tick, i) in timeAxisTicks"
                :key="i"
                class="tick-label"
                :style="{ left: (i / (timeAxisTicks.length - 1)) * 100 + '%' }"
              >{{ formatTick(tick) }}</span>
            </div>
          </div>
        </div>

        <!-- 项目行 -->
        <div
          v-for="row in projectGanttData"
          :key="row.id"
          class="gantt-row"
          @click="goToDetail(row.id)"
        >
          <div class="gantt-name-col">
            <div class="row-project-name">{{ row.name }}</div>
            <span class="row-phase-tag" :style="{ backgroundColor: row.phaseColor }">
              {{ row.phaseName }} · {{ row.subStatus }}
            </span>
          </div>
          <div class="gantt-timeline-col">
            <div class="row-track">
              <div
                v-for="band in row.bands"
                :key="band.phaseId"
                class="row-band"
                :class="{ 'is-current': band.isCurrent }"
                :style="{
                  left: band.leftPct + '%',
                  width: band.widthPct + '%',
                  backgroundColor: band.color
                }"
                :title="band.phaseName"
              >
                <span v-if="band.isCurrent && band.widthPct > 8" class="band-label">
                  {{ band.phaseName }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 底部时间轴 -->
        <div class="gantt-footer">
          <div class="gantt-name-col"></div>
          <div class="gantt-timeline-col">
            <div class="tick-row">
              <span
                v-for="(tick, i) in timeAxisTicks"
                :key="'btm-' + i"
                class="tick-label"
                :style="{ left: (i / (timeAxisTicks.length - 1)) * 100 + '%' }"
              >{{ formatTick(tick) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="empty-state">
      <el-empty description="暂无项目数据" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.timeline-page {
  max-width: 1400px;
}

// ===== 页面标题栏 =====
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
      border: 1px solid hsl(0 0% 100% / 0.50);
      color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px hsl(0 0% 0% / 0.04), inset 0 1px 0 0 hsl(0 0% 100% / 0.40);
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

// ===== 图例 =====
.legend-bar {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
  flex-wrap: wrap;

  .legend-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    color: hsl(220 9% 46%);
  }

  .legend-dot {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    flex-shrink: 0;
  }
}

// ===== 甘特图容器 =====
.gantt-container {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  box-shadow: 0 4px 16px hsl(0 0% 0% / 0.04);
  overflow: hidden;
}

.gantt-scroll {
  overflow-x: auto;
  min-width: 700px;
}

// ===== 表头（时间轴） =====
.gantt-header {
  display: flex;
  border-bottom: 1px solid hsl(var(--border) / 0.40);
  background: hsl(var(--muted) / 0.30);
}

.gantt-name-col {
  width: 200px;
  flex-shrink: 0;
  padding: 12px 16px;
  font-size: 12px;
  font-weight: 700;
  color: hsl(var(--muted-foreground));
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}

.gantt-timeline-col {
  flex: 1;
  position: relative;
  padding: 12px 24px 12px 0;
}

.tick-row {
  position: relative;
  height: 20px;
}

.tick-label {
  position: absolute;
  transform: translateX(-50%);
  font-size: 11px;
  color: hsl(220 9% 60%);
  font-weight: 600;
  white-space: nowrap;
  padding-top: 4px;
}

// ===== 项目行 =====
.gantt-row {
  display: flex;
  border-bottom: 1px solid hsl(var(--border) / 0.25);
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04);
  }

  .gantt-name-col {
    text-transform: none;
    letter-spacing: normal;
    font-size: 14px;
    font-weight: 600;
    color: hsl(224 71% 4%);
    border-right: 1px solid hsl(var(--border) / 0.25);
    gap: 6px;
  }

  .gantt-timeline-col {
    padding: 16px 24px 16px 0;
    display: flex;
    align-items: center;
  }
}

.row-project-name {
  font-size: 14px;
  font-weight: 700;
  color: hsl(224 71% 4%);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-phase-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
  width: fit-content;
}

// ===== 色带轨道 =====
.row-track {
  position: relative;
  height: 28px;
  width: 100%;
  background: hsl(220 13% 91% / 0.40);
  border-radius: 6px;
  overflow: hidden;
}

.row-band {
  position: absolute;
  top: 0;
  height: 100%;
  border-radius: 0;
  opacity: 0.82;
  transition: opacity 0.15s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 4px;

  &.is-current {
    opacity: 1;
    box-shadow: inset 0 0 0 2px rgba(255,255,255,0.5);
    z-index: 1;
  }

  &:hover {
    opacity: 1;
  }
}

.band-label {
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 4px;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
}

// ===== 底部时间轴 =====
.gantt-footer {
  display: flex;
  border-top: 1px solid hsl(var(--border) / 0.40);
  background: hsl(var(--muted) / 0.15);

  .gantt-name-col {
    border-right: 1px solid hsl(var(--border) / 0.25);
  }
}

// ===== 空状态 =====
.empty-state {
  padding: 60px 0;
}

// ===== 暗色模式 =====
:global(html.dark) {
  .page-title { color: hsl(210 40% 98%); }
  .page-desc { color: hsl(218 18% 58%); }

  .gantt-container {
    background: hsl(230 25% 14% / 0.65);
    border-color: hsl(0 0% 100% / 0.08);
  }

  .gantt-header {
    background: hsl(230 25% 12% / 0.30);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .gantt-row {
    border-color: hsl(0 0% 100% / 0.05);

    &:hover {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    }

    .gantt-name-col {
      border-color: hsl(0 0% 100% / 0.05);
    }
  }

  .row-project-name { color: hsl(210 40% 98%); }
  .tick-label { color: hsl(218 18% 58%); }

  .gantt-footer {
    border-color: hsl(0 0% 100% / 0.06);
    background: hsl(230 25% 12% / 0.15);

    .gantt-name-col {
      border-color: hsl(0 0% 100% / 0.05);
    }
  }

  .row-track {
    background: hsl(230 15% 20% / 0.40);
  }

  .gantt-name-col {
    color: hsl(218 18% 65%);
  }
}
</style>