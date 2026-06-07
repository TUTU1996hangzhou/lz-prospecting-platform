<!-- 系统设置 — 5个Tab：个性化 / 字典管理 / 用户权限 / 操作日志 / 数据同步（管理员功能） -->
<script setup>
import { ref, reactive, onMounted, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '../../stores/auth'
import DictManagement from './components/DictManagement.vue'
import { getUserList, createUser, updateUser, deleteUser as deleteUserApi, resetPassword } from '../../api/user'
import { getOperationLogs } from '../../api/operationLog'

const authStore = useAuthStore()
const route = useRoute()
const isAdmin = computed(() => authStore.isAdmin)

// ========== 标签页 ==========
const activeTab = ref('appearance')

const tabs = computed(() => {
  const allTabs = [
    { id: 'appearance', name: '个性化', icon: 'Brush' },
    { id: 'dict', name: '字典管理', icon: 'Collection' },
    { id: 'users', name: '用户权限', icon: 'UserFilled' },
    { id: 'logs', name: '操作日志', icon: 'Document' },
    { id: 'sync', name: '数据同步', icon: 'Upload' }
  ]
  return allTabs.filter(t => t.id === 'appearance' || isAdmin.value)
})

// ========== 个性化 ==========
const currentTheme = ref('default')
const isDarkMode = ref(false)
const customCss = ref('')

const themes = [
  { id: 'default', name: '政务蓝', color: '#1D4ED8', desc: '稳重专业' },
  { id: 'nature', name: '自然绿', color: '#16A34A', desc: '清新自然' },
  { id: 'amber', name: '琥珀暖', color: '#D97706', desc: '温暖活力' },
  { id: 'purple', name: '暗夜紫', color: '#7C3AED', desc: '神秘优雅' }
]

// 主题配色方案（含组件级变量全覆盖）
const themeColors = {
  default: {
    c: '#4361EE', l3: '#7895F5', l5: '#A0B4F8', l7: '#C7D3FB', l8: '#D8E0FC', l9: '#EAEEFD', d2: '#3651D4',
    hoverBg: '#EDEFFD', activeBg: '#DDE1FB'
  },
  nature: {
    c: '#16A34A', l3: '#5CBF7A', l5: '#8CD4A2', l7: '#B8E5C5', l8: '#D0EDD8', l9: '#E6F6EB', d2: '#128A3E',
    hoverBg: '#EAF7EE', activeBg: '#D5F0DC'
  },
  amber: {
    c: '#D97706', l3: '#E39F4E', l5: '#ECBE82', l7: '#F4D9B1', l8: '#F8E5CA', l9: '#FCF1E2', d2: '#B86504',
    hoverBg: '#FDF3E6', activeBg: '#FBE7CC'
  },
  purple: {
    c: '#7C3AED', l3: '#A57CF3', l5: '#C4A9F7', l7: '#DED0FA', l8: '#EAE0FC', l9: '#F5F0FD', d2: '#6A30D2',
    hoverBg: '#F1EDFD', activeBg: '#E4DBFB'
  }
}

let themeStyleEl = null

const applyTheme = (themeId) => {
  currentTheme.value = themeId
  const t = themeColors[themeId] || themeColors.default

  if (!themeStyleEl) {
    themeStyleEl = document.createElement('style')
    themeStyleEl.id = 'dynamic-theme-style'
    document.head.appendChild(themeStyleEl)
  }

  // 覆盖所有主色相关的 CSS 变量（Element Plus + 项目自定义）
  themeStyleEl.textContent = `
    html {
      --el-color-primary: ${t.c} !important;
      --el-color-primary-light-3: ${t.l3} !important;
      --el-color-primary-light-5: ${t.l5} !important;
      --el-color-primary-light-7: ${t.l7} !important;
      --el-color-primary-light-8: ${t.l8} !important;
      --el-color-primary-light-9: ${t.l9} !important;
      --el-color-primary-dark-2: ${t.d2} !important;

      --el-button-bg-color: ${t.c} !important;
      --el-button-border-color: ${t.c} !important;
      --el-button-hover-bg-color: ${t.d2} !important;
      --el-button-hover-border-color: ${t.d2} !important;
      --el-button-active-bg-color: ${t.d2} !important;
      --el-button-active-border-color: ${t.d2} !important;

      --el-menu-active-color: ${t.c} !important;
      --el-menu-hover-bg-color: ${t.hoverBg} !important;
      --el-menu-hover-text-color: ${t.c} !important;

      --el-checkbox-checked-bg-color: ${t.c} !important;
      --el-checkbox-checked-input-border-color: ${t.c} !important;
      --el-checkbox-checked-text-color: ${t.c} !important;

      --el-switch-on-color: ${t.c} !important;

      --el-input-focus-border-color: ${t.c} !important;
      --el-select-input-focus-border-color: ${t.c} !important;

      --el-link-text-color: ${t.c} !important;
      --el-link-hover-text-color: ${t.l3} !important;

      --el-tag-bg-color: ${t.l9} !important;
      --el-tag-border-color: ${t.l7} !important;
      --el-tag-text-color: ${t.c} !important;

      --el-pagination-hover-color: ${t.c} !important;

      --el-datepicker-active-color: ${t.c} !important;
      --el-datepicker-hover-text-color: ${t.c} !important;

      --el-slider-main-bg-color: ${t.c} !important;
      --el-rate-outline-color: ${t.l7} !important;

      --theme-primary: ${t.c} !important;
      --theme-primary-hover: ${t.d2} !important;
      --theme-primary-active: ${t.d2} !important;
      --theme-primary-light: ${t.l9} !important;
      --theme-primary-lighter: ${t.l7} !important;
      --theme-primary-rgb: ${parseInt(t.c.slice(1,3),16)}, ${parseInt(t.c.slice(3,5),16)}, ${parseInt(t.c.slice(5,7),16)} !important;
    }
  `
  document.documentElement.setAttribute('data-theme', themeId)
  localStorage.setItem('theme_preference', themeId)
  ElMessage.success(`已切换为${themes.find(t2 => t2.id === themeId)?.name || '默认'}主题`)
}

const toggleDarkMode = (val) => {
  isDarkMode.value = val
  if (val) {
    document.documentElement.classList.add('dark')
  } else {
    document.documentElement.classList.remove('dark')
  }
  localStorage.setItem('dark_mode', val ? 'true' : 'false')
}

const applyCustomCss = () => {
  let styleEl = document.getElementById('custom-theme-style')
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = 'custom-theme-style'
    document.head.appendChild(styleEl)
  }
  styleEl.textContent = customCss.value
  localStorage.setItem('custom_css', customCss.value)
  ElMessage.success('自定义样式已应用')
}

