<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProjectDetail, updateProject } from '../../api/project'
import ProjectEventModal from '../../components/ProjectEventModal.vue'
import ProjectAttachmentModal from '../../components/ProjectAttachmentModal.vue'

const route = useRoute()
const router = useRouter()

const projectId = route.params.id
const loading = ref(false)
const projectData = ref(null)

// 内嵌编辑模式
const isEditing = ref(false)
const editFormData = ref({})
const saving = ref(false)

// 事件记录弹窗
const eventModalVisible = ref(false)

// 附件管理弹窗
const attachmentModalVisible = ref(false)

// 每日勘探记录弹窗
const dailyLogVisible = ref(false)
const dailyLogForm = ref({
  remark: '',
  images: []
})
const dailyLogEntries = ref([
  { date: new Date().toISOString().split('T')[0], area: null }
])
const uploadLoading = ref(false)
const previewImageVisible = ref(false)
const previewImageList = ref([])

// 项目类型颜色映射
const typeColorMap = {
  'PROSPECTING': { bgc: '#ffb415', borderColor: '#ab7607', text: '考古勘探项目' }
}

// 获取项目类型样式
const getTypeStyle = (type) => {
  const style = typeColorMap[type] || { bgc: '#909399', borderColor: '#606266', text: type }
  return {
    backgroundColor: style.bgc,
    borderColor: style.borderColor
  }
}

const getTypeText = (type) => {
  return typeColorMap[type]?.text || type
}

// 获取项目详情
const fetchProjectDetail = async () => {
  loading.value = true
  try {
    const res = await getProjectDetail(projectId)
    if (res.data) {
      projectData.value = res.data
    }
  } catch (error) {
    console.error('获取项目详情失败:', error)
    ElMessage.error('获取项目详情失败')
  } finally {
    loading.value = false
  }
}

// 返回列表
const handleBack = () => {
  router.push({ name: 'ProjectList' })
}

// 编辑项目
const handleEdit = () => {
  editFormData.value = JSON.parse(JSON.stringify(projectData.value))
  // 确保嵌套对象存在
  if (!editFormData.value.businessProgress) {
    editFormData.value.businessProgress = { totalAmount: null, receivedAmount: null, paymentProgress: null, businessOwner: '', expectedPaymentDate: '' }
  }
  if (!editFormData.value.constructionProgress) {
    editFormData.value.constructionProgress = { surveyProgress: null, currentPhase: '', siteStatus: '', estimatedCompletion: '' }
  }
  // 确保阶段时间字段存在
  if (!editFormData.value.contractSignTime) editFormData.value.contractSignTime = null
  if (!editFormData.value.surveyStartTime) editFormData.value.surveyStartTime = null
  if (!editFormData.value.constructionStartTime) editFormData.value.constructionStartTime = null
  if (!editFormData.value.reportSubmitTime) editFormData.value.reportSubmitTime = null
  if (!editFormData.value.archiveTime) editFormData.value.archiveTime = null
  isEditing.value = true
}

// 取消编辑
const handleCancelEdit = () => {
  isEditing.value = false
  editFormData.value = {}
}

