<!-- 事件记录弹窗 — 项目大事记CRUD，11种事件类型 -->
<script setup>
import { ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getEventList, addEvent, deleteEvent, getEventTypes } from '../api/event'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  projectId: {
    type: String,
    default: ''
  },
  projectName: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['close', 'update:visible'])

const dialogVisible = ref(false)
const loading = ref(false)
const saving = ref(false)

// 事件列表
const eventList = ref([])

// 事件类型选项
const eventTypeOptions = ref([])

// 新增事件表单
const newEventForm = ref({
  event: '',
  progress: null,
  paymentAmount: null,
  remark: ''
})

const eventRules = {
  event: [{ required: true, message: '请选择事件类型', trigger: 'change' }]
}

// 监听visible变化
watch(() => props.visible, (val) => {
  dialogVisible.value = val
  if (val) {
    fetchEventList()
    fetchEventTypes()
  }
}, { immediate: true })

watch(dialogVisible, (val) => {
  emit('update:visible', val)
  if (!val) {
    emit('close')
  }
})

// 获取事件列表
const fetchEventList = async () => {
  if (!props.projectId) return

  loading.value = true
  try {
    const res = await getEventList(props.projectId)
    eventList.value = res.data || []
  } catch (error) {
    console.error('获取事件列表失败:', error)
    ElMessage.error('获取事件列表失败')
  } finally {
    loading.value = false
  }
}

// 获取事件类型
const fetchEventTypes = async () => {
  try {
    const res = await getEventTypes()
    const rawTypes = res.data || []
    // 后端可能返回 {id, name} 对象数组或纯字符串数组，统一处理
    eventTypeOptions.value = rawTypes.map(t => typeof t === 'object' ? t.name : t)
  } catch (error) {
    console.error('获取事件类型失败:', error)
  }
}

// 添加事件
const handleAddEvent = async () => {
  if (!newEventForm.value.event) {
    ElMessage.warning('请选择事件类型')
    return
  }

  saving.value = true
  try {
    await addEvent(props.projectId, newEventForm.value)
    ElMessage.success('添加成功')
    newEventForm.value = {
      event: '',
      progress: null,
      paymentAmount: null,
      remark: ''
    }
    fetchEventList()
  } catch (error) {
    console.error('添加事件失败:', error)
    ElMessage.error('添加失败')
  } finally {
    saving.value = false
  }
}

// 删除事件
const handleDelete = async (eventItem) => {
  try {
    await ElMessageBox.confirm(
      '确定要删除该事件记录吗？',
      '操作提示',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    await deleteEvent(eventItem.eventId)
    ElMessage.success('删除成功')
    fetchEventList()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      ElMessage.error('删除失败')
    }
  }
}

// 关闭弹窗
const handleClose = () => {
  dialogVisible.value = false
}

