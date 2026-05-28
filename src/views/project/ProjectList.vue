<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import ProjectFilter from './components/ProjectFilter.vue'
import ProjectTable from './components/ProjectTable.vue'
import ProjectAttachmentModal from '../../components/ProjectAttachmentModal.vue'
import ProjectEventModal from '../../components/ProjectEventModal.vue'
import ProjectImportModal from '../../components/ProjectImportModal.vue'
import { getProjectList, getProjectStatistics, getUnitList, getEventTypes, getProjectTypes, deleteProject } from '../../api/project'
import { archiveProject } from '../../api/archive'

const router = useRouter()

// 加载状态
const loading = ref(false)
const tableLoading = ref(false)

// 视图模式
const viewMode = ref('table') // 'table' | 'grid'
const showModeStorage = localStorage.getItem('land_list_show_mode')
if (showModeStorage) {
  viewMode.value = showModeStorage
}

// 筛选条件
const filterParams = reactive({
  keyword: '',
  personnel: '',
  commissionStartTime: null,
  commissionEndTime: null,
  entrustingUnit: '',
  location: [],
  events: [],
  type: null,
  status: 'all'
})

// 分页参数
const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0,
  pages: 0
})

// 项目列表数据
const projectList = ref([])

// 统计相关
const statisticsTotal = ref(0)

// 下拉选项数据
const dropdownOptions = reactive({
  unitArr: [],
  eventArr: [],
  typeArr: [],
  regionArr: []
})

const dropdownLoading = reactive({
  unit: false,
  event: false,
  type: false
})

// 附件管理弹窗
const attachmentModalVisible = ref(false)
const currentProjectId = ref(null)
const currentProjectName = ref('')

// 事件记录弹窗
const eventModalVisible = ref(false)

// 导入弹窗
const importModalVisible = ref(false)

// 获取项目列表
const fetchProjectList = async (showLoading = true) => {
  if (showLoading) {
    tableLoading.value = true
  }

  try {
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      ...buildQueryParams()
    }

    const res = await getProjectList(params)

    projectList.value = res.data.records || []
    pagination.total = res.data.total || 0
    pagination.pages = res.data.pages || 0
    statisticsTotal.value = res.data.total || 0

    // 格式化数据
    projectList.value.forEach(item => {
      item.region = [item.province, item.city, item.district].filter(Boolean)
      item.formatCommissionTime = item.commissionTime ? dayjs(item.commissionTime).format('YYYY/MM/DD') : ''
      item.formatStartTime = item.startTime ? dayjs(item.startTime).format('YYYY/MM/DD') : ''
      item.formatEndTime = item.endTime ? dayjs(item.endTime).format('YYYY/MM/DD') : ''
      item.formatRegion = item.region.join(' ')
    })
  } catch (error) {
    console.error('获取项目列表失败:', error)
    projectList.value = []
  } finally {
    tableLoading.value = false
  }
}

// 构建查询参数
const buildQueryParams = () => {
  const params = {}

  if (filterParams.keyword) {
    params.keyword = filterParams.keyword
  }
  if (filterParams.personnel) {
    params.personnel = filterParams.personnel
  }
  if (filterParams.commissionStartTime) {
    params.commissionStartTime = dayjs(filterParams.commissionStartTime).format('YYYY-MM-DD')
  }
  if (filterParams.commissionEndTime) {
    params.commissionEndTime = dayjs(filterParams.commissionEndTime).format('YYYY-MM-DD')
  }
  if (filterParams.entrustingUnit) {
    params.entrustingUnit = filterParams.entrustingUnit
  }
  if (filterParams.location && filterParams.location.length > 0) {
    params.location = filterParams.location.join(',')
  }
  if (filterParams.type) {
    params.type = filterParams.type
  }
  if (filterParams.status !== 'all') {
    params.status = filterParams.status === 'true' ? 'true' : 'false'
  }

  // 排序参数
  if (sortParams.prop) {
    params.sortField = sortParams.prop
    params.sortOrder = sortParams.order || 'descending'
  }

  return params
}

