<!-- 阶段流转对话框 — 选择目标阶段 + 填写备注 → 推进项目到下一阶段 -->
<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import { useDictionaryStore } from '@/stores/dictionary'
import { useProjectStore } from '@/stores/project'
import { getPhaseName } from '@/constants/project'

const props = defineProps({
  modelValue: Boolean,
  project: Object,
  targetPhase: Number
})

const emit = defineEmits(['update:modelValue', 'confirmed'])

const dictStore = useDictionaryStore()
const projectStore = useProjectStore()

const submitting = ref(false)

// 里程碑勾选
const checkedMilestones = ref([])

// 收款表单
const paymentForm = ref({
  amount: null,
  date: '',
  remark: ''
})

// 表单引用
const formRef = ref(null)

// 计算当前阶段名称
const currentPhaseName = computed(() => {
  if (!props.project) return ''
  return getPhaseName(props.project.processPhase || 1)
})

// 计算目标阶段名称
const targetPhaseName = computed(() => {
  return getPhaseName(props.targetPhase || 1)
})

// 目标阶段的子状态（作为里程碑列表）
const milestoneOptions = computed(() => {
  return dictStore.getSubStatuses(props.targetPhase || 1)
})

// 目标阶段颜色
const targetPhaseColor = computed(() => {
  const phase = dictStore.projectPhases.find(p => p.id === props.targetPhase)
  return phase ? phase.color : '#409EFF'
})

// 当前项目名称
const projectName = computed(() => {
  if (!props.project) return ''
  return props.project.projectName || props.project.name || ''
})

// 对话框显示控制
const dialogVisible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

// 重置表单
const resetForm = () => {
  checkedMilestones.value = []
  paymentForm.value = {
    amount: null,
    date: '',
    remark: ''
  }
}

// 监听对话框打开，重置表单
watch(() => props.modelValue, (val) => {
  if (val) {
    resetForm()
  }
})

