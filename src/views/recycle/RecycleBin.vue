<!-- 回收站 — 软删除项目列表 + 恢复/永久删除（仅管理员可见） -->
<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getDeletedProjects, restoreProject, permanentDeleteProject } from '../../api/project'

const loading = ref(false)
const deletedProjects = ref([])
const searchKeyword = ref('')

// 加载已删除项目
const loadDeletedProjects = async () => {
  loading.value = true
  try {
    const res = await getDeletedProjects()
    if (res.code === 200) {
      deletedProjects.value = res.data || []
    }
  } catch (error) {
    console.error('获取已删除项目失败', error)
  } finally {
    loading.value = false
  }
}

// 搜索过滤
const filteredProjects = computed(() => {
  if (!searchKeyword.value) return deletedProjects.value
  const keyword = searchKeyword.value.toLowerCase()
  return deletedProjects.value.filter(p =>
    (p.name || '').toLowerCase().includes(keyword) ||
    (p.contract_no || '').toLowerCase().includes(keyword) ||
    (p.project_name || '').toLowerCase().includes(keyword)
  )
})

// 恢复项目
const handleRestore = async (project) => {
  try {
    await ElMessageBox.confirm(
      `确定要恢复项目 "${project.name || project.project_name}" 吗？它将重新出现在项目列表中。`,
      '确认恢复',
      { confirmButtonText: '恢复', cancelButtonText: '取消', type: 'info' }
    )
    const res = await restoreProject(project.id)
    if (res.code === 200) {
      ElMessage.success('项目已恢复')
      await loadDeletedProjects()
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('恢复失败')
    }
  }
}

// 永久删除
const handlePermanentDelete = async (project) => {
  try {
    await ElMessageBox.confirm(
      `警告：这将永久删除项目 "${project.name || project.project_name}" 及其所有附件和事件记录，此操作无法撤销！`,
      '永久删除',
      { confirmButtonText: '永久删除', cancelButtonText: '取消', type: 'error' }
    )
    const res = await permanentDeleteProject(project.id)
    if (res.code === 200) {
      ElMessage.success('项目已永久删除')
      await loadDeletedProjects()
    }
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败')
    }
  }
}

// 格式化日期
const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

onMounted(() => {
  loadDeletedProjects()
})
</script>

<template>
  <div class="recycle-bin">
    <!-- 页面头部 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><Delete /></el-icon>
        </div>
        <div>
          <h2 class="page-title">回收站</h2>
          <p class="page-desc">管理已删除的项目，可恢复或永久删除</p>
        </div>
      </div>
      <div class="header-actions">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索已删除项目..."
          clearable
          class="search-input"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
      </div>
    </div>

    <!-- 内容区 -->
    <div class="content-card" v-loading="loading">
      <!-- 空状态 -->
      <div v-if="!loading && filteredProjects.length === 0" class="empty-state">
        <div class="empty-icon">
          <el-icon :size="48"><Delete /></el-icon>
        </div>
        <p class="empty-text">{{ searchKeyword ? '没有匹配的已删除项目' : '回收站是空的' }}</p>
        <p class="empty-hint" v-if="!searchKeyword">删除的项目会出现在这里</p>
      </div>

      <!-- 表格 -->
      <el-table
        v-else
        :data="filteredProjects"
        style="width: 100%"
        :header-cell-style="{ background: '#F8FAFC', color: '#475569', fontWeight: 600, fontSize: '13px' }"
        :row-style="{ cursor: 'default' }"
      >
        <el-table-column label="项目名称" min-width="200">
          <template #default="{ row }">
            <div class="project-name-cell">
              <el-icon class="name-icon"><Document /></el-icon>
              <span class="name-text">{{ row.name || row.project_name || '未命名项目' }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="合同编号" width="160">
          <template #default="{ row }">
            <span class="mono-text">{{ row.contract_no || '-' }}</span>
          </template>
        </el-table-column>

        <el-table-column label="项目类型" width="140">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.type || row.project_type || '-' }}</el-tag>
          </template>
        </el-table-column>

        <el-table-column label="删除时间" width="180">
          <template #default="{ row }">
            <span class="time-text">{{ formatDate(row.deleted_at) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <div class="action-buttons">
              <el-tooltip content="恢复项目" placement="top">
                <el-button
                  type="primary"
                  link
                  @click="handleRestore(row)"
                >
                  <el-icon><RefreshLeft /></el-icon>
                  恢复
                </el-button>
              </el-tooltip>
              <el-tooltip content="永久删除" placement="top">
                <el-button
                  type="danger"
                  link
                  @click="handlePermanentDelete(row)"
                >
                  <el-icon><Delete /></el-icon>
                  删除
                </el-button>
              </el-tooltip>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 底部警告 -->
    <div class="warning-bar">
      <el-icon><WarningFilled /></el-icon>
      <span>提示：回收站中的项目仅被标记为删除状态。点击"永久删除"将从数据库中彻底移除数据且无法恢复。</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.recycle-bin {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.page-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  gap: 16px;
  flex-wrap: wrap;
  padding: 20px 24px;
  background: hsl(0 0% 100% / 0.58);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.50);
  border-radius: 20px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);

  .header-info {
    display: flex;
    align-items: center;
    gap: 12px;

    .header-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: hsl(var(--danger-h) var(--danger-s) var(--danger-l) / 0.10);
      color: hsl(var(--danger-h) var(--danger-s) var(--danger-l));
      display: flex;
      align-items: center;
      justify-content: center;
    }
  }

  .page-title {
    font-size: 24px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    margin: 0;
    letter-spacing: -0.02em;
  }

  .page-desc {
    font-size: 13px;
    color: hsl(220 9% 46%);
    margin: 2px 0 0;
  }

  .search-input {
    width: 280px;

    :deep(.el-input__wrapper) {
      border-radius: 12px;
      background: hsl(0 0% 100% / 0.40);
      border: 1px solid hsl(0 0% 100% / 0.50);
    }
  }
}