// 排序状态
const sortParams = reactive({ prop: '', order: '' })

// 获取下拉选项数据
const fetchDropdownOptions = async () => {
  // 获取联络单位列表
  dropdownLoading.unit = true
  try {
    const units = await getUnitList('')
    dropdownOptions.unitArr = units.data || []
  } catch (error) {
    dropdownOptions.unitArr = []
  } finally {
    dropdownLoading.unit = false
  }

  // 获取事件类型
  dropdownLoading.event = true
  try {
    const events = await getEventTypes()
    const rawEvents = events.data || []
    // 后端可能返回 {id, name} 对象数组或纯字符串数组，统一转为字符串
    dropdownOptions.eventArr = rawEvents.map(t => typeof t === 'object' ? t.name : t)
  } catch (error) {
    dropdownOptions.eventArr = []
  } finally {
    dropdownLoading.event = false
  }

  // 获取项目类型
  dropdownLoading.type = true
  try {
    const types = await getProjectTypes()
    dropdownOptions.typeArr = types.data || []
  } catch (error) {
    dropdownOptions.typeArr = []
  } finally {
    dropdownLoading.type = false
  }

  // 区域类型（本地定义）
  dropdownOptions.regionArr = [
    { name: '遗产区' },
    { name: '缓冲区' },
    { name: '建设控制地带' },
    { name: '其他区域' }
  ]
}

// 搜索
const handleSearch = () => {
  pagination.page = 1
  fetchProjectList()
}

// 重置筛选
const handleReset = () => {
  filterParams.keyword = ''
  filterParams.personnel = ''
  filterParams.commissionStartTime = null
  filterParams.commissionEndTime = null
  filterParams.entrustingUnit = ''
  filterParams.location = []
  filterParams.events = []
  filterParams.type = null
  filterParams.status = 'all'
  pagination.page = 1
  fetchProjectList()
}

// 切换视图模式
const handleViewModeChange = (mode) => {
  viewMode.value = mode
  localStorage.setItem('land_list_show_mode', mode)
}

// 切换分页
const handlePageChange = (page) => {
  pagination.page = page
  fetchProjectList()
}

// 切换每页条数
const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchProjectList()
}

// 排序
const handleSortChange = ({ prop, order }) => {
  sortParams.prop = prop || ''
  sortParams.order = order || ''
  fetchProjectList()
}

// 新增项目
const handleCreate = () => {
  router.push({ name: 'ProjectCreate' })
}

// 查看详情
const handleViewDetail = (row) => {
  router.push({ name: 'ProjectDetail', params: { id: row.projectId } })
}

// 编辑项目
const handleEditProject = (row) => {
  router.push({ name: 'ProjectEdit', params: { id: row.projectId } })
}

// 打开附件管理
const handleOpenAttachment = (row) => {
  currentProjectId.value = row.projectId
  currentProjectName.value = row.name
  attachmentModalVisible.value = true
}

// 打开事件记录
const handleOpenEvent = (row) => {
  currentProjectId.value = row.projectId
  currentProjectName.value = row.name
  eventModalVisible.value = true
}

// 关闭附件管理
const handleCloseAttachment = () => {
  attachmentModalVisible.value = false
  currentProjectId.value = null
  currentProjectName.value = ''
}

// 打开导入弹窗
const handleOpenImport = () => {
  importModalVisible.value = true
}

// 导入成功后刷新列表
const handleImportSuccess = () => {
  fetchProjectList()
}

// 导出项目列表
const handleExport = () => {
  window.open('/api/projects/export', '_blank')
}

// 跳转到统计页面
const handleGoStatistics = () => {
  router.push({ name: 'Statistics' })
}