// 提交阶段转换
const handleConfirm = async () => {
  if (!props.project) return

  submitting.value = true
  try {
    const projectId = props.project.projectId || props.project.id
    const payload = {
      phase: props.targetPhase,
      milestones: checkedMilestones.value,
      payment: paymentForm.value.amount ? {
        amount: paymentForm.value.amount,
        date: paymentForm.value.date,
        remark: paymentForm.value.remark
      } : null
    }

    await projectStore.startPhase(projectId, payload)

    ElMessage.success(`项目已推进至【${targetPhaseName.value}】阶段`)
    dialogVisible.value = false
    emit('confirmed', payload)
  } catch (error) {
    console.error('阶段转换失败:', error)
    ElMessage.error('阶段转换失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

const handleCancel = () => {
  dialogVisible.value = false
}
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    title="阶段转换确认"
    width="600px"
    :close-on-click-modal="false"
    :close-on-press-escape="true"
    destroy-on-close
    class="phase-transition-dialog"
  >
    <!-- 阶段信息展示 -->
    <div class="phase-info">
      <div class="project-name-row">
        <span class="label">项目：</span>
        <span class="value">{{ projectName }}</span>
      </div>
      <div class="phase-transition-row">
        <span class="phase-badge" :style="{ backgroundColor: dictStore.phaseColors[project?.processPhase || 1] || '#9ca3af' }">
          {{ currentPhaseName }}
        </span>
        <span class="arrow-icon">
          <el-icon><Right /></el-icon>
        </span>
        <span class="phase-badge target" :style="{ backgroundColor: targetPhaseColor }">
          {{ targetPhaseName }}
        </span>
      </div>
    </div>

    <el-divider />

    <!-- 里程碑勾选 -->
    <div class="milestone-section">
      <h4>里程碑完成确认</h4>
      <p class="section-hint">请勾选当前阶段已完成的里程碑节点</p>
      <el-checkbox-group v-model="checkedMilestones" class="milestone-check-group">
        <el-checkbox
          v-for="ms in milestoneOptions"
          :key="ms.id"
          :label="ms.id"
          :value="ms.id"
          class="milestone-checkbox"
        >
          {{ ms.name }}
        </el-checkbox>
      </el-checkbox-group>
      <div v-if="milestoneOptions.length === 0" class="no-milestones">
        该阶段暂无里程碑定义
      </div>
    </div>

    <el-divider />

    <!-- 收款记录（可选） -->
    <div class="payment-section">
      <h4>收款记录 <span class="optional-tag">选填</span></h4>
      <el-form :model="paymentForm" label-width="90px" label-position="right" ref="formRef">
        <el-form-item label="收款金额">
          <el-input-number
            v-model="paymentForm.amount"
            :min="0"
            :precision="2"
            :step="1000"
            placeholder="请输入收款金额"
            controls-position="right"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="收款日期">
          <el-date-picker
            v-model="paymentForm.date"
            type="date"
            placeholder="选择收款日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="paymentForm.remark"
            type="textarea"
            :rows="2"
            placeholder="收款备注信息（可选）"
            maxlength="200"
            show-word-limit
          />
        </el-form-item>
      </el-form>
    </div>

    <!-- 底部按钮 -->
    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button
        type="primary"
        @click="handleConfirm"
        :loading="submitting"
        :style="{ backgroundColor: targetPhaseColor, borderColor: targetPhaseColor }"
      >
        确认转换
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.phase-transition-dialog {
  :deep(.el-dialog__header) {
    border-bottom: 1px solid hsl(220 13% 91% / 0.50);
    padding-bottom: 16px;
  }

  :deep(.el-dialog__body) {
    padding: 20px 24px;
  }
}

.phase-info {
  .project-name-row {
    margin-bottom: 14px;

    .label {
      font-size: 13px;
      color: hsl(220 9% 55%);
      font-weight: 500;
    }

    .value {
      font-size: 15px;
      font-weight: 700;
      color: hsl(224 71% 4%);
    }
  }

  .phase-transition-row {
    display: flex;
    align-items: center;
    gap: 12px;
    justify-content: center;
    padding: 12px 0;

    .phase-badge {
      display: inline-flex;
      align-items: center;
      padding: 6px 18px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 700;
      color: #fff;
      letter-spacing: 0.02em;

      &.target {
        box-shadow: 0 2px 12px hsl(0 0% 0% / 0.12);
        transform: scale(1.05);
      }
    }

    .arrow-icon {
      font-size: 20px;
      color: hsl(220 9% 55%);
    }
  }
}

.milestone-section {
  h4 {
    font-size: 14px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0 0 6px;
  }

  .section-hint {
    font-size: 12px;
    color: hsl(220 9% 55%);
    margin: 0 0 12px;
  }

  .milestone-check-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .milestone-checkbox {
    margin-right: 0;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid hsl(220 13% 91% / 0.50);
    transition: all 0.2s ease;

    &:hover {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04);
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);
    }

    &.is-checked {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30);
    }
  }

  .no-milestones {
    text-align: center;
    color: hsl(220 9% 55%);
    font-size: 13px;
    padding: 16px 0;
  }
}

.payment-section {
  h4 {
    font-size: 14px;
    font-weight: 700;
    color: hsl(224 71% 4%);
    margin: 0 0 12px;

    .optional-tag {
      font-size: 11px;
      font-weight: 500;
      color: hsl(220 9% 55%);
      background: hsl(220 13% 91% / 0.50);
      padding: 2px 8px;
      border-radius: 8px;
      margin-left: 8px;
    }
  }
}

// ===== 暗色模式 =====
:global(html.dark) {
  .phase-info {
    .value { color: hsl(210 40% 98%); }
  }

  .milestone-section {
    h4 { color: hsl(210 40% 98%); }

    .milestone-checkbox {
      border-color: hsl(0 0% 100% / 0.06);

      &:hover {
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
      }
    }
  }

  .payment-section {
    h4 { color: hsl(210 40% 98%); }
  }
}
</style>
