<!-- 归档项目 — 已归档项目列表 + 取消归档（旧版，新版用ProjectArchiveList） -->
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getArchivedProjectList, unarchiveProject } from '../../api/archive'

const router = useRouter()
const loading = ref(false)
const archivedList = ref([])
const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const searchKeyword = ref('')

const fetchArchivedList = async () => {
  loading.value = true
  try {
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      keyword: searchKeyword.value
    }
    const res = await getArchivedProjectList(params)
    archivedList.value = res.data?.records || []
    pagination.total = res.data?.total || 0
  } catch (error) {
    console.error('获取归档列表失败:', error)
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchArchivedList()
}

const handleReset = () => {
  searchKeyword.value = ''
  pagination.page = 1
  fetchArchivedList()
}

const handlePageChange = (page) => {
  pagination.page = page
  fetchArchivedList()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchArchivedList()
}

const handleViewProject = (project) => {
  router.push({ name: 'ProjectDetail', params: { id: project.projectId } })
}

const handleUnarchive = async (project) => {
  try {
    await ElMessageBox.confirm(
      `确定要取消归档项目"${project.name}"吗？取消归档后可重新进行归档操作。`,
      '提示',
      { type: 'warning' }
    )
    await unarchiveProject(project.projectId)
    ElMessage.success('取消归档成功')
    fetchArchivedList()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('取消归档失败')
    }
  }
}

onMounted(() => {
  fetchArchivedList()
})
</script>

<template>
  <div class="archive-page">
    <div class="page-header">
      <div class="page-title">归档项目</div>
    </div>

    <el-card v-loading="loading">
      <!-- 搜索区 -->
      <div class="search-container">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索项目名称"
          clearable
          class="search-input"
          @keyup.enter="handleSearch"
        />
        <el-button type="primary" @click="handleSearch">搜索</el-button>
        <el-button @click="handleReset">重置</el-button>
      </div>

      <!-- 归档列表 -->
      <el-table :data="archivedList" stripe border style="width: 100%">
        <el-table-column prop="name" label="项目名称" min-width="300" show-overflow-tooltip />
        <el-table-column label="项目进度" width="120">
          <template #default="{ row }">
            <el-progress
              :percentage="row.progress || 0"
              :stroke-width="10"
              :color="row.progress === 100 ? '#10B981' : '#D97706'"
            />
          </template>
        </el-table-column>
        <el-table-column label="勘探进度" width="120">
          <template #default="{ row }">
            <span>{{ row.constructionProgress?.surveyProgress || 0 }}%</span>
          </template>
        </el-table-column>
        <el-table-column label="委托单位" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.entrustingUnit || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="领队" width="100">
          <template #default="{ row }">
            {{ row.teamLeader || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="归档时间" width="160">
          <template #default="{ row }">
            {{ row.archivedTime || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleViewProject(row)">查看</el-button>
            <el-button type="warning" link @click="handleUnarchive(row)">取消归档</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-container">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.archive-page {
  .page-header {
    margin-bottom: 20px;

    .page-title {
      font-size: 24px;
      font-weight: 800;
      color: hsl(224 71% 4%);
      position: relative;
      padding-left: 14px;
      letter-spacing: -0.02em;

      &::before {
        content: '';
        position: absolute;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 24px;
        background: linear-gradient(
          180deg,
          hsl(var(--primary-h) var(--primary-s) var(--primary-l)),
          hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) + 10%))
        );
        border-radius: 2px;
      }
    }
  }

  :deep(.el-card) {
    background: hsl(0 0% 100% / 0.58);
    backdrop-filter: saturate(180%) blur(24px);
    -webkit-backdrop-filter: saturate(180%) blur(24px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    border-radius: 20px;
    box-shadow: var(--shadow-glass), var(--glass-inner-glow);

    .el-card__body {
      padding: 24px;
    }
  }

  .search-container {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    padding: 16px;
    background: hsl(0 0% 100% / 0.40);
    backdrop-filter: saturate(180%) blur(16px);
    -webkit-backdrop-filter: saturate(180%) blur(16px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    border-radius: 16px;
    box-shadow: 0 2px 8px hsl(0 0% 0% / 0.03), var(--glass-inner-glow);

    .search-input {
      width: 300px;
    }
  }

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

  .pagination-container {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
  }
}

// ========== Dark mode ==========
:global(html.dark) {
  .archive-page {
    :deep(.el-card) {
      background: var(--glass-bg);
      border-color: var(--glass-border);
    }

    .page-header .page-title {
      color: hsl(210 40% 98%);
    }

    .search-container {
      background: hsl(230 25% 14% / 0.45);
      border-color: var(--glass-border);
    }
  }
}
</style>