.content-card {
  background: hsl(0 0% 100% / 0.58);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.50);
  border-radius: 20px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  overflow: hidden;
  min-height: 200px;
  padding: 8px 0;

  :deep(.el-table) {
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

.project-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;

  .name-icon {
    color: hsl(220 9% 65%);
    font-size: 16px;
  }

  .name-text {
    font-weight: 600;
    color: hsl(224 71% 4%);
  }
}

.mono-text {
  font-family: 'SF Mono', 'Consolas', monospace;
  font-size: 13px;
  color: hsl(220 9% 46%);
}

.time-text {
  font-size: 13px;
  color: hsl(220 9% 46%);
}

.action-buttons {
  display: flex;
  gap: 4px;

  .el-button {
    padding: 4px 8px;
    border-radius: 8px;

    .el-icon {
      margin-right: 2px;
    }
  }
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 20px;

  .empty-icon {
    width: 80px;
    height: 80px;
    border-radius: 20px;
    background: hsl(0 0% 100% / 0.40);
    border: 2px dashed hsl(220 13% 91% / 0.60);
    display: flex;
    align-items: center;
    justify-content: center;
    color: hsl(220 9% 80%);
    margin-bottom: 16px;
  }

  .empty-text {
    font-size: 15px;
    font-weight: 600;
    color: hsl(220 9% 46%);
    margin: 0;
  }

  .empty-hint {
    font-size: 13px;
    color: hsl(220 9% 65%);
    margin: 4px 0 0;
  }
}

.warning-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 12px 16px;
  background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.08);
  backdrop-filter: saturate(180%) blur(12px);
  -webkit-backdrop-filter: saturate(180%) blur(12px);
  border: 1px solid hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.20);
  border-radius: 16px;
  color: hsl(var(--warning-h) calc(var(--warning-s) - 10%) calc(var(--warning-l) - 20%));
  font-size: 13px;
  box-shadow: 0 2px 8px hsl(0 0% 0% / 0.03);

  .el-icon {
    color: hsl(var(--warning-h) var(--warning-s) var(--warning-l));
    font-size: 16px;
    flex-shrink: 0;
  }
}

// ========== Dark mode ==========
:global(html.dark) {
  .page-header-bar {
    background: var(--glass-bg);
    border-color: var(--glass-border);

    .page-title { color: hsl(210 40% 98%); }
    .page-desc { color: hsl(218 18% 58%); }
  }

  .content-card {
    background: var(--glass-bg);
    border-color: var(--glass-border);
  }

  .project-name-cell .name-text {
    color: hsl(210 40% 98%);
  }

  .warning-bar {
    background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.12);
    border-color: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.25);
  }

  .empty-state {
    .empty-icon {
      background: hsl(230 25% 14% / 0.45);
      border-color: hsl(230 20% 25%);
    }

    .empty-text { color: hsl(218 18% 58%); }
    .empty-hint { color: hsl(218 18% 45%); }
  }
}
</style>