// 归档项目
const handleArchiveProject = async (row) => {
  try {
    const res = await archiveProject(row.projectId)
    if (res.code === 200) {
      ElMessage.success('归档成功')
      fetchProjectList()
    } else {
      // 归档失败，显示具体原因
      ElMessage.warning(res.message || '归档失败')
      // 如果附件不齐全，显示缺失的材料
      if (res.data?.missingMaterials?.length > 0) {
        ElMessage.info(`缺少材料：${res.data.missingMaterials.join('、')}`)
      }
    }
  } catch (error) {
    console.error('归档失败:', error)
    ElMessage.error('归档失败')
  }
}

// 删除项目
const handleDeleteProject = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除项目"${row.name}"吗？删除后无法恢复`,
      '操作提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    const res = await deleteProject(row.projectId)
    if (res.code === 200) {
      ElMessage.success('删除成功')
      fetchProjectList()
    } else {
      ElMessage.error(res.message || '删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      ElMessage.error('删除失败')
    }
  }
}

// 组件初始化
onMounted(async () => {
  loading.value = true
  try {
    await Promise.all([
      fetchProjectList(),
      fetchDropdownOptions()
    ])
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="project-list-page">
    <!-- 页面标题区 -->
    <div class="page-header">
      <div class="page-title">项目列表</div>
      <div class="page-actions">
        <el-button type="primary" @click="handleGoStatistics">
          <el-icon><DataAnalysis /></el-icon>
          统计
        </el-button>
        <el-button type="primary" @click="handleCreate">
          <el-icon><Plus /></el-icon>
          新增
        </el-button>
        <el-button type="success" @click="handleOpenImport">
          <el-icon><Upload /></el-icon>
          导入
        </el-button>
        <el-button-group>
          <el-button
            :type="viewMode === 'grid' ? 'primary' : ''"
            :plain="viewMode !== 'grid'"
            @click="handleViewModeChange('grid')"
          >
            <el-icon><Grid /></el-icon>
          </el-button>
          <el-button
            :type="viewMode === 'table' ? 'primary' : ''"
            :plain="viewMode !== 'table'"
            @click="handleViewModeChange('table')"
          >
            <el-icon><List /></el-icon>
          </el-button>
        </el-button-group>
      </div>
    </div>

    <!-- 筛选区 -->
    <ProjectFilter
      v-model:filterParams="filterParams"
      :dropdownOptions="dropdownOptions"
      :dropdownLoading="dropdownLoading"
      @search="handleSearch"
      @reset="handleReset"
      @export="handleExport"
    />

    <!-- 表格区 -->
    <ProjectTable
      :data="projectList"
      :loading="tableLoading"
      :viewMode="viewMode"
      :pagination="pagination"
      @sort-change="handleSortChange"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @view-detail="handleViewDetail"
      @edit-project="handleEditProject"
      @delete-project="handleDeleteProject"
      @open-event="handleOpenEvent"
      @open-attachment="handleOpenAttachment"
      @archive-project="handleArchiveProject"
    />

    <!-- 事件记录弹窗 -->
    <ProjectEventModal
      v-model:visible="eventModalVisible"
      :projectId="currentProjectId"
      :projectName="currentProjectName"
      @close="eventModalVisible = false"
    />

    <!-- 附件管理弹窗 -->
    <ProjectAttachmentModal
      v-model:visible="attachmentModalVisible"
      :projectId="currentProjectId"
      :projectName="currentProjectName"
      @close="handleCloseAttachment"
    />

    <!-- 导入弹窗 -->
    <ProjectImportModal
      v-model:visible="importModalVisible"
      @import-success="handleImportSuccess"
    />
  </div>
</template>

<style scoped lang="scss">
.project-list-page {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;

  .page-title {
    font-size: 20px;
    font-weight: 700;
    color: #303133;
    position: relative;
    padding-left: 14px;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 4px;
      height: 22px;
      background: linear-gradient(180deg, #2D5B99, #3d7EFF);
      border-radius: 2px;
    }
  }

  .page-actions {
    display: flex;
    gap: 10px;
    align-items: center;
  }
}
</style>