const resetCustomCss = () => {
  customCss.value = ''
  const styleEl = document.getElementById('custom-theme-style')
  if (styleEl) styleEl.textContent = ''
  localStorage.removeItem('custom_css')
  ElMessage.success('已重置自定义样式')
}

// ========== 用户管理 ==========
const userList = ref([])
const userLoading = ref(false)
const userDialogVisible = ref(false)
const userDialogTitle = ref('添加用户')
const isEditUser = ref(false)
const currentUserId = ref(null)
const userFormRef = ref(null)
const userSearchKeyword = ref('')
const userSearchRole = ref('')
const userSearchStatus = ref('')
const userPagination = reactive({ page: 1, pageSize: 10, total: 0 })

const userFormData = reactive({
  username: '', password: '', name: '', phone: '', email: '', role: 'USER', roleName: '普通用户'
})

const userFormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  role: [{ required: true, message: '请选择角色', trigger: 'change' }]
}

const roleOptions = [
  { value: 'ADMIN', label: '系统管理员' },
  { value: 'USER', label: '普通用户' }
]

const fetchUserList = async () => {
  userLoading.value = true
  try {
    const res = await getUserList({
      page: userPagination.page,
      pageSize: userPagination.pageSize,
      keyword: userSearchKeyword.value,
      role: userSearchRole.value,
      status: userSearchStatus.value
    })
    userList.value = res.data?.records || []
    userPagination.total = res.data?.total || 0
  } catch (e) { console.error('获取用户列表失败', e) }
  finally { userLoading.value = false }
}

const resetUserForm = () => {
  Object.assign(userFormData, { username: '', password: '', name: '', phone: '', email: '', role: 'USER', roleName: '普通用户' })
}

const handleAddUser = () => {
  isEditUser.value = false
  userDialogTitle.value = '添加用户'
  resetUserForm()
  userDialogVisible.value = true
}

