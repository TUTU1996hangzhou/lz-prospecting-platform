<!-- 项目编辑弹窗 — 替代原内嵌编辑模式，编辑核心字段 -->
<script setup>
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { updateProject } from '@/api/project'

const props = defineProps({
  visible: { type: Boolean, default: false },
  project: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['close', 'saved'])

const saving = ref(false)
const form = reactive({})

// 弹窗打开时从 project 同步表单数据
watch(() => props.visible, (val) => {
  if (val && props.project) {
    const bp = typeof props.project.businessProgress === 'string'
      ? JSON.parse(props.project.businessProgress || '{}')
      : (props.project.businessProgress || {})
    Object.assign(form, {
      name: props.project.name || props.project.projectName || '',
      type: props.project.type || 'PROSPECTING',
      status: props.project.status ?? 1,
      urgency: props.project.urgency || 1,
      area: props.project.area || 0,
      province: props.project.province || '',
      city: props.project.city || '',
      district: props.project.district || '',
      address: props.project.address || '',
      commissionTime: props.project.commissionTime || '',
      entrustingUnit: props.project.entrustingUnit || '',
      teamLeader: props.project.teamLeader || '',
      // 里程碑时间
      contractSignTime: props.project.contractSignTime || '',
      surveyStartTime: props.project.surveyStartTime || '',
      surveyEndTime: props.project.surveyEndTime || '',
      constructionStartTime: props.project.constructionStartTime || '',
      projectCompletionTime: props.project.projectCompletionTime || '',
      projectAcceptanceTime: props.project.projectAcceptanceTime || '',
      reportSubmitTime: props.project.reportSubmitTime || '',
      approvalTime: props.project.approvalTime || '',
      archiveTime: props.project.archiveTime || '',
      invoiceTime: props.project.invoiceTime || '',
      // 合同金额
      totalAmount: bp.totalAmount || 0,
      receivedAmount: bp.receivedAmount || 0
    })
  }
})

async function handleSave() {
  saving.value = true
  try {
    const bp = props.project.businessProgress || {}
    const data = {
      ...form,
      businessProgress: JSON.stringify({
        ...(typeof bp === 'string' ? JSON.parse(bp || '{}') : bp),
        totalAmount: form.totalAmount,
        receivedAmount: form.receivedAmount
      })
    }
    // 清理不需要提交的临时字段
    delete data.totalAmount
    delete data.receivedAmount

    await updateProject(props.project.projectId || props.project.id, data)
    ElMessage.success('保存成功')
    emit('saved')
  } catch (e) {
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    title="编辑项目"
    width="640px"
    :close-on-click-modal="false"
    @close="$emit('close')"
  >
    <el-form :model="form" label-width="90px" label-position="right">
      <!-- 基本信息 -->
      <el-divider content-position="left">基本信息</el-divider>
      <el-row :gutter="16">
        <el-col :span="24">
          <el-form-item label="项目名称">
            <el-input v-model="form.name" placeholder="请输入项目名称" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="项目类型">
            <el-select v-model="form.type" style="width:100%">
              <el-option value="PROSPECTING" label="考古勘探项目" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="项目状态">
            <el-select v-model="form.status" style="width:100%">
              <el-option :value="1" label="正常" />
              <el-option :value="0" label="停用" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="面积(m²)">
            <el-input-number v-model="form.area" :min="0" :precision="2" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="区域">
            <el-input v-model="form.district" placeholder="区县" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="委托时间">
            <el-date-picker v-model="form.commissionTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="委托单位">
            <el-input v-model="form.entrustingUnit" placeholder="委托单位" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="负责人">
            <el-input v-model="form.teamLeader" placeholder="项目负责人" />
          </el-form-item>
        </el-col>
      </el-row>

      <!-- 里程碑时间 -->
      <el-divider content-position="left">里程碑时间</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="合同签订">
            <el-date-picker v-model="form.contractSignTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="踏勘开始">
            <el-date-picker v-model="form.surveyStartTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="踏勘完成">
            <el-date-picker v-model="form.surveyEndTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="进场施工">
            <el-date-picker v-model="form.constructionStartTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="勘探完工">
            <el-date-picker v-model="form.projectCompletionTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="项目验收">
            <el-date-picker v-model="form.projectAcceptanceTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="报告提交">
            <el-date-picker v-model="form.reportSubmitTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="审批通过">
            <el-date-picker v-model="form.approvalTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="归档时间">
            <el-date-picker v-model="form.archiveTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="开票时间">
            <el-date-picker v-model="form.invoiceTime" type="date" value-format="YYYY-MM-DD" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>

      <!-- 合同金额 -->
      <el-divider content-position="left">合同金额</el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="合同总额">
            <el-input-number v-model="form.totalAmount" :min="0" :precision="2" style="width:100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="已收款">
            <el-input-number v-model="form.receivedAmount" :min="0" :precision="2" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <template #footer>
      <el-button @click="$emit('close')">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
    </template>
  </el-dialog>
</template>