// 保存编辑
const handleSaveEdit = async () => {
  saving.value = true
  try {
    await updateProject(projectId, editFormData.value)
    ElMessage.success('保存成功')
    isEditing.value = false
    fetchProjectDetail()
  } catch (error) {
    console.error('保存失败:', error)
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}

// 打开事件记录
const handleOpenEvent = () => {
  eventModalVisible.value = true
}

// 打开附件管理
const handleOpenAttachment = () => {
  attachmentModalVisible.value = true
}

// 打开每日勘探记录弹窗
const handleOpenDailyLog = () => {
  dailyLogForm.value = {
    remark: '',
    images: []
  }
  dailyLogEntries.value = [
    { date: new Date().toISOString().split('T')[0], area: null }
  ]
  dailyLogVisible.value = true
}

// 添加一条勘探记录行
const addDailyLogEntry = () => {
  dailyLogEntries.value.push({ date: '', area: null })
}

// 删除一条勘探记录行
const removeDailyLogEntry = (index) => {
  dailyLogEntries.value.splice(index, 1)
}

// 图片上传
const handleImageUpload = (file) => {
  const isImage = file.raw.type.startsWith('image/')
  const isLt5M = file.raw.size / 1024 / 1024 < 5

  if (!isImage) {
    ElMessage.error('只能上传图片文件')
    return false
  }
  if (!isLt5M) {
    ElMessage.error('图片大小不能超过 5MB')
    return false
  }

  // 模拟上传，返回本地URL
  const url = URL.createObjectURL(file.raw)
  dailyLogForm.value.images.push({
    name: file.raw.name,
    url: url
  })
  return false
}

// 删除图片
const handleRemoveImage = (index) => {
  dailyLogForm.value.images.splice(index, 1)
}

// 预览图片
const handlePreviewImages = (images) => {
  if (images && images.length > 0) {
    previewImageList.value = images.map(img => img.url)
    previewImageVisible.value = true
  }
}

// 获取有图片的日志
const hasImages = (log) => {
  return log.images && log.images.length > 0
}

// 提交每日勘探记录
const handleSubmitDailyLog = async () => {
  // 校验所有条目
  const validEntries = dailyLogEntries.value.filter(e => e.date && e.area)
  if (validEntries.length === 0) {
    ElMessage.warning('请至少填写一条日期和勘探面积')
    return
  }

  const cp = projectData.value.constructionProgress
  const totalArea = cp?.totalArea || projectData.value.area
  const currentExplored = cp?.exploredArea || 0

  // 计算本次录入的总面积
  const totalEntryArea = validEntries.reduce((sum, e) => sum + e.area, 0)
  const newExplored = currentExplored + totalEntryArea
  const newProgress = Math.min(100, Math.round((newExplored / totalArea) * 100))

  // 更新每日日志
  const dailyLogs = cp?.dailyLogs || []
  const entryImages = [...dailyLogForm.value.images]
  validEntries.forEach(entry => {
    dailyLogs.push({
      date: entry.date,
      area: entry.area,
      remark: dailyLogForm.value.remark,
      operator: '当前用户',
      images: entryImages
    })
  })

  try {
    await updateProject(projectId, {
      constructionProgress: {
        ...cp,
        exploredArea: newExplored,
        surveyProgress: newProgress,
        totalArea: totalArea,
        dailyLogs: dailyLogs
      }
    })
    ElMessage.success(`已添加 ${validEntries.length} 条勘探记录`)
    dailyLogVisible.value = false
    fetchProjectDetail()
  } catch (error) {
    ElMessage.error('添加失败')
  }
}

// 格式化日期
const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return dateStr.substring(0, 10)
}

// 计算当前进度百分比
const currentProgress = computed(() => {
  if (!projectData.value?.constructionProgress) return 0
  const cp = projectData.value.constructionProgress
  if (cp.surveyProgress) return cp.surveyProgress
  const total = cp.totalArea || projectData.value.area || 1
  const explored = cp.exploredArea || 0
  return Math.min(100, Math.round((explored / total) * 100))
})

onMounted(() => {
  fetchProjectDetail()
})

// 流程阶段配置 - 使用ref保持响应性
const phases = ref([
  {
    id: 1,
    name: '合同签订',
    color: '#2D5B99',
    tasks: [
      { id: '1-1', name: '项目资料交接核查', completed: false },
      { id: '1-2', name: '合同编制与法务审核', completed: false },
      { id: '1-3', name: '合同签订', completed: false },
      { id: '1-4', name: '合同寄送', completed: false }
    ]
  },
  {
    id: 2,
    name: '现场踏勘',
    color: '#3A7D44',
    tasks: [
      { id: '2-1', name: '资料准备', completed: false },
      { id: '2-2', name: '踏勘时间对接', completed: false },
      { id: '2-3', name: '现场踏勘作业', completed: false },
      { id: '2-4', name: '平台填报与进场确认', completed: false }
    ]
  },
  {
    id: 3,
    name: '进场勘探',
    color: '#D97706',
    tasks: [
      { id: '3-1', name: '计划准备与布孔', completed: false },
      { id: '3-2', name: '普探作业', completed: false },
      { id: '3-3', name: '重点卡探与遗迹研判', completed: false },
      { id: '3-4', name: '测绘成图与日志记录', completed: false },
      { id: '3-5', name: '现场验收', completed: false },
      { id: '3-6', name: '探孔回填', completed: false }
    ]
  },
  {
    id: 4,
    name: '报告审核',
    color: '#7C3AED',
    tasks: [
      { id: '4-1', name: '勘探报告编制', completed: false },
      { id: '4-2', name: '内部审核与一审', completed: false },
      { id: '4-3', name: '二审修改', completed: false },
      { id: '4-4', name: '验收单寄送与开票', completed: false },
      { id: '4-5', name: '回款到账', completed: false },
      { id: '4-6', name: '文件归档与项目结项', completed: false }
    ]
  },
  {
    id: 5,
    name: '结款归档',
    color: '#10B981',
    tasks: [
      { id: '5-1', name: '归档', completed: false }
    ]
  }
])

