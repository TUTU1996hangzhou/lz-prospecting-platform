<!-- 项目表格组件 — 表格/网格双视图切换 + 分页 -->
<script setup>
import { computed, ref } from 'vue'
import { PROJECT_PHASES } from '../../../constants/project'

const tableRef = ref(null)

const props = defineProps({
  data: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean,
    default: false
  },
  viewMode: {
    type: String,
    default: 'table'
  },
  pagination: {
    type: Object,
    default: () => ({})
  },
  selection: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'sort-change',
  'page-change',
  'size-change',
  'view-detail',
  'edit-project',
  'delete-project',
  'open-event',
  'open-attachment',
  'archive-project',
  'selection-change'
])

const getPhaseName = (phase) => {
  const sp = PROJECT_PHASES.find(p => p.id === phase)
  return sp?.name || '未知'
}

const handleSortChange = (sortConfig) => {
  emit('sort-change', sortConfig)
}

const handlePageChange = (page) => {
  emit('page-change', page)
}

const handleSizeChange = (size) => {
  emit('size-change', size)
}

const handleViewDetail = (row) => {
  emit('view-detail', row)
}

const handleOpenAttachment = (row) => {
  emit('open-attachment', row)
}

const handleEditProject = (row) => {
  emit('edit-project', row)
}

const handleOpenEvent = (row) => {
  emit('open-event', row)
}

const handleDeleteProject = (row) => {
  emit('delete-project', row)
}

const handleSelectionChange = (selection) => {
  emit('selection-change', selection)
}

// 斑马纹样式
const tableRowClassName = ({ rowIndex }) => {
  return rowIndex % 2 === 1 ? 'stripe-row' : ''
}

// 表头样式（交给 CSS 控制，此处仅保留 fontWeight）
const headerCellStyle = () => {
  return {
    fontWeight: 700
  }
}

// 行样式（透明，交给全局暗/亮主题）
const cellStyle = () => {
  return {}
}
</script>

<template>
  <div class="table-container">
    <!-- 表格视图 -->
    <div v-if="viewMode === 'table'" class="table-view">
      <el-table
        ref="tableRef"
        :data="data"
        :loading="loading"
        :row-class-name="tableRowClassName"
        :header-cell-style="headerCellStyle"
        :cell-style="cellStyle"
        border
        height="100%"
        @sort-change="handleSortChange"
        @selection-change="handleSelectionChange"
      >
        <el-table-column v-if="selection" type="selection" width="45" align="center" />
        <el-table-column type="index" label="序号" width="55" align="center" />

        <el-table-column prop="name" label="名称" min-width="250" sortable="custom">
          <template #default="{ row }">
            <span class="project-name" @click="handleViewDetail(row)">{{ row.name || '未设置' }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="formatCommissionTime" label="委托时间" min-width="120" sortable="custom">
          <template #default="{ row }">
            {{ row.formatCommissionTime || '未设置' }}
          </template>
        </el-table-column>

        <el-table-column label="最近记事" min-width="300">
          <template #default="{ row }">
            <div class="event-info">
              <span
                v-if="row.landMassEventVO"
                class="event-tag"
                :class="{ abnormal: !row.status }"
              >
                {{ row.landMassEventVO.event }}
              </span>
              <span v-if="row.landMassEventVO?.event === '作业进度'" class="event-progress">
                {{ row.landMassEventVO.progress }}%
              </span>
              <span v-if="row.landMassEventVO?.event === '项目结款'" class="event-payment">
                {{ row.landMassEventVO.paymentAmount }}元
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="teamLeader" label="领队" min-width="100">
          <template #default="{ row }">
            {{ row.teamLeaderContactName || row.teamLeader || '-' }}
          </template>
        </el-table-column>

        <el-table-column prop="area" label="面积(m²)" min-width="110" align="right" sortable="custom">
          <template #default="{ row }">
            {{ row.area ? Number(row.area).toLocaleString() : '-' }}
          </template>
        </el-table-column>

        <el-table-column label="区域" min-width="150">
          <template #default="{ row }">
            {{ row.formatRegion || '未设置' }}
          </template>
        </el-table-column>

        <el-table-column prop="processPhase" label="阶段" min-width="100" align="center" sortable="custom">
          <template #default="{ row }">
            <el-tag :type="row.processPhase === 5 ? 'success' : 'primary'" size="small">
              {{ getPhaseName(row.processPhase) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="urgency" label="紧急" min-width="80" align="center" sortable="custom">
          <template #default="{ row }">
            <span v-if="row.urgency === 3">🔥</span>
            <span v-else-if="row.urgency === 2">⬆</span>
            <span v-else>—</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="180" align="center" fixed="right">
          <template #default="{ row }">
            <div class="action-buttons">
              <el-button type="primary" link @click="handleOpenAttachment(row)">附件</el-button>
              <el-button type="primary" link @click="handleViewDetail(row)">详情</el-button>
              <el-button type="danger" link @click="handleDeleteProject(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 网格视图 -->
    <div v-else class="grid-view">
      <div v-if="loading" class="grid-loading">
        <el-skeleton :rows="10" animated />
      </div>
      <div v-else-if="data.length === 0" class="grid-empty">
        <el-empty description="暂无项目数据" />
      </div>
      <div v-else class="grid-content">
        <div
          v-for="item in data"
          :key="item.projectId"
          class="grid-card"
          @click="handleViewDetail(item)"
        >
          <div class="card-header">
            <span
              v-if="item.urgency === 3"
              class="urgent-tag"
            >
              🔥 紧急
            </span>
          </div>
          <div class="card-title">{{ item.name || '未设置' }}</div>
          <div class="card-info">
            <div class="info-item">
              <el-icon><Location /></el-icon>
              <span>{{ item.formatRegion || '未设置' }}</span>
            </div>
            <div class="info-item">
              <el-icon><Calendar /></el-icon>
              <span>{{ item.formatCommissionTime || '未设置' }}</span>
            </div>
            <div class="info-item" v-if="item.area">
              <el-icon><MapLocation /></el-icon>
              <span>{{ item.area }} 平方米</span>
            </div>
          </div>
          <div class="card-footer">
            <el-button type="primary" link size="small" @click.stop="handleOpenAttachment(item)">附件管理</el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 分页 -->
    <div class="pagination-container" v-if="data.length > 0 || pagination.total > 0">
      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :page-sizes="[10, 20, 50, 100]"
        :total="pagination.total"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.table-container {
  background: hsl(0 0% 100% / 0.48);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  padding: 24px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.table-view {
  flex: 1;
  overflow: hidden;

  :deep(.el-table) {
    height: 100%;

    &::before, &::after {
      display: none;
    }

    .el-table__header-wrapper th {
      background: hsl(230 15% 96% / 0.60) !important;
      color: hsl(220 9% 46%);
      font-weight: 700;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid hsl(220 13% 91% / 0.5);
    }

    td {
      border-bottom: 1px solid hsl(220 13% 91% / 0.35);
    }

    .el-table__row:hover > td {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04) !important;
    }

    .el-table__cell.gutter {
      background: transparent;
    }
  }
}

.project-name {
  color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 5%));
  cursor: pointer;
  font-weight: 600;
  transition: color 0.2s ease;

  &:hover {
    color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 15%));
    text-decoration: underline;
  }
}

