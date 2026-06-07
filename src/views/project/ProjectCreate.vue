<!-- 新建项目 — 表单录入 + 浙江省区县级联选择 + 面积金额自动计算 -->
<script setup>
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getProjectTypes, createProject } from '../../api/project'
import { addContact, getAddressBookList } from '../../api/addressBook'
import { getDictionaryByType } from '../../api/dictionary'

const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const formRef = ref(null)

// 项目类型选项
const projectTypeOptions = ref([])
const siteStatusOptions = ref([])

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
  formData[`${type}ContactId`] = contact.contactId || contact.id
  formData[`${type}ContactName`] = contact.name
  formData[`${type}ContactPhone`] = contact.phone || ''
}

// 项目表单数据
const formData = reactive({
  name: '',
  type: 'PROSPECTING',
  typeName: '考古勘探项目',
  commissionTime: '',
  startTime: '',
  endTime: '',
  province: '浙江省',
  city: '',
  district: '',
  address: '',
  area: null,
  remark: '',
  entrustingUnit: '',
  localHeritageOffice: '',
  constructionUnit: '',
  teamLeader: '',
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

// 表单验证
const formRules = {
  name: [
    { required: true, message: '请输入项目名称', trigger: 'blur' },
    { min: 2, max: 100, message: '项目名称长度为2-100个字符', trigger: 'blur' }
  ],
  type: [{ required: true, message: '请选择项目类型', trigger: 'change' }],
  commissionTime: [{ required: true, message: '请选择委托时间', trigger: 'change' }],
  area: [
    { type: 'number', min: 0, message: '面积不能为负数', trigger: 'blur' },
    { type: 'number', message: '面积必须为数字', trigger: 'blur' }
  ],
  province: [{ required: true, message: '请选择省份', trigger: 'change' }],
  city: [{ required: true, message: '请选择城市', trigger: 'change' }]
}

// 获取项目类型
const fetchProjectTypes = async () => {
  try {
    const res = await getProjectTypes()
    if (res.data) {
      projectTypeOptions.value = res.data
    }
  } catch (error) {
    projectTypeOptions.value = [{ id: 'PROSPECTING', name: '考古勘探项目' }]
  }
}

// 自动填充通讯录
const autoFillAddressBook = async () => {
  const contactTypes = [
    { nameKey: 'entrustingContactName', phoneKey: 'entrustingContactPhone', idKey: 'entrustingContactId', remark: '委托单位', fallbackName: formData.entrustingUnit },
    { nameKey: 'localHeritageContactName', phoneKey: 'localHeritageContactPhone', idKey: 'localHeritageContactId', remark: '地方文保所', fallbackName: formData.localHeritageOffice },
    { nameKey: 'constructionContactName', phoneKey: 'constructionContactPhone', idKey: 'constructionContactId', remark: '建设单位', fallbackName: formData.constructionUnit },
    { nameKey: 'teamLeaderContactName', phoneKey: 'teamLeaderContactPhone', idKey: 'teamLeaderContactId', remark: '领队', fallbackName: formData.teamLeader }
  ]

  for (const ct of contactTypes) {
    const name = formData[ct.nameKey] || ct.fallbackName
    const phone = formData[ct.phoneKey]
    const contactId = formData[ct.idKey]
    if (!name) continue

    try {
      if (contactId) {
        // 已有通讯录记录，更新
        const { updateContact } = await import('../../api/addressBook')
        await updateContact(contactId, { name, phone: phone || null })
      } else {
        // 新建通讯录记录
        const result = await addContact({ name, phone: phone || null, remark: ct.remark })
        // 回填 contact_id
        if (result?.data?.contactId) {
          formData[ct.idKey] = result.data.contactId
        }
      }
    } catch (error) {
      console.error('自动填充通讯录失败:', error)
    }
  }
}

// 保存项目（仅保存，不跳转）
const handleSave = async () => {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
    saving.value = true
    const res = await createProject(formData)
    if (res.code === 200) {
      await autoFillAddressBook()
      ElMessage.success('保存成功')
      router.push({ name: 'ProjectList' })
    } else {
      ElMessage.error(res.message || '保存失败')
    }
  } catch (error) {
    console.error('保存失败:', error)
  } finally {
    saving.value = false
  }
}

// 保存并继续新建
const handleSaveAndContinue = async () => {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
    saving.value = true
    const res = await createProject(formData)
    if (res.code === 200) {
      await autoFillAddressBook()
      ElMessage.success('保存成功')

      // 重置表单（保留项目类型）
      formData.name = ''
      formData.commissionTime = ''
      formData.startTime = ''
      formData.endTime = ''
      formData.address = ''
      formData.area = null
      formData.remark = ''
      formData.entrustingUnit = ''
      formData.localHeritageOffice = ''
      formData.constructionUnit = ''
      formData.teamLeader = ''
    } else {
      ElMessage.error(res.message || '保存失败')
    }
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

// 浙江省行政区划数据
const zhejiangRegions = [
  {
    value: '杭州市',
    label: '杭州市',
    children: [
      { value: '上城区', label: '上城区' },
      { value: '下城区', label: '下城区' },
      { value: '西湖区', label: '西湖区' },
      { value: '拱墅区', label: '拱墅区' },
      { value: '江干区', label: '江干区' },
      { value: '滨江区', label: '滨江区' },
      { value: '萧山区', label: '萧山区' },
      { value: '余杭区', label: '余杭区' },
      { value: '临平区', label: '临平区' },
      { value: '钱塘区', label: '钱塘区' },
      { value: '富阳区', label: '富阳区' },
      { value: '临安区', label: '临安区' },
      { value: '桐庐县', label: '桐庐县' },
      { value: '淳安县', label: '淳安县' }
    ]
  },
  {
    value: '宁波市',
    label: '宁波市',
    children: [
      { value: '海曙区', label: '海曙区' },
      { value: '江北区', label: '江北区' },
      { value: '北仑区', label: '北仑区' },
      { value: '镇海区', label: '镇海区' },
      { value: '鄞州区', label: '鄞州区' },
      { value: '奉化区', label: '奉化区' },
      { value: '余姚市', label: '余姚市' },
      { value: '慈溪市', label: '慈溪市' },
      { value: '象山县', label: '象山县' },
      { value: '宁海县', label: '宁海县' }
    ]
  },
  {
    value: '温州市',
    label: '温州市',
    children: [
      { value: '鹿城区', label: '鹿城区' },
      { value: '龙湾区', label: '龙湾区' },
      { value: '瓯海区', label: '瓯海区' },
      { value: '洞头区', label: '洞头区' },
      { value: '瑞安市', label: '瑞安市' },
      { value: '乐清市', label: '乐清市' },
      { value: '龙港市', label: '龙港市' },
      { value: '永嘉县', label: '永嘉县' },
      { value: '平阳县', label: '平阳县' },
      { value: '苍南县', label: '苍南县' },
      { value: '文成县', label: '文成县' },
      { value: '泰顺县', label: '泰顺县' }
    ]
  },
  {
    value: '嘉兴市',
    label: '嘉兴市',
    children: [
      { value: '南湖区', label: '南湖区' },
      { value: '秀洲区', label: '秀洲区' },
      { value: '嘉善县', label: '嘉善县' },
      { value: '海盐县', label: '海盐县' },
      { value: '海宁市', label: '海宁市' },
      { value: '平湖市', label: '平湖市' },
      { value: '桐乡市', label: '桐乡市' }
    ]
  },
  {
    value: '湖州市',
    label: '湖州市',
    children: [
      { value: '吴兴区', label: '吴兴区' },
      { value: '南浔区', label: '南浔区' },
      { value: '德清县', label: '德清县' },
      { value: '长兴县', label: '长兴县' },
      { value: '安吉县', label: '安吉县' }
    ]
  },
  {
    value: '绍兴市',
    label: '绍兴市',
    children: [
      { value: '越城区', label: '越城区' },
      { value: '柯桥区', label: '柯桥区' },
      { value: '上虞区', label: '上虞区' },
      { value: '诸暨市', label: '诸暨市' },
      { value: '嵊州市', label: '嵊州市' },
      { value: '新昌县', label: '新昌县' }
    ]
  },
  {
    value: '金华市',
    label: '金华市',
    children: [
      { value: '婺城区', label: '婺城区' },
      { value: '金东区', label: '金东区' },
      { value: '兰溪市', label: '兰溪市' },
      { value: '义乌市', label: '义乌市' },
      { value: '东阳市', label: '东阳市' },
      { value: '永康市', label: '永康市' },
      { value: '浦江县', label: '浦江县' },
      { value: '武义县', label: '武义县' },
      { value: '磐安县', label: '磐安县' }
    ]
  },
  {
    value: '衢州市',
    label: '衢州市',
    children: [
      { value: '柯城区', label: '柯城区' },
      { value: '衢江区', label: '衢江区' },
      { value: '江山市', label: '江山市' },
      { value: '常山县', label: '常山县' },
      { value: '开化县', label: '开化县' },
      { value: '龙游县', label: '龙游县' }
    ]
  },
  {
    value: '舟山市',
    label: '舟山市',
    children: [
      { value: '定海区', label: '定海区' },
      { value: '普陀区', label: '普陀区' },
      { value: '岱山县', label: '岱山县' },
      { value: '嵊泗县', label: '嵊泗县' }
    ]
  },
  {
    value: '台州市',
    label: '台州市',
    children: [
      { value: '椒江区', label: '椒江区' },
      { value: '黄岩区', label: '黄岩区' },
      { value: '路桥区', label: '路桥区' },
      { value: '临海市', label: '临海市' },
      { value: '温岭市', label: '温岭市' },
      { value: '玉环市', label: '玉环市' },
      { value: '三门县', label: '三门县' },
      { value: '天台县', label: '天台县' },
      { value: '仙居县', label: '仙居县' }
    ]
  },
  {
    value: '丽水市',
    label: '丽水市',
    children: [
      { value: '莲都区', label: '莲都区' },
      { value: '龙泉市', label: '龙泉市' },
      { value: '青田县', label: '青田县' },
      { value: '缙云县', label: '缙云县' },
      { value: '遂昌县', label: '遂昌县' },
      { value: '松阳县', label: '松阳县' },
      { value: '云和县', label: '云和县' },
      { value: '庆元县', label: '庆元县' },
      { value: '景宁畲族自治县', label: '景宁畲族自治县' }
    ]
  }
]

// 监听区域选择变化
const handleRegionChange = (value) => {
  if (value && value.length >= 2) {
    formData.city = value[0]
    formData.district = value[1]
  } else {
    formData.city = ''
    formData.district = ''
  }
}

// 面积变化时自动计算合同金额（面积 * 2.5元）
watch(() => formData.area, (newArea) => {
  if (newArea && newArea > 0) {
    formData.businessProgress.totalAmount = parseFloat((newArea * 2.5).toFixed(2))
  }
})

const fetchSiteStatus = async () => {
  try {
    const res = await getDictionaryByType('勘探状态')
    siteStatusOptions.value = (res.data || []).map(i => ({ label: i.label, value: i.value }))
  } catch (e) { /* fallback */ }
}

onMounted(() => {
  fetchProjectTypes()
  fetchContactList()
  fetchSiteStatus()
})
</script>

<template>
  <div class="project-create-page">
    <el-card v-loading="loading">
      <template #header>
        <div class="card-header">
          <span>新建项目</span>
          <el-button @click="handleBack">返回</el-button>
        </div>
      </template>

      <el-form ref="formRef" :model="formData" :rules="formRules" label-width="140px" class="project-form">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item label="项目名称" prop="name">
              <el-input v-model="formData.name" placeholder="请输入项目名称" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="项目类型" prop="type">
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
          <el-col :span="24">
            <el-form-item label="所在区域">
              <el-cascader
                v-model="formData.location"
                :options="zhejiangRegions"
                placeholder="请选择省市区"
                style="width: 100%"
                :props="{ expandTrigger: 'hover', label: 'label', value: 'value' }"
                @change="handleRegionChange"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-row :gutter="20">
          <el-col :span="24">
            <el-form-item label="详细地址">
              <el-input v-model="formData.address" placeholder="请输入详细地址" />
            </el-form-item>
          </el-col>
        </el-row>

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
          <el-button :loading="saving" @click="handleSaveAndContinue">
            保存并继续
          </el-button>
          <el-button @click="handleBack">取消</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.project-create-page {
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
    max-width: 1000px;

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
  .project-create-page {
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
