<!-- 通讯录 — 联系人CRUD + 搜索排序 + Excel/文本批量导入 -->
<script setup>
import { ref, reactive, onMounted, computed, toRaw } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getAddressBookList, addContact, updateContact, deleteContact, importContacts, importContactsExcel } from '../../api/addressBook'

const loading = ref(false)
const tableLoading = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('添加联系人')
const isEdit = ref(false)
const currentContactId = ref(null)

// 搜索关键词
const searchKeyword = ref('')

// 选中单位
const selectedUnit = ref('')

// 排序状态
const sortState = reactive({ prop: 'name', order: 'ascending' })
const formRef = ref(null)

// 联系人类型选项
const typeOptions = [
  { value: 0, label: '未分类' },
  { value: 1, label: '委托单位' },
  { value: 2, label: '地方文保部门' },
  { value: 3, label: '第三方单位' },
  { value: 4, label: '建设单位' }
]
const getTypeLabel = (type) => typeOptions.find(t => t.value === type)?.label || '未分类'

// 表单数据
const formData = reactive({
  name: '',
  unit: '',
  phone: '',
  email: '',
  remark: '',
  type: 0
})

// 表单规则
const formRules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  unit: [{ required: true, message: '请输入单位', trigger: 'blur' }]
}

// 通讯录列表
const contactList = ref([])

// 分页
const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

// 所有单位列表（用于筛选）
const allContacts = ref([])
const unitList = computed(() => {
  const units = new Set()
  allContacts.value.forEach(contact => {
    if (contact.unit) {
      units.add(contact.unit)
    }
  })
  return Array.from(units).sort()
})

// 获取通讯录列表
const fetchContactList = async (showLoading = true) => {
  if (showLoading) {
    tableLoading.value = true
  }

  try {
    const params = {
      page: 1,
      pageSize: 1000, // 获取所有数据用于筛选
      keyword: searchKeyword.value
    }

    const res = await getAddressBookList(params)
    const list = res.data || []
    allContacts.value = list

    // 按单位筛选
    let filtered = list
    if (selectedUnit.value) {
      filtered = list.filter(item => item.unit === selectedUnit.value)
    }

    // 前端排序
    if (sortState.prop) {
      filtered = [...filtered].sort((a, b) => {
        const valA = (a[sortState.prop] || '').toString().toLowerCase()
        const valB = (b[sortState.prop] || '').toString().toLowerCase()
        let result = valA.localeCompare(valB, 'zh-CN')
        if (sortState.order === 'descending') result = -result
        return result
      })
    }

    // 分页
    const total = filtered.length
    const pages = Math.ceil(total / pagination.pageSize)
    const start = (pagination.page - 1) * pagination.pageSize
    const end = start + pagination.pageSize
    contactList.value = filtered.slice(start, end)
    pagination.total = total
  } catch (error) {
    console.error('获取通讯录失败:', error)
    contactList.value = []
  } finally {
    tableLoading.value = false
  }
}

// 单位筛选变化
const handleUnitChange = () => {
  pagination.page = 1
  fetchContactList()
}

// 搜索
const handleSearch = () => {
  pagination.page = 1
  fetchContactList()
}

// 重置搜索
const handleReset = () => {
  searchKeyword.value = ''
  selectedUnit.value = ''
  pagination.page = 1
  fetchContactList()
}

// 排序变化
const handleSortChange = ({ prop, order }) => {
  sortState.prop = prop || ''
  sortState.order = order || ''
  fetchContactList()
}

// 分页变化
const handlePageChange = (page) => {
  pagination.page = page
  fetchContactList()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchContactList()
}

// 打开添加弹窗
const handleAdd = () => {
  isEdit.value = false
  dialogTitle.value = '添加联系人'
  resetForm()
  dialogVisible.value = true
}

// 打开编辑弹窗
const handleEdit = (row) => {
  isEdit.value = true
  dialogTitle.value = '编辑联系人'
  currentContactId.value = row.id
  formData.name = row.name
  formData.unit = row.unit
  formData.phone = row.phone || ''
  formData.email = row.email || ''
  formData.remark = row.remark || ''
  formData.type = row.type || 0
  dialogVisible.value = true
}