// 获取阶段状态
const getPhaseStatus = (phaseId) => {
  const currentPhase = projectData.value?.processPhase || 1
  if (phaseId < currentPhase) return 'completed'
  if (phaseId === currentPhase) return 'current'
  return 'pending'
}

// 切换子任务完成状态 - 仅在编辑模式下可用
const toggleTask = (phaseId, taskId) => {
  if (!isEditing.value) return

  // 创建新的phases数组以触发响应式更新
  const newPhases = JSON.parse(JSON.stringify(phases.value))
  const phase = newPhases.find(p => p.id === phaseId)
  if (phase) {
    const task = phase.tasks.find(t => t.id === taskId)
    if (task) {
      task.completed = !task.completed
      phases.value = newPhases
    }
  }
}
</script>

<template>
  <div class="project-detail-page" v-loading="loading">
    <el-card v-if="projectData">
      <template #header>
        <div class="card-header">
          <span>{{ isEditing ? '编辑项目' : '项目详情' }}</span>
          <div class="header-actions">
            <template v-if="!isEditing">
              <el-button @click="handleBack">返回</el-button>
              <el-button type="primary" @click="handleEdit">编辑项目</el-button>
            </template>
            <template v-else>
              <el-button @click="handleCancelEdit">取消</el-button>
              <el-button type="primary" :loading="saving" @click="handleSaveEdit">保存</el-button>
            </template>
          </div>
        </div>
      </template>

      <!-- 项目流程图 -->
      <div class="detail-section process-section">
        <div class="section-title">项目流程</div>
        <div class="process-flow">
          <div
            v-for="(phase, index) in phases"
            :key="phase.id"
            class="process-step"
          >
            <div
              class="step-circle"
              :class="getPhaseStatus(phase.id)"
              :style="{
                backgroundColor: getPhaseStatus(phase.id) === 'pending' ? '#E4E7ED' : phase.color,
                borderColor: phase.color
              }"
            >
              <el-icon v-if="getPhaseStatus(phase.id) === 'completed'"><Check /></el-icon>
              <span v-else>{{ phase.id }}</span>
            </div>
            <div class="step-name" :class="getPhaseStatus(phase.id)">{{ phase.name }}</div>
            <div v-if="index < phases.length - 1" class="step-line" :class="getPhaseStatus(phase.id + 1)"></div>

            <!-- 子任务列表 - 所有阶段都显示 -->
            <div class="sub-tasks">
              <div
                v-for="task in phase.tasks"
                :key="task.id"
                class="sub-task-item"
                :class="{ completed: task.completed, 'can-click': isEditing }"
                @click="toggleTask(phase.id, task.id)"
              >
                <el-icon v-if="task.completed" class="check-icon"><Check /></el-icon>
                <span v-else class="task-dot"></span>
                <span class="task-name">{{ task.name }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 编辑模式 - 与查看模式相同的UI布局 -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">基本信息</div>
        <el-descriptions :column="3" border>
          <el-descriptions-item label="项目名称" :span="3">
            <el-input v-model="editFormData.name" placeholder="请输入项目名称" />
          </el-descriptions-item>
          <el-descriptions-item label="项目类型">
            <el-select v-model="editFormData.type" placeholder="请选择" style="width: 100%">
              <el-option label="考古勘探项目" value="PROSPECTING" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="项目状态">
            <el-select v-model="editFormData.status" placeholder="请选择" style="width: 100%">
              <el-option label="正常" :value="true" />
              <el-option label="异常" :value="false" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="紧急程度">
            <el-select v-model="editFormData.urgency" placeholder="请选择" style="width: 100%">
              <el-option label="普通" :value="1" />
              <el-option label="中等" :value="2" />
              <el-option label="紧急" :value="3" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="面积">
            <el-input-number v-model="editFormData.area" :min="0" :precision="2" style="width: 100%" />
          </el-descriptions-item>
          <el-descriptions-item label="委托时间">
            <el-date-picker
              v-model="editFormData.commissionTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
          <el-descriptions-item label="所在区域" :span="2">
            <el-input v-model="editFormData.formatRegion" placeholder="省市县" />
          </el-descriptions-item>
          <el-descriptions-item label="详细地址" :span="3">
            <el-input v-model="editFormData.address" placeholder="请输入详细地址" />
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 商务进度编辑 -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">商务进度</div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="总金额">
            <el-input-number v-model="editFormData.businessProgress.totalAmount" :min="0" :precision="2" style="width: 100%" />
          </el-descriptions-item>
          <el-descriptions-item label="已收款">
            <el-input-number v-model="editFormData.businessProgress.receivedAmount" :min="0" :precision="2" style="width: 100%" />
          </el-descriptions-item>
          <el-descriptions-item label="收款进度">
            <el-input-number v-model="editFormData.businessProgress.paymentProgress" :min="0" :max="100" style="width: 100%" />
          </el-descriptions-item>
          <el-descriptions-item label="负责人">
            <el-input v-model="editFormData.businessProgress.businessOwner" placeholder="请输入负责人" />
          </el-descriptions-item>
          <el-descriptions-item label="预计结款时间">
            <el-date-picker
              v-model="editFormData.businessProgress.expectedPaymentDate"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 施工进度编辑 -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">施工进度</div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="勘探进度">
            <el-input-number v-model="editFormData.constructionProgress.surveyProgress" :min="0" :max="100" style="width: 100%" />
          </el-descriptions-item>
          <el-descriptions-item label="当前阶段">
            <el-select v-model="editFormData.constructionProgress.currentPhase" placeholder="请选择" style="width: 100%">
              <el-option label="合同签订" value="合同签订" />
              <el-option label="现场踏勘" value="现场踏勘" />
              <el-option label="进场勘探" value="进场勘探" />
              <el-option label="报告审核" value="报告审核" />
              <el-option label="结款归档" value="结款归档" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="现场状态">
            <el-select v-model="editFormData.constructionProgress.siteStatus" placeholder="请选择" style="width: 100%">
              <el-option label="准备进场" value="准备进场" />
              <el-option label="进行中" value="进行中" />
              <el-option label="暂停" value="暂停" />
              <el-option label="已完成" value="已完成" />
            </el-select>
          </el-descriptions-item>
          <el-descriptions-item label="预计完成时间">
            <el-date-picker
              v-model="editFormData.constructionProgress.estimatedCompletion"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 阶段时间编辑（甘特图用） -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">阶段时间 <span class="section-subtitle">（用于甘特图展示）</span></div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="合同签订时间">
            <el-date-picker
              v-model="editFormData.contractSignTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
          <el-descriptions-item label="现场踏勘时间">
            <el-date-picker
              v-model="editFormData.surveyStartTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
          <el-descriptions-item label="进场勘探时间">
            <el-date-picker
              v-model="editFormData.constructionStartTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
          <el-descriptions-item label="报告提交时间">
            <el-date-picker
              v-model="editFormData.reportSubmitTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
          <el-descriptions-item label="结款归档时间">
            <el-date-picker
              v-model="editFormData.archiveTime"
              type="date"
              placeholder="选择日期"
              format="YYYY/MM/DD"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 联络单位编辑 -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">联络单位</div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="委托单位">
            <el-input v-model="editFormData.entrustingUnit" placeholder="请输入委托单位" />
          </el-descriptions-item>
          <el-descriptions-item label="地方文保所">
            <el-input v-model="editFormData.localHeritageOffice" placeholder="请输入地方文保所" />
          </el-descriptions-item>
          <el-descriptions-item label="建设单位">
            <el-input v-model="editFormData.constructionUnit" placeholder="请输入建设单位" />
          </el-descriptions-item>
          <el-descriptions-item label="领队">
            <el-input v-model="editFormData.teamLeader" placeholder="请输入领队" />
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 项目备注编辑 -->
      <div v-if="isEditing" class="detail-section">
        <div class="section-title">项目备注</div>
        <el-input v-model="editFormData.remark" type="textarea" :rows="3" placeholder="请输入备注信息" />
      </div>

      <!-- 查看模式 -->
      <template v-else>
      <div class="detail-section">
        <div class="section-title">基本信息</div>
        <el-descriptions :column="3" border>
          <el-descriptions-item label="项目名称" :span="3">
            {{ projectData.name || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="项目类型">
            <el-tag :style="getTypeStyle(projectData.type)">
              {{ getTypeText(projectData.type) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="项目状态">
            <el-tag :type="projectData.status ? 'success' : 'danger'">
              {{ projectData.status ? '正常' : '异常' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="紧急程度">
            <span v-if="projectData.urgency === 1">普通</span>
            <span v-else-if="projectData.urgency === 2">中等</span>
            <span v-else-if="projectData.urgency === 3">紧急 🔥</span>
            <span v-else>-</span>
          </el-descriptions-item>
          <el-descriptions-item label="面积">
            {{ projectData.area ? projectData.area + ' 平方米' : '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="委托时间">
            {{ formatDate(projectData.commissionTime) }}
          </el-descriptions-item>
          <el-descriptions-item label="所在区域" :span="2">
            {{ projectData.formatRegion || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="详细地址" :span="3">
            {{ projectData.address || '-' }}
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 最新事件 -->
      <div class="detail-section">
        <div class="section-title">最新事件</div>
        <div v-if="projectData.landMassEventVO" class="latest-event">
          <el-tag
            :type="projectData.status ? 'primary' : 'danger'"
            size="large"
          >
            {{ projectData.landMassEventVO.event }}
          </el-tag>
          <span v-if="projectData.landMassEventVO.progress !== null" class="event-detail">
            进度: {{ projectData.landMassEventVO.progress }}%
          </span>
          <span v-if="projectData.landMassEventVO.paymentAmount !== null" class="event-detail">
            付款: {{ projectData.landMassEventVO.paymentAmount }}元
          </span>
          <div v-if="projectData.landMassEventVO.remark" class="event-remark">
            {{ projectData.landMassEventVO.remark }}
          </div>
        </div>
        <el-empty v-else description="暂无事件记录" :image-size="60" />
      </div>

      <!-- 商务进度 -->
      <div class="detail-section">
        <div class="section-title">商务进度</div>
        <div v-if="projectData.businessProgress" class="progress-cards">
          <div class="progress-card">
            <div class="card-label">总金额</div>
            <div class="card-value amount">{{ projectData.businessProgress.totalAmount?.toLocaleString() }} 元</div>
          </div>
          <div class="progress-card">
            <div class="card-label">已收款</div>
            <div class="card-value amount received">{{ projectData.businessProgress.receivedAmount?.toLocaleString() }} 元</div>
          </div>
          <div class="progress-card">
            <div class="card-label">收款进度</div>
            <div class="card-value">
              <el-progress :percentage="projectData.businessProgress.paymentProgress || 0" :stroke-width="10" />
            </div>
          </div>
          <div class="progress-card">
            <div class="card-label">负责人</div>
            <div class="card-value">{{ projectData.businessProgress.businessOwner || '-' }}</div>
          </div>
          <div class="progress-card">
            <div class="card-label">预计结款时间</div>
            <div class="card-value">{{ projectData.businessProgress.expectedPaymentDate || '-' }}</div>
          </div>
        </div>
        <el-empty v-else description="暂无商务进度信息" :image-size="60" />
      </div>

      <!-- 施工进度 -->
      <div class="detail-section">
        <div class="section-title">
          <span>施工进度</span>
          <el-button type="primary" size="small" @click="handleOpenDailyLog">
            <el-icon><Plus /></el-icon>
            添加勘探记录
          </el-button>
        </div>
        <div v-if="projectData.constructionProgress" class="progress-cards">
          <div class="progress-card">
            <div class="card-label">总面积</div>
            <div class="card-value">{{ projectData.constructionProgress.totalArea || projectData.area }} m²</div>
          </div>
          <div class="progress-card">
            <div class="card-label">已勘探</div>
            <div class="card-value explored">{{ projectData.constructionProgress.exploredArea || 0 }} m²</div>
          </div>
          <div class="progress-card">
            <div class="card-label">勘探进度</div>
            <div class="card-value">
              <el-progress :percentage="currentProgress" :stroke-width="10" />
            </div>
          </div>
          <div class="progress-card">
            <div class="card-label">当前阶段</div>
            <div class="card-value">
              <el-tag type="primary">{{ projectData.constructionProgress.currentPhase || '-' }}</el-tag>
            </div>
          </div>
          <div class="progress-card">
            <div class="card-label">现场状态</div>
            <div class="card-value">
              <el-tag :type="projectData.constructionProgress.siteStatus === '进行中' ? 'success' : 'info'">
                {{ projectData.constructionProgress.siteStatus || '-' }}
              </el-tag>
            </div>
          </div>
        </div>

        <!-- 每日勘探记录 -->
        <div v-if="projectData.constructionProgress?.dailyLogs?.length > 0" class="daily-logs">
          <div class="logs-title">勘探日志</div>
          <el-table :data="projectData.constructionProgress.dailyLogs" border size="small">
            <el-table-column prop="date" label="日期" width="120" />
            <el-table-column prop="area" label="勘探面积(m²)" width="120" />
            <el-table-column prop="remark" label="备注" min-width="150" show-overflow-tooltip />
            <el-table-column prop="operator" label="操作人" width="100" />
            <el-table-column label="照片" width="100" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="hasImages(row)"
                  type="primary"
                  link
                  size="small"
                  @click="handlePreviewImages(row.images)"
                >
                  <el-icon><Picture /></el-icon>
                  {{ row.images.length }}
                </el-button>
                <span v-else>-</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
        <el-empty v-else-if="!projectData.constructionProgress" description="暂无施工进度信息" :image-size="60" />
      </div>

      <!-- 联络单位 -->
      <div class="detail-section">
        <div class="section-title">联络单位</div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="委托单位">
            {{ projectData.entrustingUnit || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="地方文保所">
            {{ projectData.localHeritageOffice || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="建设单位">
            {{ projectData.constructionUnit || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="领队">
            {{ projectData.teamLeader || '-' }}
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 阶段时间 -->
      <div class="detail-section">
        <div class="section-title">阶段时间</div>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="合同签订时间">
            <template v-if="projectData.contractSignTime">
              <el-tag type="info" size="small">{{ formatDate(projectData.contractSignTime) }}</el-tag>
            </template>
            <span v-else class="time-empty">未录入</span>
          </el-descriptions-item>
          <el-descriptions-item label="现场踏勘时间">
            <template v-if="projectData.surveyStartTime">
              <el-tag type="info" size="small">{{ formatDate(projectData.surveyStartTime) }}</el-tag>
            </template>
            <span v-else class="time-empty">未录入</span>
          </el-descriptions-item>
          <el-descriptions-item label="进场勘探时间">
            <template v-if="projectData.constructionStartTime">
              <el-tag type="info" size="small">{{ formatDate(projectData.constructionStartTime) }}</el-tag>
            </template>
            <span v-else class="time-empty">未录入</span>
          </el-descriptions-item>
          <el-descriptions-item label="报告提交时间">
            <template v-if="projectData.reportSubmitTime">
              <el-tag type="info" size="small">{{ formatDate(projectData.reportSubmitTime) }}</el-tag>
            </template>
            <span v-else class="time-empty">未录入</span>
          </el-descriptions-item>
          <el-descriptions-item label="结款归档时间">
            <template v-if="projectData.archiveTime">
              <el-tag type="info" size="small">{{ formatDate(projectData.archiveTime) }}</el-tag>
            </template>
            <span v-else class="time-empty">未录入</span>
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 项目备注 -->
      <div class="detail-section">
        <div class="section-title">项目备注</div>
        <div class="remark-content">
          {{ projectData.remark || '暂无备注' }}
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="action-buttons">
        <el-button type="primary" @click="handleOpenEvent">
          <el-icon><Clock /></el-icon>
          事件记录
        </el-button>
        <el-button type="primary" @click="handleOpenAttachment">
          <el-icon><Folder /></el-icon>
          附件管理
        </el-button>
      </div>
    </template>
    </el-card>

    <el-empty v-else description="项目不存在" />

    <!-- 事件记录弹窗 -->
    <ProjectEventModal
      v-model:visible="eventModalVisible"
      :projectId="projectId"
      :projectName="projectData?.name"
      @close="eventModalVisible = false"
    />

    <!-- 附件管理弹窗 -->
    <ProjectAttachmentModal
      v-model:visible="attachmentModalVisible"
      :projectId="projectId"
      :projectName="projectData?.name"
      @close="attachmentModalVisible = false"
    />

    <!-- 添加每日勘探记录弹窗 -->
    <el-dialog v-model="dailyLogVisible" title="添加勘探记录" width="500px">
      <div class="daily-log-entries">
        <div v-for="(entry, index) in dailyLogEntries" :key="index" class="log-entry-row">
          <el-date-picker
            v-model="entry.date"
            type="date"
            placeholder="日期"
            format="YYYY/MM/DD"
            value-format="YYYY-MM-DD"
            style="width: 160px"
          />
          <el-input-number
            v-model="entry.area"
            :min="0"
            :precision="2"
            placeholder="面积(m²)"
            style="width: 140px"
          />
          <el-button v-if="dailyLogEntries.length > 1" type="danger" link @click="removeDailyLogEntry(index)">
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
        <el-button type="primary" link @click="addDailyLogEntry">
          <el-icon><Plus /></el-icon>
          添加一行
        </el-button>
      </div>

      <el-form :model="dailyLogForm" label-width="100px" style="margin-top: 16px">
        <el-form-item label="备注">
          <el-input
            v-model="dailyLogForm.remark"
            type="textarea"
            :rows="2"
            placeholder="请输入备注（可选）"
          />
        </el-form-item>
        <el-form-item label="现场照片">
          <el-upload
            ref="uploadRef"
            :auto-upload="false"
            :limit="10"
            :on-change="handleImageUpload"
            :file-list="dailyLogForm.images"
            list-type="picture-card"
          >
            <el-icon><Plus /></el-icon>
          </el-upload>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dailyLogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmitDailyLog">确定</el-button>
      </template>
    </el-dialog>

    <!-- 图片预览弹窗 -->
    <el-dialog v-model="previewImageVisible" title="照片预览" width="600px">
      <div class="image-preview-list">
        <el-image
          v-for="(url, index) in previewImageList"
          :key="index"
          :src="url"
          :preview-src-list="previewImageList"
          fit="cover"
          style="width: 120px; height: 120px; margin: 8px; border-radius: 4px;"
        />
      </div>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.project-detail-page {
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;

    span {
      font-size: 18px;
      font-weight: 700;
      color: #303133;
    }

    .header-actions {
      display: flex;
      gap: 10px;
    }
  }
}

.detail-section {
  margin-bottom: 28px;

  .section-title {
    font-size: 16px;
    font-weight: 700;
    color: #303133;
    margin-bottom: 16px;
    padding-left: 14px;
    border-left: 4px solid;
    border-image: linear-gradient(180deg, #2D5B99, #3d7EFF) 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
}

.latest-event {
  padding: 16px;
  background: #F5F7FA;
  border-radius: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;

  .event-detail {
    font-weight: 600;
    color: #303133;
  }

  .event-remark {
    width: 100%;
    margin-top: 8px;
    color: #606266;
    font-size: 14px;
  }
}

.unit-list {
  :deep(.el-table) {
    .el-tag {
      border-radius: 4px;
    }
  }
}

.remark-content {
  padding: 18px;
  background: linear-gradient(135deg, #F8F9FB 0%, #FFFFFF 100%);
  border-radius: 10px;
  border: 1px solid #EBF0FA;
  color: #606266;
  line-height: 1.8;
  min-height: 60px;
}

.section-subtitle {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
  margin-left: 8px;
}

.time-empty {
  color: #C0C4CC;
  font-size: 13px;
  font-style: italic;
}

.action-buttons {
  display: flex;
  gap: 14px;
  padding-top: 20px;
  border-top: 1px solid #F0F2F5;

  .el-button {
    border-radius: 8px;
    padding: 10px 20px;
  }
}

.progress-cards {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
}

.progress-card {
  background: linear-gradient(135deg, #F8F9FB 0%, #FFFFFF 100%);
  border-radius: 10px;
  padding: 18px;
  border: 1px solid #EBF0FA;
  transition: all 0.25s ease;

  &:hover {
    border-color: #C5D5F0;
    box-shadow: 0 2px 8px rgba(45, 91, 153, 0.08);
  }

  .card-label {
    font-size: 12px;
    color: #909399;
    margin-bottom: 8px;
  }

  .card-value {
    font-size: 16px;
    font-weight: 600;
    color: #303133;

    &.amount {
      font-size: 18px;
      color: #2D5B99;
    }

    &.received {
      color: #10B981;
    }

    &.explored {
      color: #10B981;
    }
  }
}

.daily-logs {
  margin-top: 20px;

  .logs-title {
    font-size: 14px;
    font-weight: 600;
    color: #606266;
    margin-bottom: 12px;
  }
}

.image-preview-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}

.daily-log-entries {
  .log-entry-row {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;

    &:last-of-type {
      margin-bottom: 8px;
    }
  }
}

// 项目流程图
.process-section {
  .process-flow {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 24px 32px;
    background: linear-gradient(135deg, #F8F9FB 0%, #F0F5FF 100%);
    border-radius: 10px;
    margin-bottom: 20px;
    border: 1px solid #EBF0FA;
  }

  .process-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    position: relative;
    flex: 1;

    &:last-child {
      .step-line {
        display: none;
      }
    }
  }

  .step-circle {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    font-weight: 600;
    color: #fff;
    border: 3px solid;
    background-color: #E4E7ED;
    border-color: #DCDFE6;
    transition: all 0.3s ease;

    &.completed {
      background-color: #10B981;
      border-color: #10B981;
    }

    &.current {
      transform: scale(1.1);
      box-shadow: 0 0 0 4px rgba(22, 93, 255, 0.2);
    }

    &.pending {
      color: #909399;
      background-color: #E4E7ED;
      border-color: #DCDFE6;
    }
  }

  .step-name {
    margin-top: 12px;
    font-size: 14px;
    font-weight: 600;
    color: #303133;

    &.completed {
      color: #10B981;
    }

    &.current {
      color: #2D5B99;
    }

    &.pending {
      color: #909399;
    }
  }

  .step-line {
    position: absolute;
    top: 24px;
    left: calc(50% + 24px);
    width: calc(100% - 48px);
    height: 4px;
    background: #E4E7ED;

    &.completed {
      background: #10B981;
    }

    &.pending {
      background: #E4E7ED;
    }
  }

  .sub-tasks {
    margin-top: 16px;
    width: 100%;
    max-width: 160px;
  }

  .sub-task-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    margin-bottom: 4px;
    border-radius: 4px;
    transition: all 0.2s;
    background: #fff;
    border: 1px solid #E4E7ED;

    &.can-click {
      cursor: pointer;
      &:hover {
        background: #F5F7FA;
        border-color: #165DFF;
      }
    }

    &.completed {
      background: #F0F9EB;
      border-color: #10B981;

      .task-name {
        text-decoration: line-through;
        color: #909399;
      }

      .check-icon {
        color: #10B981;
      }
    }

    .check-icon {
      font-size: 14px;
      color: #10B981;
      flex-shrink: 0;
    }

    .task-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 2px solid #DCDFE6;
      flex-shrink: 0;
    }

    .task-name {
      font-size: 12px;
      color: #303133;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
}
</style>
