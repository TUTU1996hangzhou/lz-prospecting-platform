<!-- 编辑项目 — 修改项目信息 + 阶段时间录入 + 联系人管理 -->
<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProjectDetail, updateProject, getProjectTypes } from '../../api/project'
import { addContact, getAddressBookList, updateContact } from '../../api/addressBook'
import { getDictionaryByType } from '../../api/dictionary'

const route = useRoute()
const router = useRouter()
const siteStatusOptions = ref([])

const projectId = route.params.id
const loading = ref(false)
const saving = ref(false)
const formRef = ref(null)

// 日期选择器快捷选项
const dateShortcuts = [
  { text: '今天', value: new Date() }
]

// 通讯录列表
const contactList = ref([])
const entrustingContacts = computed(() => contactList.value.filter(c => c.type === 1))
const heritageContacts = computed(() => contactList.value.filter(c => c.type === 2))
const thirdPartyContacts = computed(() => contactList.value.filter(c => c.type === 3))
const constructionContacts = computed(() => contactList.value.filter(c => c.type === 4))

const fetchContactList = async () => {
  try {
    const res = await getAddressBookList({ page: 1, pageSize: 1000 })
    contactList.value = res.data || []
  } catch (e) {
    console.error('获取通讯录失败:', e)
  }
}

// 联系人选择器
const onContactSelect = (contactId, type) => {
  const contact = contactList.value.find(c => (c.contactId || c.id) === contactId)
  if (!contact) return
  formData.value[`${type}ContactId`] = contact.contactId || contact.id
  formData.value[`${type}ContactName`] = contact.name
  formData.value[`${type}ContactPhone`] = contact.phone || ''
}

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
  entrustingContactId: null,
  entrustingContactName: '',
  entrustingContactPhone: '',
  localHeritageContactId: null,
  localHeritageContactName: '',
  localHeritageContactPhone: '',
  constructionContactId: null,
  constructionContactName: '',
  constructionContactPhone: '',
  teamLeaderContactId: null,
  teamLeaderContactName: '',
  teamLeaderContactPhone: '',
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

// 表单验证规则
const formRules = {
  name: [
    { required: true, message: '请输入项目名称', trigger: 'blur' },
    { minLength: 2, maxLength: 100, message: '项目名称长度为2-100个字符', trigger: 'blur' }
  ],
  type: [{ required: true, message: '请选择项目类型', trigger: 'change' }],
  commissionTime: [{ required: true, message: '请选择委托时间', trigger: 'change' }],
  area: [
    { type: 'number', min: 0, message: '面积不能为负数', trigger: 'blur' },
    { pattern: /^\d+(\.\d{1,2})?$/, message: '面积最多保留两位小数', trigger: 'blur' }
  ],
  province: [{ required: true, message: '请选择省份', trigger: 'change' }],
  city: [{ required: true, message: '请选择城市', trigger: 'change' }]
}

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
  const contactTypes = [
    { nameKey: 'entrustingContactName', phoneKey: 'entrustingContactPhone', idKey: 'entrustingContactId', remark: '委托单位', fallbackName: formData.value.entrustingUnit },
    { nameKey: 'localHeritageContactName', phoneKey: 'localHeritageContactPhone', idKey: 'localHeritageContactId', remark: '地方文保所', fallbackName: formData.value.localHeritageOffice },
    { nameKey: 'constructionContactName', phoneKey: 'constructionContactPhone', idKey: 'constructionContactId', remark: '建设单位', fallbackName: formData.value.constructionUnit },
    { nameKey: 'teamLeaderContactName', phoneKey: 'teamLeaderContactPhone', idKey: 'teamLeaderContactId', remark: '领队', fallbackName: formData.value.teamLeader }
  ]

  for (const ct of contactTypes) {
    const name = formData.value[ct.nameKey] || ct.fallbackName
    const phone = formData.value[ct.phoneKey]
    const contactId = formData.value[ct.idKey]
    if (!name) continue

    try {
      if (contactId) {
        await updateContact(contactId, { name, phone: phone || null })
      } else {
        const result = await addContact({ name, phone: phone || null, remark: ct.remark })
        if (result?.data?.contactId) {
          formData.value[ct.idKey] = result.data.contactId
        }
      }
    } catch (error) {
      console.error('自动填充通讯录失败:', error)
    }
  }
}

// 保存项目
const handleSave = async () => {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
    saving.value = true
    await autoFillAddressBook()
    await updateProject(projectId, formData.value)
    ElMessage.success('保存成功')
    router.push({ name: 'ProjectList' })
  } catch (error) {
    console.error('保存失败:', error)
  } finally {
    saving.value = false
  }
}

// 返回列表
const handleBack = () => {
  router.push({ name: 'ProjectList' })
}

