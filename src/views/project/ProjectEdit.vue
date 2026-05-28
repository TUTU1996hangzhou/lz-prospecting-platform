<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProjectDetail, updateProject, getProjectTypes } from '../../api/project'
import { addContact } from '../../api/addressBook'

const route = useRoute()
const router = useRouter()

const projectId = route.params.id
const loading = ref(false)
const saving = ref(false)

// 项目表单数据
const formData = ref({
  name: '',
  type: '',
  typeName: '',
  commissionTime: '',
  startTime: '',
  endTime: '',
  province: '',
  city: '',
  district: '',
  address: '',
  area: null,
  remark: '',
  entrustingUnit: '',     // 委托单位
  localHeritageOffice: '',  // 地方文保所
  constructionUnit: '',    // 建设单位
  teamLeader: '',          // 领队
  // 商务进度
  businessProgress: {
    totalAmount: null,
    receivedAmount: null,
    paymentProgress: null,
    businessOwner: '',
    expectedPaymentDate: ''
  },
  // 施工进度
  constructionProgress: {
    surveyProgress: null,
    currentPhase: '',
    siteStatus: '',
    estimatedCompletion: ''
  }
})

// 项目类型选项
const projectTypeOptions = ref([{ id: 'PROSPECTING', name: '考古勘探项目' }])

// 加载项目类型
const loadProjectTypes = async () => {
  try {
    const res = await getProjectTypes()
    if (res.data && res.data.length > 0) {
      projectTypeOptions.value = res.data
    }
  } catch (e) {
    // 使用默认值
  }
}

// 获取项目详情
const fetchProjectDetail = async () => {
  loading.value = true
  try {
    const res = await getProjectDetail(projectId)
    if (res.data) {
      formData.value = {
        name: res.data.name || '',
        type: res.data.type || '',
        typeName: res.data.typeName || '',
        commissionTime: res.data.commissionTime || '',
        startTime: res.data.startTime || '',
        endTime: res.data.endTime || '',
        province: res.data.province || '',
        city: res.data.city || '',
        district: res.data.district || '',
        address: res.data.address || '',
        area: res.data.area || null,
        remark: res.data.remark || '',
        entrustingUnit: res.data.entrustingUnit || '',
        localHeritageOffice: res.data.localHeritageOffice || '',
        constructionUnit: res.data.constructionUnit || '',
        teamLeader: res.data.teamLeader || '',
        businessProgress: res.data.businessProgress || {
          totalAmount: null,
          receivedAmount: null,
          paymentProgress: null,
          businessOwner: '',
          expectedPaymentDate: ''
        },
        constructionProgress: res.data.constructionProgress || {
          surveyProgress: null,
          currentPhase: '',
          siteStatus: '',
          estimatedCompletion: ''
        }
      }
    }
  } catch (error) {
    console.error('获取项目详情失败:', error)
    ElMessage.error('获取项目详情失败')
  } finally {
    loading.value = false
  }
}

// 自动填充通讯录
const autoFillAddressBook = async () => {
  const contacts = []

  if (formData.value.entrustingUnit) {
    contacts.push({
      name: formData.value.entrustingUnit,
      unit: formData.value.entrustingUnit,
      remark: '委托单位'
    })
  }

  if (formData.value.localHeritageOffice) {
    contacts.push({
      name: formData.value.localHeritageOffice,
      unit: formData.value.localHeritageOffice,
      remark: '地方文保所'
    })
  }

  if (formData.value.constructionUnit) {
    contacts.push({
      name: formData.value.constructionUnit,
      unit: formData.value.constructionUnit,
      remark: '建设单位'
    })
  }

  if (formData.value.teamLeader) {
    contacts.push({
      name: formData.value.teamLeader,
      unit: '',
      remark: '项目领队'
    })
  }

  for (const contact of contacts) {
    try {
      await addContact(contact)
    } catch (error) {
      console.error('自动填充通讯录失败:', error)
    }
  }

  if (contacts.length > 0) {
    ElMessage.success(`已自动填充 ${contacts.length} 条通讯录记录`)
  }
}

