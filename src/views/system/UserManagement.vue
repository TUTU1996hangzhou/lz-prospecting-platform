<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getUserList, createUser, updateUser, deleteUser, resetPassword } from '../../api/user'

const tableLoading = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('添加用户')
const isEdit = ref(false)
const currentUserId = ref(null)
const formRef = ref(null)

const searchKeyword = ref('')
const searchRole = ref('')
const searchStatus = ref('')

const formData = reactive({
  username: '',
  password: '',
  name: '',
  phone: '',
  email: '',
  role: 'USER',
  roleName: '普通用户'
})

const formRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  role: [{ required: true, message: '请选择角色', trigger: 'change' }]
}

const userList = ref([])

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
})

const roleOptions = [
  { value: 'ADMIN', label: '系统管理员' },
  { value: 'USER', label: '普通用户' }
]

const statusOptions = [
  { value: 'true', label: '启用' },
  { value: 'false', label: '禁用' }
]

const fetchUserList = async (showLoading = true) => {
  if (showLoading) {
    tableLoading.value = true
  }
  try {
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      keyword: searchKeyword.value,
      role: searchRole.value,
      status: searchStatus.value
    }
    const res = await getUserList(params)
    userList.value = res.data?.records || []
    pagination.total = res.data?.total || 0
  } catch (error) {
    console.error('获取用户列表失败:', error)
    userList.value = []
  } finally {
    tableLoading.value = false
  }
}

const handleSearch = () => {
  pagination.page = 1
  fetchUserList()
}

const handleReset = () => {
  searchKeyword.value = ''
  searchRole.value = ''
  searchStatus.value = ''
  pagination.page = 1
  fetchUserList()
}

const handlePageChange = (page) => {
  pagination.page = page
  fetchUserList()
}

const handleSizeChange = (size) => {
  pagination.pageSize = size
  pagination.page = 1
  fetchUserList()
}

const handleAdd = () => {
  isEdit.value = false
  dialogTitle.value = '添加用户'
  resetForm()
  dialogVisible.value = true
}

const handleEdit = (row) => {
  isEdit.value = true
  dialogTitle.value = '编辑用户'
  currentUserId.value = row.id
  formData.username = row.username
  formData.password = ''
  formData.name = row.name
  formData.phone = row.phone || ''
  formData.email = row.email || ''
  formData.role = row.role
  formData.roleName = row.roleName
  dialogVisible.value = true
}

const resetForm = () => {
  formData.username = ''
  formData.password = ''
  formData.name = ''
  formData.phone = ''
  formData.email = ''
  formData.role = 'USER'
  formData.roleName = '普通用户'
}

const handleRoleChange = (value) => {
  const role = roleOptions.find(r => r.value === value)
  formData.roleName = role ? role.label : ''
}

const handleSubmit = async () => {
  if (!formRef.value) return
  try {
    // 表单验证（编辑时密码可选）
    await formRef.value.validate()
    if (isEdit.value) {
      const data = { ...formData }
      if (!data.password) {
        delete data.password
      }
      await updateUser(currentUserId.value, data)
      ElMessage.success('更新成功')
    } else {
      const userData = {
        username: formData.username,
        password: formData.password,
        name: formData.name,
        phone: formData.phone || '',
        email: formData.email || '',
        role: formData.role,
        roleName: formData.roleName
      }
      await createUser(userData)
      ElMessage.success('添加成功')
    }
    dialogVisible.value = false
    fetchUserList()
  } catch (error) {
    if (error !== false) { // false 表示验证不通过，不算错误
      console.error('提交失败:', error)
      ElMessage.error(isEdit.value ? '更新失败' : '添加失败')
    }
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定要删除用户"${row.name}"吗？`, '提示', {
      type: 'warning'
    })
    await deleteUser(row.id)
    ElMessage.success('删除成功')
    fetchUserList()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('删除失败')
    }
  }
}

const handleResetPassword = async (row) => {
  try {
    await ElMessageBox.confirm(`确定要重置用户"${row.name}"的密码吗？`, '提示', {
      type: 'warning'
    })
    const res = await resetPassword(row.id)
    ElMessage.success(`密码已重置为：${res.data?.password || '123456'}`)
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error('重置密码失败')
    }
  }
}

const handleToggleStatus = async (row) => {
  try {
    const newStatus = !row.status
    await updateUser(row.id, { status: newStatus })
    ElMessage.success(`用户已${newStatus ? '启用' : '禁用'}`)
    fetchUserList()
  } catch (error) {
    ElMessage.error('更新状态失败')
  }
}

onMounted(() => {
  fetchUserList()
})
</script>

<template>
  <div class="user-management-page">
    <div class="page-header">
      <div class="page-title">用户管理</div>
      <div class="page-actions">
        <el-button type="primary" @click="handleAdd">
          <el-icon><Plus /></el-icon>
          添加用户
        </el-button>
      </div>
    </div>

    <!-- 搜索区 -->
    <div class="search-container">
      <el-input
        v-model="searchKeyword"
        placeholder="搜索用户名、姓名、电话"
        clearable
        class="search-input"
        @keyup.enter="handleSearch"
      />
      <el-select v-model="searchRole" placeholder="选择角色" clearable class="search-select">
        <el-option
          v-for="item in roleOptions"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-select v-model="searchStatus" placeholder="选择状态" clearable class="search-select">
        <el-option
          v-for="item in statusOptions"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-button type="primary" @click="handleSearch">搜索</el-button>
      <el-button @click="handleReset">重置</el-button>
    </div>

    <!-- 表格区 -->
    <div class="table-container">
      <el-table
        v-loading="tableLoading"
        :data="userList"
        stripe
        border
      >
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="name" label="姓名" width="100" />
        <el-table-column prop="phone" label="电话" width="130" />
        <el-table-column prop="email" label="邮箱" min-width="180" />
        <el-table-column prop="roleName" label="角色" width="100">
          <template #default="{ row }">
            <el-tag :type="row.role === 'ADMIN' ? 'danger' : 'primary'" size="small">
              {{ row.roleName }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.status ? 'success' : 'info'" size="small">
              {{ row.status ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" width="160" />
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="handleEdit(row)">编辑</el-button>
            <el-button
              :type="row.status ? 'warning' : 'success'"
              link
              @click="handleToggleStatus(row)"
            >
              {{ row.status ? '禁用' : '启用' }}
            </el-button>
            <el-button type="warning" link @click="handleResetPassword(row)">重置密码</el-button>
            <el-button type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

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
        <el-form-item label="用户名" prop="username">
          <el-input v-model="formData.username" :disabled="isEdit" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item label="密码" :prop="isEdit ? '' : 'password'">
          <el-input
            v-model="formData.password"
            type="password"
            show-password
            :placeholder="isEdit ? '留空则不修改密码' : '请输入密码'"
          />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="formData.name" placeholder="请输入姓名" />
        </el-form-item>
        <el-form-item label="电话" prop="phone">
          <el-input v-model="formData.phone" placeholder="请输入电话" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="formData.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item label="角色" prop="role">
          <el-select v-model="formData.role" placeholder="请选择角色" style="width: 100%" @change="handleRoleChange">
            <el-option
              v-for="item in roleOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.user-management-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-radius: 8px;
  padding: 20px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;

  .page-title {
    font-size: 20px;
    font-weight: 600;
    color: #303133;
  }

  .page-actions {
    display: flex;
    gap: 12px;
  }
}

.search-container {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;

  .search-input {
    width: 240px;
  }

  .search-select {
    width: 140px;
  }
}

.table-container {
  flex: 1;
}

.pagination-container {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>