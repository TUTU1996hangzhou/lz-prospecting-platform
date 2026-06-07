<!-- 归档项目列表 — 已归档项目只读浏览 + 取消归档 -->
<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDictionaryStore } from '@/stores/dictionary'
import { getArchivedProjectList } from '@/api/archive'
import { getPhaseName } from '@/constants/project'

const router = useRouter()
const dictStore = useDictionaryStore()

const loading = ref(false)
const projectList = ref([])
const total = ref(0)

// 筛选条件
const filterParams = reactive({
  keyword: '',
  phase: null,
  city: null
})

// 分页参数
const pagination = reactive({
  page: 1,
  pageSize: 20
})

// 阶段选项（字典驱动）
const phaseOptions = computed(() => dictStore.projectPhases)

// 城市选项（从已加载数据中提取）
const cityOptions = computed(() => {
  const cities = [...new Set(projectList.value.map(p => p.city).filter(Boolean))]
  return cities.sort()
})

// 加载归档项目列表
const fetchArchivedProjects = async () => {
  loading.value = true
  try {
    await dictStore.loadAll()
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      ...filterParams
    }
    // 移除空值参数
    Object.keys(params).forEach(key => {
      if (params[key] === null || params[key] === '' || params[key] === undefined) {
        delete params[key]
      }
    })

    const res = await getArchivedProjectList(params)
    const data = res.data || res
    projectList.value = data.records || data.list || []
    total.value = data.total || projectList.value.length
  } catch (error) {
    console.error('获取归档项目列表失败:', error)
    ElMessage.error('获取归档项目列表失败')
  } finally {
    loading.value = false
  }
}

// 获取阶段颜色
const getPhaseColor = (phaseId) => {
  const phase = dictStore.projectPhases.find(p => p.id === phaseId)
  return phase ? phase.color : '#9ca3af'
}

// 格式化面积
const formatArea = (area) => {
  if (!area) return '-'
  return Number(area).toLocaleString()
}

// 查看项目详情
const handleViewProject = (row) => {
  router.push({ name: 'ProjectDetail', params: { id: row.projectId || row.id } })
}

// 搜索
const handleSearch = () => {
  pagination.page = 1
  fetchArchivedProjects()
}

// 重置筛选
const handleReset = () => {
  filterParams.keyword = ''
  filterParams.phase = null
  filterParams.city = null
  pagination.page = 1
  fetchArchivedProjects()
}

// 分页变化
const handlePageChange = (page) => {
  pagination.page = page
  fetchArchivedProjects()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchArchivedProjects()
}

onMounted(() => {
  fetchArchivedProjects()
})
</script>

<template>
  <div class="archive-list-page">
    <!-- 页面标题栏 -->
    <div class="page-header-bar">
      <div class="header-info">
        <div class="header-icon">
          <el-icon :size="20"><FolderChecked /></el-icon>
        </div>
        <div>
          <h2 class="page-title">归档项目</h2>
          <p class="page-desc">已归档项目查看与管理</p>
        </div>
      </div>
    </div>

    <!-- 筛选区 -->
    <div class="filter-card">
      <el-row :gutter="16" align="middle">
        <el-col :span="8">
          <el-input
            v-model="filterParams.keyword"
            placeholder="搜索项目名称"
            clearable
            prefix-icon="Search"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
        </el-col>
        <el-col :span="5">
          <el-select
            v-model="filterParams.phase"
            placeholder="阶段筛选"
            clearable
            style="width: 100%"
            @change="handleSearch"
          >
            <el-option
              v-for="p in phaseOptions"
              :key="p.id"
              :label="p.name"
              :value="p.id"
            />
          </el-select>
        </el-col>
        <el-col :span="5">
          <el-select
            v-model="filterParams.city"
            placeholder="城市筛选"
            clearable
            style="width: 100%"
            @change="handleSearch"
          >
            <el-option
              v-for="c in cityOptions"
              :key="c"
              :label="c"
              :value="c"
            />
          </el-select>
        </el-col>
        <el-col :span="6">
          <el-button type="primary" @click="handleSearch">
            <el-icon><Search /></el-icon>
            搜索
          </el-button>
          <el-button @click="handleReset">
            <el-icon><Refresh /></el-icon>
            重置
          </el-button>
        </el-col>
      </el-row>
    </div>

    <!-- 项目列表 -->
    <div class="table-card">
      <el-table
        :data="projectList"
        v-loading="loading"
        stripe
        row-key="projectId"
        style="width: 100%"
      >
        <el-table-column
          prop="projectName"
          label="项目名称"
          min-width="240"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            {{ row.projectName || row.name }}
          </template>
        </el-table-column>
        <el-table-column
          prop="entrustingUnit"
          label="委托单位"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            {{ row.entrustingUnit || row.clientName || '-' }}
          </template>
        </el-table-column>
        <el-table-column
          prop="city"
          label="城市"
          width="120"
          align="center"
        >
          <template #default="{ row }">
            {{ row.city || '-' }}
          </template>
        </el-table-column>
        <el-table-column
          label="面积(m²)"
          width="120"
          align="right"
        >
          <template #default="{ row }">
            {{ formatArea(row.area) }}
          </template>
        </el-table-column>
        <el-table-column
          label="当前阶段"
          width="120"
          align="center"
        >
          <template #default="{ row }">
            <el-tag
              size="small"
              :color="getPhaseColor(row.processPhase || 1)"
              style="color: #fff; border: none;"
            >
              {{ getPhaseName(row.processPhase || 1) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          label="归档时间"
          width="170"
          align="center"
        >
          <template #default="{ row }">
            {{ row.archiveTime || row.archivedAt || '-' }}
          </template>
        </el-table-column>
        <el-table-column
          label="操作"
          width="100"
          align="center"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button type="primary" link @click="handleViewProject(row)">
              查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-wrapper" v-if="total > 0">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>

      <!-- 空状态 -->
      <div v-if="!loading && projectList.length === 0" class="empty-state">
        <el-empty description="暂无归档项目" />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.archive-list-page {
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

// ===== 筛选区 =====
.filter-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  padding: 16px 20px;
  margin-bottom: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
}

// ===== 表格区 =====
.table-card {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 16px;
  overflow: hidden;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.45);

  :deep(.el-table) {
    --el-table-bg-color: transparent;
    --el-table-tr-bg-color: transparent;
    --el-table-header-bg-color: hsl(0 0% 0% / 0.02);
  }
}

// ===== 分页 =====
.pagination-wrapper {
  display: flex;
  justify-content: flex-end;
  padding: 16px 20px;
  border-top: 1px solid hsl(220 13% 91% / 0.35);
}

// ===== 空状态 =====
.empty-state {
  padding: 48px 24px;
  text-align: center;
}

// ===== 暗色模式 =====
:global(html.dark) {
  .page-title { color: hsl(210 40% 98%); }
  .page-desc { color: hsl(218 18% 50%); }

  .filter-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .table-card {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);

    :deep(.el-table) {
      --el-table-header-bg-color: hsl(0 0% 100% / 0.03);
    }
  }

  .pagination-wrapper {
    border-top-color: hsl(230 20% 22%);
  }
}
</style>