.text-muted {
  color: hsl(220 9% 72%);
}

.event-info {
  display: flex;
  align-items: center;
  gap: 8px;

  .event-tag {
    padding: 3px 10px;
    border-radius: 8px;
    background-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 10%));
    border: none;
    font-weight: 600;
    font-size: 12px;

    &.abnormal {
      background-color: hsl(0 84% 60% / 0.08);
      color: hsl(0 84% 50%);
    }
  }

  .event-progress {
    color: hsl(160 84% 39%);
    font-weight: 700;
  }

  .event-payment {
    color: hsl(38 92% 50%);
    font-weight: 700;
  }
}

.unit-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;

  .unit-item {
    padding: 3px 10px;
    background: hsl(230 15% 96% / 0.6);
    border-radius: 8px;
    font-size: 12px;
    color: hsl(220 9% 46%);
    font-weight: 500;
  }

  .unit-more {
    color: hsl(220 9% 65%);
    font-size: 12px;
  }
}

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
}

// ========== 网格视图 ==========
.grid-view {
  flex: 1;
  overflow-y: auto;
}

.grid-content {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 20px;
}

.grid-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(18px);
  -webkit-backdrop-filter: saturate(180%) blur(18px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  padding: 24px;
  cursor: pointer;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow:
    0 2px 8px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.40);

  &:hover {
    box-shadow:
      0 12px 40px hsl(0 0% 0% / 0.08),
      inset 0 1px 0 0 hsl(0 0% 100% / 0.40);
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);
    transform: translateY(-3px);
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 14px;
  }

  .card-title {
    font-size: 16px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin-bottom: 14px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    letter-spacing: -0.01em;
  }

  .card-info {
    .info-item {
      display: flex;
      align-items: center;
      gap: 8px;
      color: hsl(220 9% 55%);
      font-size: 13px;
      margin-bottom: 8px;

      .el-icon { color: hsl(220 9% 65%); }
    }
  }

  .card-footer {
    display: flex;
    justify-content: space-between;
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid hsl(220 13% 91% / 0.4);
  }
}

.urgent-tag {
  font-size: 12px;
}

.pagination-container {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

// ========== 暗色模式 ==========
:global(html.dark) {
  .table-container {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .grid-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);

    .card-title { color: hsl(210 40% 98%); }
    .card-info .info-item { color: hsl(218 18% 60%); }
  }
}
</style>
