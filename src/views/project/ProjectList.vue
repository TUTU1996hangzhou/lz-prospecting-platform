<!-- 项目列表 — 多维筛选 + 表格/网格双视图 + 批量操作 + 高级搜索 -->
<script setup>
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import ProjectFilter from './components/ProjectFilter.vue'
import ProjectTable from './components/ProjectTable.vue'
import ProjectAttachmentModal from '../../components/ProjectAttachmentModal.vue'
import ProjectEventModal from '../../components/ProjectEventModal.vue'
import ProjectImportModal from '../../components/ProjectImportModal.vue'
import { getProjectList, getProjectStatistics, getUnitList, getEventTypes, getProjectTypes, deleteProject, batchDeleteProjects, batchArchiveProjects } from '../../api/project'
import { archiveProject } from '../../api/archive'
import { getDictionaryByType } from '../../api/dictionary'
import { PROJECT_PHASES } from '../../constants/project'

const router = useRouter()
const route = useRoute()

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

// ========== 批量选择功能 ==========
// 已选中的项目
const selectedProjects = ref([])

// 是否显示批量操作栏
const showBatchBar = computed(() => selectedProjects.value.length > 0)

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
    ElMessage.error('获取项目列表失败，请刷新重试')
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
  if (filterParams.events && filterParams.events.length > 0) {
    params.events = filterParams.events.join(',')
  }

  // ========== 高级搜索条件参数 ==========
  // 项目类型（多选）
  if (advancedFilter.types && advancedFilter.types.length > 0) {
    params.types = advancedFilter.types.join(',')
  }
  // 所处阶段（多选）
  if (advancedFilter.phases && advancedFilter.phases.length > 0) {
    params.phases = advancedFilter.phases.join(',')
  }
  // 金额范围
  if (advancedFilter.amountStart) {
    params.amountStart = advancedFilter.amountStart
  }
  if (advancedFilter.amountEnd) {
    params.amountEnd = advancedFilter.amountEnd
  }
  // 签订日期范围
  if (advancedFilter.signDateStart) {
    params.signDateStart = dayjs(advancedFilter.signDateStart).format('YYYY-MM-DD')
  }
  if (advancedFilter.signDateEnd) {
    params.signDateEnd = dayjs(advancedFilter.signDateEnd).format('YYYY-MM-DD')
  }
  // 负责人
  if (advancedFilter.leader) {
    params.leader = advancedFilter.leader
  }
  // 项目地点
  if (advancedFilter.location) {
    params.location = advancedFilter.location
  }
  // 项目状态（多选）
  if (advancedFilter.statusMulti && advancedFilter.statusMulti.length > 0) {
    params.statusMulti = advancedFilter.statusMulti.join(',')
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

// 获取下拉选项数据（并行请求优化）
const fetchDropdownOptions = async () => {
  // 区域类型（本地定义，优先设置避免闪烁）
  dropdownOptions.regionArr = [
    { name: '遗产区' },
    { name: '缓冲区' },
    { name: '建设控制地带' },
    { name: '其他区域' }
  ]

  // 并行获取所有下拉选项
  await Promise.all([
    (async () => {
      dropdownLoading.unit = true
      try {
        const units = await getUnitList('')
        dropdownOptions.unitArr = units.data || []
      } catch (error) {
        dropdownOptions.unitArr = []
      } finally {
        dropdownLoading.unit = false
      }
    })(),
    (async () => {
      dropdownLoading.event = true
      try {
        const events = await getEventTypes()
        const rawEvents = events.data || []
        dropdownOptions.eventArr = rawEvents.map(t => typeof t === 'object' ? t.name : t)
      } catch (error) {
        dropdownOptions.eventArr = []
      } finally {
        dropdownLoading.event = false
      }
    })(),
    (async () => {
      dropdownLoading.type = true
      try {
        const types = await getProjectTypes()
        dropdownOptions.typeArr = types.data || []
      } catch (error) {
        dropdownOptions.typeArr = []
      } finally {
        dropdownLoading.type = false
      }
    })()
  ])
}

// 搜索
const handleSearch = () => {
  pagination.page = 1
  fetchProjectList()
}

// 防抖搜索（用于筛选条件自动触发）
const debouncedSearch = useDebounceFn(() => {
  pagination.page = 1
  fetchProjectList()
}, 300)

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
  const a = document.createElement('a')
  a.href = '/api/projects/export'
  a.download = '项目导出.xlsx'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

// 生成全部未归档项目简报
const reportDialogVisible = ref(false)
const reportContent = ref('')
const reportLoading = ref(false)

const handleGenerateReport = async () => {
  reportLoading.value = true
  try {
    // 获取所有未归档项目（默认接口只返回未归档）
    const res = await getProjectList({ page: 1, pageSize: 1000 })
    const projects = res.data.records || []

    if (projects.length === 0) {
      ElMessage.warning('暂无未归档项目')
      reportLoading.value = false
      return
    }

    const phaseNames = {}
    PROJECT_PHASES.forEach(p => { phaseNames[p.id] = p.name })
    const urgencyNames = { 1: '普通', 2: '重要', 3: '紧急' }

    const now = new Date().toLocaleString('zh-CN')
    const lines = [
      `【未归档项目总览简报】`,
      `生成时间：${now}`,
      `未归档项目数：${projects.length} 个`,
      ''
    ]

    projects.forEach((p, idx) => {
      const cp = p.constructionProgress || {}
      const bp = p.businessProgress || {}
      const totalArea = cp.totalArea || p.area || 0
      const exploredArea = cp.exploredArea || 0
      const progress = cp.surveyProgress != null ? cp.surveyProgress : (totalArea > 0 ? Math.min(100, Math.round((exploredArea / totalArea) * 100)) : 0)
      const dailyLogs = cp.dailyLogs || []

      // 联系人
      const contacts = []
      if (p.entrustingContactName || p.entrustingUnit) {
        contacts.push(`委托：${p.entrustingContactName || p.entrustingUnit}${p.entrustingContactPhone ? ' ' + p.entrustingContactPhone : ''}`)
      }
      if (p.localHeritageContactName || p.localHeritageOffice) {
        contacts.push(`文保：${p.localHeritageContactName || p.localHeritageOffice}${p.localHeritageContactPhone ? ' ' + p.localHeritageContactPhone : ''}`)
      }
      if (p.teamLeaderContactName || p.teamLeader) {
        contacts.push(`领队：${p.teamLeaderContactName || p.teamLeader}${p.teamLeaderContactPhone ? ' ' + p.teamLeaderContactPhone : ''}`)
      }

      lines.push(`━━━ ${idx + 1}. ${p.name || '未命名项目'} ━━━`)
      lines.push(`类型：${p.typeName || p.type || '-'}  区域：${p.formatRegion || [p.province, p.city, p.district].filter(Boolean).join(' ') || '-'}`)
      lines.push(`面积：${totalArea}m²  阶段：${phaseNames[p.processPhase] || '-'}  紧急度：${urgencyNames[p.urgency] || '普通'}`)
      if (contacts.length > 0) lines.push(contacts.join('  |  '))
      lines.push(`勘探进度：${progress}%（${exploredArea}/${totalArea}m²）  日志：${dailyLogs.length}条`)
      // 关键时间节点
      const times = []
      if (p.projectDispatchTime) times.push(`项目下发：${p.projectDispatchTime}`)
      if (p.commissionTime) times.push(`委托时间：${p.commissionTime}`)
      if (p.contractSignTime) times.push(`合同签订：${p.contractSignTime}`)
      if (p.surveyStartTime) times.push(`踏勘开始：${p.surveyStartTime}`)
      if (p.constructionStartTime) times.push(`进场勘探：${p.constructionStartTime}`)
      if (p.reportSubmitTime) times.push(`报告提交：${p.reportSubmitTime}`)
      if (p.projectCompletionTime) times.push(`项目完工：${p.projectCompletionTime}`)
      if (p.projectAcceptanceTime) times.push(`项目验收：${p.projectAcceptanceTime}`)
      if (p.approvalTime) times.push(`审批完成：${p.approvalTime}`)
      if (p.invoiceTime) times.push(`开票时间：${p.invoiceTime}`)
      if (p.archiveTime) times.push(`归档时间：${p.archiveTime}`)
      if (times.length > 0) lines.push(times.join('  |  '))
      if (p.remark) lines.push(`备注：${p.remark}`)
      lines.push('')
    })

    reportContent.value = lines.join('\n')
    reportDialogVisible.value = true
  } catch (error) {
    console.error('生成简报失败:', error)
    ElMessage.error('生成简报失败')
  } finally {
    reportLoading.value = false
  }
}

const copyReport = async () => {
  try {
    await navigator.clipboard.writeText(reportContent.value)
    ElMessage.success('简报已复制到剪贴板')
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = reportContent.value
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('简报已复制到剪贴板')
  }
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
      `确定要删除项目"${row.name || row.projectName}"吗？删除后将移至回收站，可在回收站恢复。`,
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

// ========== 批量选择处理 ==========
// 选择变更处理
const handleSelectionChange = (selection) => {
  selectedProjects.value = selection
}

// 全选当前页
const handleSelectAll = () => {
  selectedProjects.value = filteredProjects.value.slice()
}

// 取消全选
const handleDeselectAll = () => {
  selectedProjects.value = []
}

// 批量删除
const handleBatchDelete = async () => {
  const count = selectedProjects.value.length
  if (count === 0) return

  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${count} 个项目吗？删除后将移至回收站。`,
      '批量删除确认',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    const projectIds = selectedProjects.value.map(p => p.projectId)
    const res = await batchDeleteProjects(projectIds)
    if (res.code === 200) {
      ElMessage.success(res.message || '批量删除成功')
      selectedProjects.value = []
      fetchProjectList()
    } else {
      ElMessage.error(res.message || '批量删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('批量删除失败:', error)
      ElMessage.error('批量删除失败')
    }
  }
}

// 批量归档
const handleBatchArchive = async () => {
  const count = selectedProjects.value.length
  if (count === 0) return

  try {
    await ElMessageBox.confirm(
      `确定要归档选中的 ${count} 个项目吗？`,
      '批量归档确认',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'info'
      }
    )

    const projectIds = selectedProjects.value.map(p => p.projectId)
    const res = await batchArchiveProjects(projectIds)
    if (res.code === 200) {
      ElMessage.success(res.message || '批量归档成功')
      selectedProjects.value = []
      fetchProjectList()
    } else {
      ElMessage.error(res.message || '批量归档失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      console.error('批量归档失败:', error)
      ElMessage.error('批量归档失败')
    }
  }
}

// 批量导出
const handleBatchExport = () => {
  if (selectedProjects.value.length === 0) {
    ElMessage.warning('请先选择要导出的项目')
    return
  }

  // 创建导出的数据内容
  const exportData = selectedProjects.value.map(p => ({
    name: p.name,
    type: p.typeName || p.type,
    entrustedUnit: p.entrustingUnit,
    teamLeader: p.teamLeaderContactName || p.teamLeader,
    area: p.area,
    region: p.formatRegion,
    processPhase: p.processPhase,
    status: p.status ? '正常' : '异常'
  }))

  // 创建并下载 CSV（转义特殊字符防注入）
  const escCSV = (v) => {
    const s = String(v || '')
    // 防 Excel 公式注入：以 = + - @ 开头的加单引号
    const escaped = /^[=+\-@]/.test(s) ? `'${s}` : s
    // 含逗号/引号/换行的用双引号包裹
    return /[,"\n]/.test(escaped) ? `"${escaped.replace(/"/g, '""')}"` : escaped
  }
  const headers = ['项目名称', '项目类型', '负责人', '面积(m²)', '区域', '阶段', '状态']
  const rows = exportData.map(row => [row.name, row.type, row.entrustedUnit, row.teamLeader, row.area, row.region, row.processPhase, row.status].map(escCSV))
  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')

  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `项目导出_${dayjs().format('YYYYMMDD_HHmmss')}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  ElMessage.success(`成功导出 ${exportData.length} 个项目`)
}

// ========== 高级搜索功能 ==========
// 高级搜索面板显示状态
const showAdvancedSearch = ref(false)

// 高级搜索条件
const advancedFilter = reactive({
  types: [],             // 项目类型（多选）
  phases: [],           // 所处阶段（多选）
  amountStart: null,      // 金额范围起始
  amountEnd: null,       // 金额范围结束
  signDateStart: null,    // 签订日期开始
  signDateEnd: null,     // 签订日期结束
  leader: '',           // 负责人
  location: '',         // 项目地点
  statusMulti: []       // 项目状态（从字典加载）
})
const projectStatusOptions = ref([])

// 显示的高级搜索条件标签
const activeFilters = computed(() => {
  const tags = []

  if (advancedFilter.types && advancedFilter.types.length > 0) {
    const typeNames = dropdownOptions.typeArr.filter(t => advancedFilter.types.includes(t.id)).map(t => t.name)
    if (typeNames.length > 0) {
      tags.push({ key: 'types', label: '项目类型', value: advancedFilter.types, display: typeNames.join('、') })
    }
  }

  if (advancedFilter.phases && advancedFilter.phases.length > 0) {
    const phaseNames = PROJECT_PHASES.filter(p => advancedFilter.phases.includes(p.id)).map(p => p.name)
    if (phaseNames.length > 0) {
      tags.push({ key: 'phases', label: '所处阶段', value: advancedFilter.phases, display: phaseNames.join('、') })
    }
  }

  if (advancedFilter.amountStart || advancedFilter.amountEnd) {
    const range = [advancedFilter.amountStart || '0', advancedFilter.amountEnd || '无限制'].join(' - ')
    tags.push({ key: 'amount', label: '金额范围', value: 'amount', display: range + '万元' })
  }

  if (advancedFilter.signDateStart || advancedFilter.signDateEnd) {
    const range = [advancedFilter.signDateStart || '开始', advancedFilter.signDateEnd || '结束'].join(' 至 ')
    tags.push({ key: 'signDate', label: '签订日期', value: 'signDate', display: range })
  }

  if (advancedFilter.leader) {
    tags.push({ key: 'leader', label: '负责人', value: advancedFilter.leader, display: advancedFilter.leader })
  }

  if (advancedFilter.location) {
    tags.push({ key: 'location', label: '项目地点', value: advancedFilter.location, display: advancedFilter.location })
  }

  if (advancedFilter.statusMulti && advancedFilter.statusMulti.length > 0) {
    const statusMap = { 'normal': '进行中', 'completed': '已完成', 'archived': '已归档' }
    const statusNames = advancedFilter.statusMulti.map(s => statusMap[s]).filter(Boolean)
    if (statusNames.length > 0) {
      tags.push({ key: 'statusMulti', label: '项目状态', value: advancedFilter.statusMulti, display: statusNames.join('、') })
    }
  }

  return tags
})

// 是否有激活的高级搜索条件
const hasAdvancedFilters = computed(() => activeFilters.value.length > 0)

// 移除单个搜索条件标签
const removeFilterTag = (tag) => {
  if (tag.key === 'types') {
    advancedFilter.types = []
  } else if (tag.key === 'phases') {
    advancedFilter.phases = []
  } else if (tag.key === 'entrustingUnit') {
    advancedFilter.entrustingUnit = ''
  } else if (tag.key === 'amount') {
    advancedFilter.amountStart = null
    advancedFilter.amountEnd = null
  } else if (tag.key === 'signDate') {
    advancedFilter.signDateStart = null
    advancedFilter.signDateEnd = null
  } else if (tag.key === 'leader') {
    advancedFilter.leader = ''
  } else if (tag.key === 'location') {
    advancedFilter.location = ''
  } else if (tag.key === 'statusMulti') {
    advancedFilter.statusMulti = []
  }

  // 刷新列表
  fetchProjectList()
}

// 清除所有高级搜索条件
const clearAdvancedFilters = () => {
  advancedFilter.types = []
  advancedFilter.phases = []
  advancedFilter.entrustingUnit = ''
  advancedFilter.amountStart = null
  advancedFilter.amountEnd = null
  advancedFilter.signDateStart = null
  advancedFilter.signDateEnd = null
  advancedFilter.leader = ''
  advancedFilter.location = ''
  advancedFilter.statusMulti = []

  // 刷新列表
  fetchProjectList()
}

// 切换高级搜索面板
const toggleAdvancedSearch = () => {
  showAdvancedSearch.value = !showAdvancedSearch.value
}

// 应用高级搜索
const applyAdvancedSearch = () => {
  pagination.page = 1
  fetchProjectList()
}

// 组件初始化
const fetchProjectStatus = async () => {
  try {
    const res = await getDictionaryByType('项目状态')
    projectStatusOptions.value = (res.data || []).map(i => ({ label: i.label, value: i.value }))
  } catch (e) {}
}

onMounted(async () => {
  loading.value = true
  try {
    await Promise.all([
      fetchProjectList(),
      fetchDropdownOptions(),
      fetchProjectStatus()
    ])
  } finally {
    loading.value = false
  }
})

// 监听筛选参数变化，自动触发搜索（防抖）
watch(filterParams, () => {
  debouncedSearch()
}, { deep: true })

// 监听路由变化，刷新数据
watch(() => route.path, async (newPath) => {
  if (newPath === '/project-list') {
    await fetchProjectList()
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
        <el-button type="warning" :loading="reportLoading" @click="handleGenerateReport">
          <el-icon><Document /></el-icon>
          生成简报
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
        <el-button @click="toggleAdvancedSearch" :type="showAdvancedSearch ? 'info' : 'default'">
          <el-icon><Filter /></el-icon>
          高级搜索
        </el-button>
      </div>
    </div>

    <!-- 批量操作工具栏 -->
    <div v-if="showBatchBar" class="batch-toolbar">
      <div class="batch-info">
        <el-icon><Check /></el-icon>
        已选择 <span class="selected-count">{{ selectedProjects.length }}</span> 项
        <el-button type="primary" link @click="handleDeselectAll">取消全选</el-button>
      </div>
      <div class="batch-actions">
        <el-button type="danger" @click="handleBatchDelete">
          <el-icon><Delete /></el-icon>
          批量删除
        </el-button>
        <el-button type="info" @click="handleBatchArchive">
          <el-icon><FolderChecked /></el-icon>
          批量归档
        </el-button>
        <el-button type="success" @click="handleBatchExport">
          <el-icon><Download /></el-icon>
          批量导出
        </el-button>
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

    <!-- 高级搜索条件标签 -->
    <div v-if="hasAdvancedFilters" class="active-filters">
      <div class="filter-tags">
        <el-tag
          v-for="tag in activeFilters"
          :key="tag.key"
          closable
          @close="removeFilterTag(tag)"
          type="info"
          effect="light"
          class="filter-tag"
        >
          {{ tag.label }}: {{ tag.display }}
        </el-tag>
      </div>
      <el-button type="primary" link @click="clearAdvancedFilters">清除所有</el-button>
    </div>

    <!-- 高级搜索面板 -->
    <el-collapse-transition>
      <div v-if="showAdvancedSearch" class="advanced-search-panel">
        <el-form :inline="true" :model="advancedFilter" class="advanced-form">
          <el-form-item label="项目类型">
            <el-select v-model="advancedFilter.types" multiple collapse-tags collapse-tags-tooltip clearable placeholder="请选择项目类型" style="width: 200px;">
              <el-option v-for="type in dropdownOptions.typeArr" :key="type.id" :label="type.name" :value="type.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="所处阶段">
            <el-select v-model="advancedFilter.phases" multiple collapse-tags collapse-tags-tooltip clearable placeholder="请选择阶段" style="width: 200px;">
              <el-option v-for="phase in PROJECT_PHASES" :key="phase.id" :label="phase.name" :value="phase.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="项目金额">
            <el-input-number v-model="advancedFilter.amountStart" :min="0" placeholder="起始" controls-position="right" style="width: 120px;" />
            <span class="range-separator">-</span>
            <el-input-number v-model="advancedFilter.amountEnd" :min="0" placeholder="结束" controls-position="right" style="width: 120px;" />
          </el-form-item>
          <el-form-item label="签订日期">
            <el-date-picker v-model="advancedFilter.signDateStart" type="date" placeholder="开始日期" format="YYYY/MM/DD" value-format="YYYY-MM-DD" style="width: 150px;" />
            <span class="range-separator">-</span>
            <el-date-picker v-model="advancedFilter.signDateEnd" type="date" placeholder="结束日期" format="YYYY/MM/DD" value-format="YYYY-MM-DD" style="width: 150px;" />
          </el-form-item>
          <el-form-item label="负责人">
            <el-input v-model="advancedFilter.leader" placeholder="请输入负责人" clearable style="width: 150px;" />
          </el-form-item>
          <el-form-item label="项目地点">
            <el-input v-model="advancedFilter.location" placeholder="请输入项目地点" clearable style="width: 150px;" />
          </el-form-item>
          <el-form-item label="项目状态">
            <el-select v-model="advancedFilter.statusMulti" multiple collapse-tags collapse-tags-tooltip clearable placeholder="请选择状态" style="width: 200px;">
              <el-option v-for="s in projectStatusOptions" :key="s.value" :label="s.label" :value="s.value" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="applyAdvancedSearch">应用筛选</el-button>
            <el-button @click="clearAdvancedFilters">重置</el-button>
          </el-form-item>
        </el-form>
      </div>
    </el-collapse-transition>

    <!-- 表格区 -->
    <ProjectTable
      :data="projectList"
      :loading="tableLoading"
      :viewMode="viewMode"
      :pagination="pagination"
      :selection="true"
      @sort-change="handleSortChange"
      @page-change="handlePageChange"
      @size-change="handleSizeChange"
      @selection-change="handleSelectionChange"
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

    <!-- 项目简报弹窗 -->
    <el-dialog v-model="reportDialogVisible" title="未归档项目总览简报" width="700px">
      <pre style="white-space: pre-wrap; word-break: break-all; font-family: inherit; font-size: 14px; line-height: 1.8; max-height: 60vh; overflow-y: auto; padding: 16px; background: #f5f7fa; border-radius: 8px;">{{ reportContent }}</pre>
      <template #footer>
        <el-button @click="reportDialogVisible = false">关闭</el-button>
        <el-button type="primary" @click="copyReport">复制简报</el-button>
      </template>
    </el-dialog>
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
  margin-bottom: 24px;

  .page-title {
    font-size: 24px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    letter-spacing: -0.03em;
    line-height: 1.2;
  }

  .page-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
}

// 批量操作工具栏 — 毛玻璃
.batch-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
  backdrop-filter: saturate(180%) blur(16px);
  -webkit-backdrop-filter: saturate(180%) blur(16px);
  border: 1px solid hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
  border-radius: 16px;
  padding: 14px 24px;
  margin-bottom: 20px;
  box-shadow:
    0 2px 8px hsl(0 0% 0% / 0.03),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.30);

  .batch-info {
    display: flex;
    align-items: center;
    gap: 8px;
    color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 5%));
    font-size: 14px;
    font-weight: 600;

    .selected-count {
      font-weight: 800;
      font-size: 17px;
    }
  }

  .batch-actions {
    display: flex;
    gap: 10px;
  }
}

// 活跃的筛选条件标签
.active-filters {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: hsl(0 0% 100% / 0.40);
  backdrop-filter: saturate(180%) blur(16px);
  -webkit-backdrop-filter: saturate(180%) blur(16px);
  border: 1px solid hsl(0 0% 100% / 0.45);
  border-radius: 16px;
  padding: 14px 24px;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 12px;
  box-shadow:
    0 2px 8px hsl(0 0% 0% / 0.03),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.30);

  .filter-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;

    .filter-tag {
      padding: 6px 14px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 10px;
    }
  }
}

// 高级搜索面板 — 毛玻璃
.advanced-search-panel {
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 20px;
  padding: 24px;
  margin-bottom: 20px;
  box-shadow:
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.40);

  .advanced-form {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;

    :deep(.el-form-item) {
      margin-bottom: 0;
    }

    :deep(.el-form-item__label) {
      color: hsl(220 9% 55%);
      font-weight: 600;
    }

    .range-separator {
      padding: 0 8px;
      color: hsl(220 9% 72%);
    }
  }
}

// 暗色模式
:global(html.dark) {
  .batch-toolbar {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.18);
  }

  .active-filters {
    background: hsl(230 25% 14% / 0.50);
    border-color: hsl(0 0% 100% / 0.06);
  }

  .advanced-search-panel {
    background: hsl(230 25% 14% / 0.55);
    border-color: hsl(0 0% 100% / 0.06);
  }
}
</style>