// 保存项目
const handleSave = async () => {
  saving.value = true
  try {
    await autoFillAddressBook()
    await updateProject(projectId, formData.value)
    ElMessage.success('保存成功')
    router.push({ name: 'ProjectList' })
  } catch (error) {
    console.error('保存失败:', error)
    ElMessage.error('保存失败')
  } finally {
    saving.value = false
  }
}

// 返回列表
const handleBack = () => {
  router.push({ name: 'ProjectList' })
}

onMounted(() => {
  loadProjectTypes()
  fetchProjectDetail()
})
</script>

<template>
  <div class="project-edit-page">
    <el-card v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>编辑项目</span>
          <el-button @click="handleBack">返回</el-button>
        </div>
      </template>

      <el-form :model="formData" label-width="140px" class="project-form">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="项目名称">
              <el-input v-model="formData.name" placeholder="请输入项目名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目类型">
              <el-select v-model="formData.type" placeholder="请选择项目类型" style="width: 100%">
                <el-option
                  v-for="type in projectTypeOptions"
                  :key="type.id"
                  :label="type.name"
                  :value="type.id"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="委托时间">
              <el-date-picker
                v-model="formData.commissionTime"
                type="date"
                placeholder="选择委托时间"
                format="YYYY/MM/DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="面积（平方米）">
              <el-input-number v-model="formData.area" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="省份">
              <el-input v-model="formData.province" placeholder="省份" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="城市">
              <el-input v-model="formData.city" placeholder="城市" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="区县">
              <el-input v-model="formData.district" placeholder="区县" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="详细地址">
          <el-input v-model="formData.address" placeholder="请输入详细地址" />
        </el-form-item>

        <el-divider content-position="left">联络单位</el-divider>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="委托单位">
              <el-input v-model="formData.entrustingUnit" placeholder="请输入委托单位" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="地方文保所">
              <el-input v-model="formData.localHeritageOffice" placeholder="请输入地方文保所" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="建设单位">
              <el-input v-model="formData.constructionUnit" placeholder="请输入建设单位" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="领队">
              <el-input v-model="formData.teamLeader" placeholder="请输入领队姓名" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">商务进度</el-divider>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="总金额（元）">
              <el-input-number v-model="formData.businessProgress.totalAmount" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="已收款（元）">
              <el-input-number v-model="formData.businessProgress.receivedAmount" :min="0" :precision="2" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="收款进度（%）">
              <el-input-number v-model="formData.businessProgress.paymentProgress" :min="0" :max="100" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="负责人">
              <el-input v-model="formData.businessProgress.businessOwner" placeholder="请输入负责人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="预计结款时间">
              <el-date-picker
                v-model="formData.businessProgress.expectedPaymentDate"
                type="date"
                placeholder="选择日期"
                format="YYYY/MM/DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">施工进度</el-divider>

        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="勘探进度（%）">
              <el-input-number v-model="formData.constructionProgress.surveyProgress" :min="0" :max="100" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="当前阶段">
              <el-input v-model="formData.constructionProgress.currentPhase" placeholder="请输入当前阶段" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="现场状态">
              <el-select v-model="formData.constructionProgress.siteStatus" placeholder="请选择" style="width: 100%">
                <el-option label="准备进场" value="准备进场" />
                <el-option label="进行中" value="进行中" />
                <el-option label="暂停" value="暂停" />
                <el-option label="已完成" value="已完成" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="预计完成时间">
              <el-date-picker
                v-model="formData.constructionProgress.estimatedCompletion"
                type="date"
                placeholder="选择日期"
                format="YYYY/MM/DD"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="备注">
          <el-input
            v-model="formData.remark"
            type="textarea"
            :rows="4"
            placeholder="请输入备注信息"
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" :loading="saving" @click="handleSave">
            保存
          </el-button>
          <el-button @click="handleBack">取消</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.project-edit-page {
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .project-form {
    max-width: 900px;
  }
}
</style>