const handleEditUser = (row) => {
  isEditUser.value = true
  userDialogTitle.value = '编辑用户'
  currentUserId.value = row.id
  Object.assign(userFormData, {
    username: row.username, password: '', name: row.name,
    phone: row.phone || '', email: row.email || '', role: row.role, roleName: row.roleName
  })
  userDialogVisible.value = true
}

const handleRoleChange = (value) => {
  const role = roleOptions.find(r => r.value === value)
  userFormData.roleName = role ? role.label : ''
}

const handleUserSubmit = async () => {
  if (!userFormRef.value) return
  try {
    await userFormRef.value.validate()
    const data = { ...userFormData }
    if (isEditUser.value) {
      if (!data.password) delete data.password
      await updateUser(currentUserId.value, data)
      ElMessage.success('更新成功')
    } else {
      await createUser(data)
      ElMessage.success('添加成功')
    }
    userDialogVisible.value = false
    fetchUserList()
  } catch (e) {
    if (e !== false) ElMessage.error(isEditUser.value ? '更新失败' : '添加失败')
  }
}

const handleDeleteUser = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除用户"${row.name}"吗？`, '提示', { type: 'warning' })
    await deleteUserApi(row.id)
    ElMessage.success('删除成功')
    fetchUserList()
  } catch (e) { if (e !== 'cancel') ElMessage.error('删除失败') }
}

const handleResetPassword = async (row) => {
  try {
    await ElMessageBox.confirm(`确定重置用户"${row.name}"的密码吗？`, '提示', { type: 'warning' })
    const res = await resetPassword(row.id)
    ElMessage.success('密码已重置为默认密码')
  } catch (e) { if (e !== 'cancel') ElMessage.error('重置密码失败') }
}

const handleToggleStatus = async (row) => {
  try {
    await updateUser(row.id, { status: !row.status })
    ElMessage.success(`用户已${!row.status ? '启用' : '禁用'}`)
    fetchUserList()
  } catch (e) { ElMessage.error('更新状态失败') }
}

// ========== 操作日志 ==========
const logQuery = reactive({
  startDate: '',
  endDate: '',
  operator: '',
  operationType: '',
  targetType: '',
  page: 1,
  pageSize: 20
})
const logList = ref([])
const logTotal = ref(0)
const logLoading = ref(false)

const logTypeLabels = {
  LOGIN: '登录', LOGOUT: '登出', CREATE: '创建', UPDATE: '更新',
  DELETE: '删除', ARCHIVE: '归档', UNARCHIVE: '取消归档',
  BATCH_ARCHIVE: '批量归档', BATCH_DELETE: '批量删除',
  BATCH_EXPORT: '批量导出', RESET_PASSWORD: '重置密码'
}

const logTypeTags = {
  LOGIN: 'info', LOGOUT: 'info', CREATE: 'success',
  UPDATE: 'warning', DELETE: 'danger', ARCHIVE: '',
  UNARCHIVE: 'warning', BATCH_ARCHIVE: '', BATCH_DELETE: 'danger',
  BATCH_EXPORT: 'primary', RESET_PASSWORD: 'warning'
}

function logTypeLabel(type) {
  return logTypeLabels[type] || type
}

function logTypeTag(type) {
  return logTypeTags[type] || 'info'
}

async function fetchLogs() {
  logLoading.value = true
  try {
    const res = await getOperationLogs(logQuery)
    logList.value = res.data?.records || []
    logTotal.value = res.data?.total || 0
  } catch (err) {
    console.error('获取操作日志失败:', err)
  } finally {
    logLoading.value = false
  }
}

function resetLogQuery() {
  logQuery.startDate = ''
  logQuery.endDate = ''
  logQuery.operator = ''
  logQuery.operationType = ''
  logQuery.targetType = ''
  logQuery.page = 1
  fetchLogs()
}

// 切换标签页时自动加载
watch(activeTab, (val) => {
  if (val === 'logs') {
    logQuery.page = 1
    fetchLogs()
  }
})

// ========== 初始化 ==========
onMounted(() => {
  // 支持通过 query 参数或路由名称指定初始 tab
  if (route.query.tab === 'dict' || route.name === 'DictManagement') {
    activeTab.value = 'dict'
  }

  // 预加载用户列表（管理员）
  if (isAdmin.value) fetchUserList()
  // 恢复主题
  const savedTheme = localStorage.getItem('theme_preference') || 'default'
  currentTheme.value = savedTheme
  applyTheme(savedTheme)

  // 恢复暗色模式
  const savedDark = localStorage.getItem('dark_mode') === 'true'
  if (savedDark) {
    isDarkMode.value = true
    document.documentElement.classList.add('dark')
  }

  // 恢复自定义CSS
  const savedCss = localStorage.getItem('custom_css') || ''
  customCss.value = savedCss
  if (savedCss) {
    let styleEl = document.getElementById('custom-theme-style')
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = 'custom-theme-style'
      document.head.appendChild(styleEl)
    }
    styleEl.textContent = savedCss
  }

})
</script>

<template>
  <div class="settings-page animate-fade-in">
    <h2 class="page-title">系统设置</h2>

    <!-- 标签页导航 -->
    <div class="tabs-nav">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        :class="['tab-btn', { active: activeTab === tab.id }]"
        @click="activeTab = tab.id"
      >
        <el-icon><component :is="tab.icon" /></el-icon>
        {{ tab.name }}
      </button>
    </div>

    <!-- ========== 个性化 ========== -->
    <div v-if="activeTab === 'appearance'" class="tab-content">
      <div class="settings-section">
        <div class="section-header">
          <el-icon :size="20"><Moon /></el-icon>
          <h3>外观模式</h3>
        </div>
        <div class="dark-mode-toggle">
          <div class="toggle-info">
            <span class="toggle-label">深色模式</span>
            <span class="toggle-desc">降低屏幕亮度，保护眼睛</span>
          </div>
          <el-switch v-model="isDarkMode" @change="toggleDarkMode" active-text="深色" inactive-text="浅色" size="large" />
        </div>
      </div>

      <div class="settings-section">
        <div class="section-header">
          <el-icon :size="20"><Brush /></el-icon>
          <h3>主题色彩</h3>
        </div>
        <div class="theme-grid">
          <div v-for="theme in themes" :key="theme.id" :class="['theme-item', { active: currentTheme === theme.id }]" @click="applyTheme(theme.id)">
            <div class="theme-circle" :style="{ background: theme.color }">
              <el-icon v-if="currentTheme === theme.id" :size="16" color="#fff"><Check /></el-icon>
            </div>
            <span class="theme-name">{{ theme.name }}</span>
            <span class="theme-desc">{{ theme.desc }}</span>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="section-header">
          <el-icon :size="20"><Edit /></el-icon>
          <h3>自定义样式</h3>
          <a href="https://tweakcn.com/editor/theme" target="_blank" rel="noreferrer" class="external-link">在线编辑器 <el-icon><Link /></el-icon></a>
        </div>
        <p class="section-hint">高级用户可粘贴自定义 CSS 变量来覆盖主题样式</p>
        <el-input v-model="customCss" type="textarea" :rows="6" placeholder=":root { --theme-primary: #FF6B6B; }" class="custom-css-input" />
        <div class="css-actions">
          <el-button @click="resetCustomCss" plain>重置</el-button>
          <el-button type="primary" @click="applyCustomCss">应用样式</el-button>
        </div>
      </div>
    </div>

    <!-- ========== 字典管理 ========== -->
    <DictManagement v-if="activeTab === 'dict' && isAdmin" />

    <!-- ========== 用户权限 ========== -->
    <div v-if="activeTab === 'users' && isAdmin" class="tab-content">
      <div class="settings-section" v-loading="userLoading">
        <div class="user-header">
          <div class="section-header" style="margin-bottom:0;padding-bottom:0;border:none">
            <el-icon :size="20"><UserFilled /></el-icon>
            <h3>用户权限管理</h3>
          </div>
          <el-button type="primary" @click="handleAddUser">
            <el-icon style="margin-right:4px"><Plus /></el-icon>添加用户
          </el-button>
        </div>

        <!-- 搜索 -->
        <div class="user-search">
          <el-input v-model="userSearchKeyword" placeholder="搜索用户名、姓名" clearable class="search-input" @keyup.enter="fetchUserList" />
          <el-select v-model="userSearchRole" placeholder="角色" clearable style="width:130px">
            <el-option v-for="r in roleOptions" :key="r.value" :label="r.label" :value="r.value" />
          </el-select>
          <el-button type="primary" @click="userPagination.page=1;fetchUserList()">搜索</el-button>
          <el-button @click="userSearchKeyword='';userSearchRole='';userPagination.page=1;fetchUserList()">重置</el-button>
        </div>

        <!-- 表格 -->
        <el-table :data="userList" stripe>
          <el-table-column prop="username" label="用户名" width="120" />
          <el-table-column prop="name" label="姓名" width="100" />
          <el-table-column prop="phone" label="电话" width="130" />
          <el-table-column prop="email" label="邮箱" min-width="180" />
          <el-table-column prop="roleName" label="角色" width="100">
            <template #default="{ row }">
              <el-tag :type="row.role==='ADMIN'?'danger':'primary'" size="small">{{ row.roleName }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="80">
            <template #default="{ row }">
              <el-tag :type="row.status?'success':'info'" size="small">{{ row.status?'启用':'禁用' }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" min-width="280">
            <template #default="{ row }">
              <el-button type="primary" link @click="handleEditUser(row)">编辑</el-button>
              <el-button :type="row.status?'warning':'success'" link @click="handleToggleStatus(row)">{{ row.status?'禁用':'启用' }}</el-button>
              <el-button type="warning" link @click="handleResetPassword(row)">重置密码</el-button>
              <el-button type="danger" link @click="handleDeleteUser(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pagination-container" style="margin-top:12px">
          <el-pagination
            v-model:current-page="userPagination.page"
            v-model:page-size="userPagination.pageSize"
            :page-sizes="[10, 20, 50]"
            :total="userPagination.total"
            layout="total, sizes, prev, pager, next"
            @size-change="fetchUserList"
            @current-change="fetchUserList"
          />
        </div>
      </div>
    </div>

    <!-- 用户弹窗 -->
    <el-dialog v-model="userDialogVisible" :title="userDialogTitle" width="500px" @close="resetUserForm">
      <el-form ref="userFormRef" :model="userFormData" :rules="userFormRules" label-width="80px">
        <el-form-item label="用户名" prop="username">
          <el-input v-model="userFormData.username" :disabled="isEditUser" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item label="密码" :prop="isEditUser?'':'password'">
          <el-input v-model="userFormData.password" type="password" show-password :placeholder="isEditUser?'留空不修改密码':'请输入密码'" />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="userFormData.name" placeholder="请输入姓名" />
        </el-form-item>
        <el-form-item label="电话">
          <el-input v-model="userFormData.phone" placeholder="请输入电话" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="userFormData.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-select v-model="userFormData.role" placeholder="请选择角色" style="width:100%" @change="handleRoleChange">
            <el-option v-for="r in roleOptions" :key="r.value" :label="r.label" :value="r.value" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="userDialogVisible=false">取消</el-button>
        <el-button type="primary" @click="handleUserSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- ========== 操作日志 ========== -->
    <div v-if="activeTab === 'logs' && isAdmin" class="tab-content">
      <div class="settings-section">
        <div class="section-header">
          <el-icon :size="20"><Document /></el-icon>
          <h3>操作日志</h3>
        </div>

        <!-- 筛选条件 -->
        <div class="log-filters">
          <el-date-picker
            v-model="logQuery.startDate"
            type="date"
            placeholder="开始日期"
            value-format="YYYY-MM-DD"
            clearable
            style="width: 160px"
          />
          <el-date-picker
            v-model="logQuery.endDate"
            type="date"
            placeholder="结束日期"
            value-format="YYYY-MM-DD"
            clearable
            style="width: 160px"
          />
          <el-select v-model="logQuery.operationType" placeholder="操作类型" clearable style="width: 140px">
            <el-option label="登录" value="LOGIN" />
            <el-option label="登出" value="LOGOUT" />
            <el-option label="创建" value="CREATE" />
            <el-option label="更新" value="UPDATE" />
            <el-option label="删除" value="DELETE" />
            <el-option label="归档" value="ARCHIVE" />
            <el-option label="取消归档" value="UNARCHIVE" />
            <el-option label="批量归档" value="BATCH_ARCHIVE" />
            <el-option label="批量删除" value="BATCH_DELETE" />
            <el-option label="批量导出" value="BATCH_EXPORT" />
            <el-option label="重置密码" value="RESET_PASSWORD" />
          </el-select>
          <el-select v-model="logQuery.targetType" placeholder="操作对象" clearable style="width: 130px">
            <el-option label="项目" value="PROJECT" />
            <el-option label="事件" value="EVENT" />
            <el-option label="附件" value="ATTACHMENT" />
            <el-option label="联系人" value="CONTACT" />
            <el-option label="用户" value="USER" />
          </el-select>
          <el-input
            v-model="logQuery.operator"
            placeholder="操作人"
            clearable
            style="width: 140px"
            @keyup.enter="fetchLogs"
          />
          <el-button type="primary" @click="fetchLogs" :loading="logLoading">
            <el-icon><Search /></el-icon>
            查询
          </el-button>
          <el-button @click="resetLogQuery">
            <el-icon><Refresh /></el-icon>
            重置
          </el-button>
        </div>

        <!-- 日志表格 -->
        <el-table
          :data="logList"
          v-loading="logLoading"
          stripe
          style="width: 100%"
          :header-cell-style="{ background: 'transparent' }"
        >
          <el-table-column prop="created_at" label="操作时间" width="180" />
          <el-table-column prop="operator" label="操作人" width="120" />
          <el-table-column prop="operation_type" label="操作类型" width="130">
            <template #default="{ row }">
              <el-tag :type="logTypeTag(row.operation_type)" size="small">
                {{ logTypeLabel(row.operation_type) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="target_type" label="操作对象" width="100" />
          <el-table-column prop="description" label="操作描述" min-width="200" show-overflow-tooltip />
          <el-table-column prop="ip_address" label="IP地址" width="130" />
        </el-table>

        <!-- 分页 -->
        <div class="pagination-wrapper" v-if="logTotal > 0">
          <el-pagination
            v-model:current-page="logQuery.page"
            :page-size="logQuery.pageSize"
            :total="logTotal"
            layout="total, prev, pager, next, jumper"
            @current-change="fetchLogs"
          />
        </div>
      </div>
    </div>

    <!-- ========== 数据同步 ========== -->
    <div v-if="activeTab === 'sync' && isAdmin" class="tab-content">
      <div class="settings-section">
        <div class="section-header">
          <el-icon :size="20"><Upload /></el-icon>
          <h3>数据同步</h3>
        </div>
        <p class="section-hint">请前往项目列表页面使用批量导入/导出功能。</p>
        <div class="shortcut-cards">
          <router-link to="/project-list" class="shortcut-card">
            <el-icon :size="24" color="#1D4ED8"><List /></el-icon>
            <span>项目列表（含导入导出）</span>
            <el-icon><ArrowRight /></el-icon>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
/* ===== Aurora Glass — Settings Page ===== */

.settings-page {
  max-width: 960px;
}

.page-title {
  font-size: 24px;
  font-weight: 800;
  color: hsl(var(--foreground));
  margin: 0 0 20px;
  letter-spacing: -0.02em;
}

/* ===== Tabs Navigation ===== */
.tabs-nav {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid hsl(var(--border));
  margin-bottom: 24px;
  overflow-x: auto;

  &::-webkit-scrollbar {
    display: none;
  }
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border: none;
  background: transparent;
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  border-bottom: 2px solid transparent;
  border-radius: 8px 8px 0 0;
  transition: all 0.2s ease;
  white-space: nowrap;

  .el-icon {
    font-size: 16px;
  }

  &:hover {
    color: hsl(var(--foreground) / 0.70);
    background: hsl(var(--muted));
  }

  &.active {
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    border-bottom-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
  }
}

.tab-content {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ===== Settings Sections — Glass Panels ===== */
.settings-section {
  background: var(--glass-bg);
  backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  -webkit-backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  border-radius: 20px;
  border: 1px solid var(--glass-border);
  padding: 24px;
  margin-bottom: 20px;
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  transition: all 0.3s ease;

  &:hover {
    box-shadow: var(--shadow-glass-hover), var(--glass-inner-glow);
    transform: translateY(-1px);
  }
}

.section-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid hsl(var(--border) / 0.50);

  .el-icon {
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
  }

  h3 {
    font-size: 16px;
    font-weight: 700;
    color: hsl(var(--foreground));
    margin: 0;
  }

  .external-link {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 13px;
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    text-decoration: none;
    padding: 4px 12px;
    border-radius: 10px;
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
    transition: all 0.2s;

    &:hover {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.14);
      transform: translateY(-1px);
    }
  }
}

.section-hint {
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  margin: 0 0 16px;
}

/* ===== Dark Mode Toggle ===== */
.dark-mode-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  background: hsl(var(--muted) / 0.50);
  border-radius: 16px;
  border: 1px solid hsl(var(--border) / 0.40);

  .toggle-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .toggle-label {
    font-size: 14px;
    font-weight: 600;
    color: hsl(var(--foreground));
  }

  .toggle-desc {
    font-size: 12px;
    color: hsl(var(--muted-foreground));
  }
}

/* ===== Theme Grid ===== */
.theme-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;

  @media (max-width: 640px) {
    grid-template-columns: repeat(2, 1fr);
  }
}

.theme-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px;
  border-radius: 16px;
  border: 2px solid hsl(var(--border));
  cursor: pointer;
  transition: all 0.25s ease;
  background: hsl(0 0% 100% / 0.03);

  &:hover {
    border-color: hsl(var(--foreground) / 0.20);
    background: hsl(var(--muted) / 0.30);
    transform: translateY(-2px);
  }

  &.active {
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
    box-shadow: 0 0 20px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
  }

  .theme-circle {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 16px hsl(0 0% 0% / 0.12);
    transition: transform 0.25s ease;

    &:hover {
      transform: scale(1.1);
    }
  }

  .theme-name {
    font-size: 14px;
    font-weight: 700;
    color: hsl(var(--foreground));
  }

  .theme-desc {
    font-size: 11px;
    color: hsl(var(--muted-foreground));
  }
}

/* ===== Custom CSS Input ===== */
.custom-css-input {
  :deep(.el-textarea__inner) {
    font-family: 'SF Mono', 'Consolas', monospace;
    font-size: 13px;
    border-radius: 12px;
    padding: 12px 16px;
    background: hsl(var(--muted) / 0.40);
    border-color: hsl(var(--border));
  }
}

.css-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;

  .el-button {
    border-radius: 10px;
  }
}

/* ===== Shortcut Cards ===== */
.shortcut-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.shortcut-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: hsl(var(--muted) / 0.40);
  border-radius: 16px;
  border: 1px solid hsl(var(--border));
  text-decoration: none;
  color: hsl(var(--foreground));
  transition: all 0.25s ease;

  &:hover {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.06);
    border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);
    transform: translateX(4px);
  }

  span {
    flex: 1;
    font-size: 14px;
    font-weight: 600;
  }

  .el-icon:last-child {
    color: hsl(var(--muted-foreground));
  }
}

.text-link {
  color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
  text-decoration: none;
  font-weight: 600;

  &:hover {
    text-decoration: underline;
  }
}

/* ===== Dict Management ===== */
.dict-layout {
  display: flex;
  gap: 20px;
  min-height: 400px;

  @media (max-width: 768px) {
    flex-direction: column;
  }
}

.dict-types-panel {
  width: 220px;
  flex-shrink: 0;
  background: var(--glass-bg);
  backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  -webkit-backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  border-radius: 20px;
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  overflow: hidden;

  @media (max-width: 768px) {
    width: 100%;
  }
}

.panel-title {
  padding: 14px 16px;
  font-size: 13px;
  font-weight: 700;
  color: hsl(var(--muted-foreground));
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid hsl(var(--border) / 0.50);
  background: hsl(var(--muted) / 0.30);
}

.dict-type-list {
  padding: 8px;
}

.dict-type-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 14px;
  font-weight: 500;
  color: hsl(var(--foreground) / 0.60);
  gap: 6px;

  &:hover {
    background: hsl(var(--muted));
    color: hsl(var(--foreground));
  }

  &.active {
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    font-weight: 600;
  }

  .type-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;

    &:hover {
      text-decoration: underline;
      text-decoration-style: dashed;
      text-underline-offset: 3px;
    }
  }

  .type-edit-input {
    flex: 1;
    min-width: 0;

    :deep(.el-input__wrapper) {
      border-radius: 8px;
      box-shadow: 0 0 0 1px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.40);
    }
  }

  .type-custom-badge {
    flex-shrink: 0;
    font-size: 10px;
    padding: 0 5px;
    height: 18px;
    line-height: 18px;
  }
}

.dict-items-panel {
  flex: 1;
  background: var(--glass-bg);
  backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  -webkit-backdrop-filter: saturate(var(--glass-saturate)) blur(var(--glass-blur));
  border-radius: 20px;
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-glass), var(--glass-inner-glow);
  overflow: hidden;
}

.panel-header {
  padding: 14px 20px;
  border-bottom: 1px solid hsl(var(--border) / 0.50);

  h3 {
    font-size: 15px;
    font-weight: 700;
    color: hsl(var(--foreground));
    margin: 0;
  }
}

.add-dict-row {
  display: flex;
  gap: 8px;
  padding: 16px 20px;
  border-bottom: 1px solid hsl(var(--border) / 0.50);
  background: hsl(var(--muted) / 0.30);

  .el-button {
    border-radius: 10px;
    flex-shrink: 0;
  }

  :deep(.el-input__wrapper) {
    border-radius: 10px;
  }
}

.dict-items-list {
  padding: 8px 12px;
  max-height: 400px;
  overflow-y: auto;
}

.dict-item-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  transition: background 0.15s ease;

  &:hover {
    background: hsl(var(--muted) / 0.40);
  }

  :deep(.el-input__wrapper) {
    border-radius: 8px;
  }
}

.dict-item-label {
  font-size: 14px;
  font-weight: 600;
  color: hsl(var(--foreground));
  min-width: 100px;
}

.dict-item-value {
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  font-family: 'SF Mono', 'Consolas', monospace;
  background: hsl(var(--muted));
  padding: 2px 8px;
  border-radius: 8px;
}

.dict-item-actions {
  margin-left: auto;
  display: flex;
  gap: 2px;

  .el-button {
    padding: 4px;
  }
}

.dict-empty {
  padding: 40px 0;
}

/* ===== Operation Log Filters ===== */
.log-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 20px;
  align-items: center;
}

.log-filters .el-button {
  border-radius: 10px;
}

.pagination-wrapper {
  display: flex;
  justify-content: center;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid hsl(var(--border) / 0.50);
}

/* ===== User Management ===== */
.user-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.user-search {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;

  .search-input {
    width: 220px;
  }
}

/* ===== Dark Mode ===== */
:global(html.dark) {
  .settings-page {
    .page-title {
      color: hsl(210 40% 98%);
    }
  }

  .tabs-nav {
    border-bottom-color: hsl(230 20% 22%);
  }

  .tab-btn {
    color: hsl(218 18% 58%);

    &:hover {
      color: hsl(210 40% 98% / 0.70);
      background: hsl(230 25% 14% / 0.60);
    }

    &.active {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
    }
  }

  .settings-section,
  .dict-types-panel,
  .dict-items-panel {
    background: hsl(230 25% 14% / 0.65);
    border-color: hsl(0 0% 100% / 0.08);
  }

  .section-header {
    border-bottom-color: hsl(230 20% 22%);

    h3 {
      color: hsl(210 40% 98%);
    }
  }

  .panel-title {
    background: hsl(230 30% 10% / 0.50);
    color: hsl(218 18% 58%);
    border-bottom-color: hsl(230 20% 22%);
  }

  .panel-header {
    border-bottom-color: hsl(230 20% 22%);

    h3 {
      color: hsl(210 40% 98%);
    }
  }

  .dark-mode-toggle {
    background: hsl(230 25% 12% / 0.50);
    border-color: hsl(230 20% 22% / 0.50);
  }

  .toggle-label {
    color: hsl(210 40% 98%);
  }

  .theme-item {
    border-color: hsl(230 20% 22%);
    background: transparent;

    &:hover {
      background: hsl(230 25% 16%);
      border-color: hsl(230 20% 30%);
    }

    &.active {
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
    }
  }

  .theme-name {
    color: hsl(210 40% 98%);
  }

  .shortcut-card {
    background: hsl(230 25% 12% / 0.40);
    border-color: hsl(230 20% 22%);
    color: hsl(210 40% 98%);

    &:hover {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);
      border-color: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.20);
    }
  }

  .dict-type-item {
    color: hsl(218 18% 58%);

    &:hover {
      background: hsl(230 25% 16%);
      color: hsl(210 40% 90%);
    }

    &.active {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.12);
      color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) + 12%));
    }
  }

  .dict-item-row:hover {
    background: hsl(230 25% 16%);
  }

  .dict-item-label {
    color: hsl(210 40% 90%);
  }

  .dict-item-value {
    background: hsl(230 25% 16%);
    color: hsl(218 18% 58%);
  }

  .add-dict-row {
    background: hsl(230 25% 12% / 0.40);
    border-bottom-color: hsl(230 20% 22%);
  }

  .section-hint {
    color: hsl(218 18% 50%);
  }

  .custom-css-input {
    :deep(.el-textarea__inner) {
      background: hsl(230 25% 12% / 0.50);
      border-color: hsl(230 20% 22%);
      color: hsl(210 40% 90%);
    }
  }
}
</style>
