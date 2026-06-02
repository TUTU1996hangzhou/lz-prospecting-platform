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

// 表头样式
const headerCellStyle = () => {
  return {
    backgroundColor: '#F5F7FA',
    color: '#303133',
    fontWeight: 600
  }
}

// 行样式
const cellStyle = ({ rowIndex }) => {
  return rowIndex % 2 === 1 ? { backgroundColor: '#FAFAFA' } : {}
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

        <el-table-column prop="entrustingUnit" label="委托单位" min-width="150">
          <template #default="{ row }">
            {{ row.entrustingUnit || '-' }}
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
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  border: 1px solid #E5E7EB;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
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
      background: #F8FAFC !important;
      color: #6B7280;
      font-weight: 600;
      font-size: 13px;
      border-bottom: 1px solid #E5E7EB;
    }

    td {
      border-bottom: 1px solid #F3F4F6;
    }

    .el-table__row:hover > td {
      background: #EFF6FF !important;
    }

    .el-table__cell.gutter {
      background: #fff;
    }
  }
}

.project-name {
  color: #2563EB;
  cursor: pointer;
  font-weight: 500;

  &:hover {
    color: #1D4ED8;
    text-decoration: underline;
  }
}

.text-muted {
  color: #D1D5DB;
}

.event-info {
  display: flex;
  align-items: center;
  gap: 8px;

  .event-tag {
    padding: 2px 8px;
    border-radius: 6px;
    background-color: #EFF6FF;
    color: #2563EB;
    border: none;
    font-weight: 500;

    &.abnormal {
      background-color: #FEF2F2;
      color: #EF4444;
    }
  }

  .event-progress {
    color: #10B981;
    font-weight: 600;
  }

  .event-payment {
    color: #F59E0B;
    font-weight: 600;
  }
}

.unit-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;

  .unit-item {
    padding: 2px 8px;
    background: #F3F4F6;
    border-radius: 6px;
    font-size: 12px;
    color: #4B5563;
  }

  .unit-more {
    color: #9CA3AF;
    font-size: 12px;
  }
}

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
}

// 网格视图
.grid-view {
  flex: 1;
  overflow-y: auto;
}

.grid-content {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.grid-card {
  background: #fff;
  border: 1px solid #E5E7EB;
  border-radius: 12px;
  padding: 20px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
    border-color: #BFDBFE;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .card-title {
    font-size: 16px;
    font-weight: 600;
    color: #111827;
    margin-bottom: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .card-info {
    .info-item {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #6B7280;
      font-size: 13px;
      margin-bottom: 8px;
    }
  }

  .card-footer {
    display: flex;
    justify-content: space-between;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid #F3F4F6;
  }
}

.urgent-tag {
  font-size: 12px;
}

.pagination-container {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