// 面积变化时自动计算合同金额（面积 * 2.5元）
watch(() => formData.value.area, (newArea) => {
  if (newArea && newArea > 0 && formData.value.businessProgress) {
    formData.value.businessProgress.totalAmount = parseFloat((newArea * 2.5).toFixed(2))
  }
})

const fetchSiteStatus = async () => {
  try {
    const res = await getDictionaryByType('勘探状态')
    siteStatusOptions.value = (res.data || []).map(i => ({ label: i.label, value: i.value }))
  } catch (e) {}
}

onMounted(() => {
  loadProjectTypes()
  fetchProjectDetail()
  fetchContactList()
  fetchSiteStatus()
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

      <el-form ref="formRef" :model="formData" :rules="formRules" label-width="140px" class="project-form">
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
                :shortcuts="dateShortcuts"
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

        <el-divider content-position="left">联络单位联系人</el-divider>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="委托单位联系人">
              <div style="display: flex; gap: 8px; align-items: center;">
                <el-select v-model="formData.entrustingContactId" placeholder="从通讯录选择" clearable filterable style="width: 140px" @change="(val) => onContactSelect(val, 'entrusting')">
                  <el-option v-for="c in entrustingContacts" :key="c.contactId || c.id" :label="c.name" :value="c.contactId || c.id" />
                </el-select>
                <el-input v-model="formData.entrustingContactName" placeholder="姓名" style="flex: 1" />
                <el-input v-model="formData.entrustingContactPhone" placeholder="电话" style="flex: 1" />
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="地方文保部门联系人">
              <div style="display: flex; gap: 8px; align-items: center;">
                <el-select v-model="formData.localHeritageContactId" placeholder="从通讯录选择" clearable filterable style="width: 140px" @change="(val) => onContactSelect(val, 'localHeritage')">
                  <el-option v-for="c in heritageContacts" :key="c.contactId || c.id" :label="c.name" :value="c.contactId || c.id" />
                </el-select>
                <el-input v-model="formData.localHeritageContactName" placeholder="姓名" style="flex: 1" />
                <el-input v-model="formData.localHeritageContactPhone" placeholder="电话" style="flex: 1" />
              </div>
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="建设单位联系人">
              <div style="display: flex; gap: 8px; align-items: center;">
                <el-select v-model="formData.constructionContactId" placeholder="从通讯录选择" clearable filterable style="width: 140px" @change="(val) => onContactSelect(val, 'construction')">
                  <el-option v-for="c in constructionContacts" :key="c.contactId || c.id" :label="c.name" :value="c.contactId || c.id" />
                </el-select>
                <el-input v-model="formData.constructionContactName" placeholder="姓名" style="flex: 1" />
                <el-input v-model="formData.constructionContactPhone" placeholder="电话" style="flex: 1" />
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="领队联系人">
              <div style="display: flex; gap: 8px; align-items: center;">
                <el-select v-model="formData.teamLeaderContactId" placeholder="从通讯录选择" clearable filterable style="width: 140px" @change="(val) => onContactSelect(val, 'teamLeader')">
                  <el-option v-for="c in thirdPartyContacts" :key="c.contactId || c.id" :label="c.name" :value="c.contactId || c.id" />
                </el-select>
                <el-input v-model="formData.teamLeaderContactName" placeholder="姓名" style="flex: 1" />
                <el-input v-model="formData.teamLeaderContactPhone" placeholder="电话" style="flex: 1" />
              </div>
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
                :shortcuts="dateShortcuts"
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
                <el-option v-for="s in siteStatusOptions" :key="s.value" :label="s.label" :value="s.value" />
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
                :shortcuts="dateShortcuts"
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
  :deep(.el-card) {
    background: var(--glass-bg);
    backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
    border: 1px solid var(--glass-border);
    box-shadow: var(--shadow-glass), var(--glass-inner-glow);
    border-radius: 20px;
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;

    span {
      font-size: 24px;
      font-weight: 800;
      color: hsl(var(--foreground));
    }
  }

  .project-form {
    max-width: 900px;

    :deep(.el-divider__text) {
      font-size: 16px;
      font-weight: 700;
      color: hsl(var(--foreground));
      background: var(--glass-bg);
      padding: 0 16px;
    }

    :deep(.el-divider::before),
    :deep(.el-divider::after) {
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.15);
    }

    :deep(.el-form-item__label) {
      font-weight: 600;
      color: hsl(var(--foreground));
    }
  }

  // 表单操作按钮区域
  :deep(.el-form-item:last-child) {
    .el-button {
      border-radius: 12px;
      padding: 10px 24px;
    }
  }
}

// 暗色模式
:global(html.dark) {
  .project-edit-page {
    :deep(.el-card) {
      background: var(--glass-bg);
      border-color: var(--glass-border);
    }

    .project-form {
      :deep(.el-divider__text) {
        background: var(--glass-bg);
      }
    }
  }
}
</style>