// 重置表单
const resetForm = () => {
  formData.name = ''
  formData.unit = ''
  formData.phone = ''
  formData.email = ''
  formData.remark = ''
  formData.type = 0
}

// 提交表单
const handleSubmit = async () => {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
    const submitData = { ...toRaw(formData) }
    if (isEdit.value) {
      await updateContact(currentContactId.value, submitData)
      ElMessage.success('更新成功')
    } else {
      await addContact(submitData)
      ElMessage.success('添加成功')
    }
    dialogVisible.value = false
    fetchContactList()
  } catch (error) {
    if (error !== false) {
      ElMessage.error(isEdit.value ? '更新失败' : '添加失败')
    }
  }
}

// 删除联系人
const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定要删除联系人"${row.name}"吗？`, '提示', {
      type: 'warning'
    })
    await deleteContact(row.id)
    ElMessage.success('删除成功')
    fetchContactList()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败')
    }
  }
}

// 批量导入
const importDialogVisible = ref(false)
const importLoading = ref(false)
const importText = ref('')
const importMode = ref('excel') // 'excel' 或 'text'
const importFile = ref(null)
const templateDownloading = ref(false)
const importProgress = ref(0)

const handleImport = () => {
  importDialogVisible.value = true
  importText.value = ''
  importFile.value = null
  importMode.value = 'excel'
  importProgress.value = 0
}

// 下载通讯录导入模板
const handleDownloadTemplate = () => {
  templateDownloading.value = true
  try {
    const link = document.createElement('a')
    link.href = '/api/address-book/template'
    link.download = '通讯录导入模板.xlsx'
    link.click()
    ElMessage.success('模板下载已开始')
  } catch (error) {
    ElMessage.error('下载模板失败')
  } finally {
    templateDownloading.value = false
  }
}

// 处理Excel文件选择
const handleImportFileChange = (file) => {
  if (!file) return
  const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls')
  if (!isExcel) {
    ElMessage.error('只能上传 Excel 文件（.xlsx 或 .xls）')
    return false
  }
  importFile.value = file.raw
  return false
}

const handleImportFileRemove = () => {
  importFile.value = null
}

// 执行导入
const doImport = async () => {
  if (importMode.value === 'excel') {
    // Excel 文件上传导入
    if (!importFile.value) {
      ElMessage.warning('请先选择要导入的 Excel 文件')
      return
    }
    importLoading.value = true
    importProgress.value = 0
    try {
      const formData = new FormData()
      formData.append('file', importFile.value)
      const res = await importContactsExcel(formData, (progressEvent) => {
        if (progressEvent.total > 0) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total)
          importProgress.value = Math.min(percent, 99)
        }
      })
      importProgress.value = 100
      ElMessage.success(res.message || '导入完成')
      importDialogVisible.value = false
      fetchContactList()
    } catch (error) {
      ElMessage.error('导入失败：' + (error.message || '未知错误'))
    } finally {
      importLoading.value = false
    }
  } else {
    // 文本粘贴导入
    if (!importText.value.trim()) {
      ElMessage.warning('请输入联系人数据')
      return
    }
    importLoading.value = true
    try {
      const lines = importText.value.trim().split('\n').filter(l => l.trim())
      const contacts = lines.map(line => {
        const parts = line.split(',').map(s => s.trim())
        return {
          name: parts[0] || '',
          unit: parts[1] || '',
          phone: parts[2] || '',
          email: parts[3] || '',
          remark: parts[4] || ''
        }
      }).filter(c => c.name)

      if (contacts.length === 0) {
        ElMessage.warning('未解析到有效联系人数据')
        return
      }

      const res = await importContacts({ contacts })
      ElMessage.success(res.message || `成功导入 ${contacts.length} 个联系人`)
      importDialogVisible.value = false
      fetchContactList()
    } catch (error) {
      ElMessage.error('导入失败：' + (error.message || '未知错误'))
    } finally {
      importLoading.value = false
    }
  }
}

onMounted(() => {
  fetchContactList()
})
</script>

<template>
  <div class="address-book-page">
    <!-- 页面标题区 -->
    <div class="page-header">
      <div class="page-title">通讯录</div>
      <div class="page-actions">
        <el-button @click="handleImport">
          <el-icon><Upload /></el-icon>
          批量导入
        </el-button>
        <el-button type="primary" @click="handleAdd">
          <el-icon><Plus /></el-icon>
          添加联系人
        </el-button>
      </div>
    </div>

    <!-- 搜索区 -->
    <div class="search-container">
      <el-input
        v-model="searchKeyword"
        placeholder="搜索姓名、单位、电话"
        clearable
        class="search-input"
        @keyup.enter="handleSearch"
        @clear="handleReset"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-select
        v-model="selectedUnit"
        placeholder="按单位筛选"
        clearable
        class="unit-select"
        @change="handleUnitChange"
      >
        <el-option
          v-for="unit in unitList"
          :key="unit"
          :label="unit"
          :value="unit"
        />
      </el-select>
      <el-button type="primary" @click="handleSearch">搜索</el-button>
      <el-button @click="handleReset">重置</el-button>
    </div>

    <!-- 表格区 -->
    <div class="table-container">
      <el-table
        v-loading="tableLoading"
        :data="contactList"
        stripe
        style="width: 100%"
        :default-sort="{ prop: 'name', order: 'ascending' }"
        @sort-change="handleSortChange"
      >
        <el-table-column prop="name" label="姓名" width="120" sortable />
        <el-table-column label="类型" width="120" sortable>
          <template #default="{ row }">
            <el-tag :type="row.type === 1 ? '' : row.type === 2 ? 'success' : row.type === 3 ? 'warning' : row.type === 4 ? 'danger' : 'info'" size="small">
              {{ getTypeLabel(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="unit" label="单位" min-width="250" sortable />
        <el-table-column prop="phone" label="电话" width="150" sortable />
        <el-table-column prop="email" label="邮箱" width="200" />
        <el-table-column prop="remark" label="备注" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleEdit(row)">编辑</el-button>
            <el-button type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination-container">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </div>

    <!-- 添加/编辑弹窗 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="500px"
      @close="resetForm"
    >
      <el-form
        ref="formRef"
        :model="formData"
        :rules="formRules"
        label-width="80px"
      >
        <el-form-item label="姓名" prop="name">
          <el-input v-model="formData.name" placeholder="请输入姓名" />
        </el-form-item>
        <el-form-item label="类型" prop="type">
          <el-select v-model="formData.type" placeholder="请选择类型" style="width: 100%">
            <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="单位" prop="unit">
          <el-input v-model="formData.unit" placeholder="请输入单位" />
        </el-form-item>
        <el-form-item label="电话" prop="phone">
          <el-input v-model="formData.phone" placeholder="请输入电话" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="formData.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="formData.remark"
            type="textarea"
            :rows="3"
            placeholder="请输入备注"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 批量导入弹窗 -->
    <el-dialog v-model="importDialogVisible" title="批量导入联系人" width="640px" :close-on-click-modal="false">
      <div class="import-contact-container">
        <!-- 步骤提示 -->
        <div class="import-steps">
          <div class="step-item">
            <span class="step-num">1</span>
            <span class="step-text">下载模板</span>
          </div>
          <div class="step-arrow">→</div>
          <div class="step-item">
            <span class="step-num">2</span>
            <span class="step-text">填写数据</span>
          </div>
          <div class="step-arrow">→</div>
          <div class="step-item">
            <span class="step-num">3</span>
            <span class="step-text">上传导入</span>
          </div>
        </div>

        <!-- 下载模板 -->
        <div class="template-section">
          <div class="template-info">
            <el-icon :size="20" color="#2D5B99"><Document /></el-icon>
            <div class="template-detail">
              <span class="template-name">通讯录导入模板.xlsx</span>
              <span class="template-desc">包含字段说明和示例数据，按格式填写后上传</span>
            </div>
          </div>
          <el-button type="primary" plain :loading="templateDownloading" @click="handleDownloadTemplate">
            <el-icon><Download /></el-icon>
            下载模板
          </el-button>
        </div>

        <!-- 导入方式切换 -->
        <el-radio-group v-model="importMode" style="margin-bottom: 16px;">
          <el-radio-button value="excel">Excel 上传</el-radio-button>
          <el-radio-button value="text">文本粘贴</el-radio-button>
        </el-radio-group>

        <!-- Excel上传模式 -->
        <div v-if="importMode === 'excel'" class="upload-section">
          <el-upload
            :auto-upload="false"
            :limit="1"
            accept=".xlsx,.xls"
            :on-change="handleImportFileChange"
            :on-remove="handleImportFileRemove"
            drag
          >
            <el-icon style="font-size: 40px; color: #C0C4CC; margin-bottom: 8px;"><UploadFilled /></el-icon>
            <div style="color: #606266; font-size: 14px;">将 Excel 文件拖到此处，或点击选择</div>
            <div style="font-size: 12px; color: #909399; margin-top: 4px;">支持 .xlsx / .xls，不超过 10MB</div>
          </el-upload>
        </div>

        <!-- 文本粘贴模式 -->
        <div v-else>
          <div style="margin-bottom: 8px; color: #909399; font-size: 13px;">
            每行一个联系人，格式：姓名,单位,电话,邮箱,备注（用英文逗号分隔）
          </div>
          <el-input
            v-model="importText"
            type="textarea"
            :rows="8"
            placeholder="张三,浙江省文物考古研究所,13800138000,zhangsan@example.com,负责杭州"
          />
        </div>

        <!-- 格式说明 -->
        <div class="format-tips">
          <div class="tips-title">
            <el-icon :size="14"><InfoFilled /></el-icon>
            填写说明
          </div>
          <ul class="tips-list">
            <li><b>姓名</b>和<b>单位</b>为必填项</li>
            <li>电话如有多个，用分号分隔，如：13800138000;0571-88888888</li>
            <li>Excel模板中有示例数据，上传前请删除示例行</li>
          </ul>
        </div>

        <!-- 导入进度 -->
        <div v-if="importProgress > 0" class="progress-section">
          <el-progress
            :percentage="importProgress"
            :status="importProgress === 100 ? 'success' : undefined"
            :stroke-width="10"
          />
          <span class="progress-text">{{ importProgress === 100 ? '导入完成' : '正在上传...' }}</span>
        </div>
      </div>

      <template #footer>
        <el-button @click="importDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="importLoading"
          :disabled="importMode === 'excel' ? !importFile : !importText.trim()"
          @click="doImport"
        >
          导入
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.address-book-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: hsl(0 0% 100% / 0.58);
  backdrop-filter: saturate(180%) blur(24px);
  -webkit-backdrop-filter: saturate(180%) blur(24px);
  border: 1px solid hsl(0 0% 100% / 0.50);
  border-radius: 20px;
  padding: 24px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;

  .page-title {
    font-size: 24px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    position: relative;
    padding-left: 14px;
    letter-spacing: -0.02em;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 4px;
      height: 24px;
      background: linear-gradient(
        180deg,
        hsl(var(--primary-h) var(--primary-s) var(--primary-l)),
        hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) + 10%))
      );
      border-radius: 2px;
    }
  }

  .page-actions {
    display: flex;
    gap: 10px;
  }
}

.search-container {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
  padding: 16px;
  background: hsl(0 0% 100% / 0.40);
  backdrop-filter: saturate(180%) blur(16px);
  -webkit-backdrop-filter: saturate(180%) blur(16px);
  border: 1px solid hsl(0 0% 100% / 0.50);
  border-radius: 16px;
  box-shadow: 0 2px 8px hsl(0 0% 0% / 0.03), var(--glass-inner-glow);

  .search-input {
    width: 240px;
  }

  .unit-select {
    width: 220px;
  }
}

.table-container {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.el-table) {
    flex: 1;

    &::before, &::after {
      display: none;
    }

    .el-table__header-wrapper th {
      background: hsl(230 15% 96% / 0.60) !important;
      color: hsl(220 9% 46%);
      font-weight: 700;
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid hsl(220 13% 91% / 0.5);
    }

    td {
      border-bottom: 1px solid hsl(220 13% 91% / 0.35);
    }

    .el-table__row:hover > td {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.04) !important;
    }

    .el-table__cell.gutter {
      background: transparent;
    }
  }
}

.pagination-container {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
  padding-top: 12px;
}
</style>

<style scoped lang="scss">
// Import dialog styles
.import-contact-container {
  .import-steps {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 14px 24px;
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
    backdrop-filter: saturate(180%) blur(12px);
    -webkit-backdrop-filter: saturate(180%) blur(12px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    border-radius: 16px;
    margin-bottom: 18px;

    .step-item {
      display: flex;
      align-items: center;
      gap: 8px;

      .step-num {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
        color: hsl(0 0% 100%);
        font-size: 13px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .step-text {
        font-size: 14px;
        color: hsl(224 71% 4%);
        font-weight: 500;
      }
    }

    .step-arrow {
      color: hsl(220 9% 80%);
      font-size: 18px;
    }
  }

  .template-section {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    background: hsl(0 0% 100% / 0.50);
    backdrop-filter: saturate(180%) blur(12px);
    -webkit-backdrop-filter: saturate(180%) blur(12px);
    border: 1px solid hsl(0 0% 100% / 0.55);
    border-radius: 16px;
    box-shadow: 0 2px 8px hsl(0 0% 0% / 0.03);
    margin-bottom: 18px;

    .template-info {
      display: flex;
      align-items: center;
      gap: 12px;

      .template-detail {
        display: flex;
        flex-direction: column;
        gap: 2px;

        .template-name {
          font-size: 14px;
          font-weight: 500;
          color: hsl(224 71% 4%);
        }

        .template-desc {
          font-size: 12px;
          color: hsl(220 9% 46%);
        }
      }
    }
  }

  .upload-section {
    margin-bottom: 12px;
  }

  .format-tips {
    padding: 12px 16px;
    background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.08);
    border: 1px solid hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.20);
    border-radius: 12px;
    margin-top: 14px;

    .tips-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
      color: hsl(var(--warning-h) calc(var(--warning-s) - 10%) calc(var(--warning-l) - 15%));
      margin-bottom: 6px;
    }

    .tips-list {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
      color: hsl(var(--warning-h) calc(var(--warning-s) - 10%) calc(var(--warning-l) - 15%));
      line-height: 2;

      b {
        color: hsl(var(--warning-h) var(--warning-s) calc(var(--warning-l) - 10%));
      }
    }
  }

  .progress-section {
    margin-top: 14px;

    .progress-text {
      display: block;
      text-align: center;
      margin-top: 8px;
      font-size: 12px;
      color: hsl(220 9% 46%);
    }
  }
}

// ========== Dark mode ==========
:global(html.dark) {
  .address-book-page {
    background: var(--glass-bg);
    border-color: var(--glass-border);
  }

  .page-header .page-title {
    color: hsl(210 40% 98%);
  }

  .search-container {
    background: hsl(230 25% 14% / 0.45);
    border-color: var(--glass-border);
  }

  .import-contact-container {
    .import-steps {
      background: hsl(230 25% 14% / 0.45);
      border-color: var(--glass-border);

      .step-text { color: hsl(210 40% 98%); }
      .step-arrow { color: hsl(218 18% 45%); }
    }

    .template-section {
      background: hsl(230 25% 14% / 0.45);
      border-color: var(--glass-border);

      .template-name { color: hsl(210 40% 98%); }
      .template-desc { color: hsl(218 18% 58%); }
    }

    .format-tips {
      background: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.12);
      border-color: hsl(var(--warning-h) var(--warning-s) var(--warning-l) / 0.25);
    }
  }
}
</style>