// 格式化时间
const formatTime = (time) => {
  if (!time) return ''
  return time.substring(0, 16)
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    :title="`事件记录 - ${projectName}`"
    width="800px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <!-- 新增事件表单 -->
    <div class="add-event-form">
      <el-divider content-position="left">添加事件</el-divider>
      <el-form :model="newEventForm" :rules="eventRules" inline label-width="100px">
        <el-form-item label="事件类型" prop="event">
          <el-select v-model="newEventForm.event" placeholder="请选择" style="width: 180px">
            <el-option
              v-for="type in eventTypeOptions"
              :key="type"
              :label="type"
              :value="type"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="进度" v-if="newEventForm.event === '进度报告'">
          <el-input-number
            v-model="newEventForm.progress"
            :min="0"
            :max="100"
            style="width: 150px"
          />
          <span class="unit">%</span>
        </el-form-item>

        <el-form-item label="付款金额" v-if="newEventForm.event === '项目结款' || newEventForm.event === '结款申请'">
          <el-input-number
            v-model="newEventForm.paymentAmount"
            :min="0"
            style="width: 150px"
          />
          <span class="unit">元</span>
        </el-form-item>

        <el-form-item label="备注说明">
          <el-input
            v-model="newEventForm.remark"
            placeholder="请输入备注"
            style="width: 300px"
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="saving" @click="handleAddEvent">
            添加
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 事件列表 -->
    <div class="event-list-container">
      <el-divider content-position="left">事件历史</el-divider>
      <el-table :data="eventList" v-loading="loading" stripe border>
        <el-table-column prop="event" label="事件类型" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="getEventTagType(row.event)">{{ row.event }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="详情" min-width="150">
          <template #default="{ row }">
            <span v-if="row.event === '进度报告' && row.progress !== null">
              进度: {{ row.progress }}%
            </span>
            <span v-else-if="(row.event === '项目结款' || row.event === '结款申请') && row.paymentAmount !== null">
              付款: {{ row.paymentAmount }}元
            </span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注说明" min-width="200" show-overflow-tooltip />
        <el-table-column prop="createUser" label="创建人" width="100" align="center" />
        <el-table-column prop="createTime" label="创建时间" width="150" align="center">
          <template #default="{ row }">
            {{ formatTime(row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center">
          <template #default="{ row }">
            <el-button type="danger" link size="small" @click="handleDelete(row)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!loading && eventList.length === 0" description="暂无事件记录" />
    </div>
  </el-dialog>
</template>

<script>
// 根据事件类型返回不同的标签样式
export function getEventTagType(event) {
  const typeMap = {
    '合同签订': 'success',
    '现场踏勘': 'primary',
    '进场勘探': 'primary',
    '进度报告': 'primary',
    '报告提交': 'warning',
    '报告一审': 'warning',
    '报告二审': 'warning',
    '结款申请': 'warning',
    '项目结款': 'success',
    '项目归档': 'success',
    '异常提醒': 'danger'
  }
  return typeMap[event] || 'info'
}
</script>

<style scoped lang="scss">
.add-event-form {
  margin-bottom: 20px;
  padding: 20px 24px;
  background: hsl(0 0% 100% / 0.45);
  backdrop-filter: saturate(180%) blur(18px);
  -webkit-backdrop-filter: saturate(180%) blur(18px);
  border: 1px solid hsl(0 0% 100% / 0.50);
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  border-radius: 16px;

  :deep(.el-divider__text) {
    font-weight: 600;
    color: hsl(var(--foreground));
    background: var(--glass-bg);
    padding: 0 12px;
  }

  :deep(.el-divider) {
    border-top-color: hsl(0 0% 100% / 0.40);
  }

  :deep(.el-form-item__label) {
    color: hsl(var(--muted-foreground));
  }

  .unit {
    margin-left: 8px;
    color: hsl(var(--muted-foreground));
  }
}

.event-list-container {
  :deep(.el-divider) {
    margin: 20px 0 16px;
    border-top-color: hsl(0 0% 100% / 0.40);
  }

  :deep(.el-divider__text) {
    font-weight: 600;
    color: hsl(var(--foreground));
    background: var(--glass-bg);
    padding: 0 12px;
  }

  :deep(.el-table) {
    border-radius: 16px;
    overflow: hidden;
  }
}

/* Dark mode overrides */
:global(html.dark) {
  .add-event-form {
    :deep(.el-divider__text) {
      background: hsl(230 25% 14%);
      color: hsl(210 40% 98%);
    }

    :deep(.el-divider) {
      border-top-color: hsl(230 20% 22%);
    }

    :deep(.el-form-item__label) {
      color: hsl(218 18% 65%);
    }

    .unit {
      color: hsl(218 18% 60%);
    }
  }

  .event-list-container {
    :deep(.el-divider) {
      border-top-color: hsl(230 20% 22%);
    }

    :deep(.el-divider__text) {
      background: hsl(230 25% 14%);
      color: hsl(210 40% 98%);
    }
  }
}
</style>
