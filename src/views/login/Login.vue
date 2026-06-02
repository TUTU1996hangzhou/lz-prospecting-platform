<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '../../stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const loading = ref(false)
const rememberMe = ref(false)
const formData = reactive({
  username: '',
  password: ''
})

// 恢复保存的凭据（如果启用记住我）
onMounted(() => {
  const savedUsername = localStorage.getItem('saved_username')
  const savedPassword = localStorage.getItem('saved_password')
  if (savedUsername && savedPassword) {
    formData.username = savedUsername
    try { formData.password = atob(savedPassword) } catch { formData.password = savedPassword }
    rememberMe.value = true
  }
})

const formRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const handleLogin = async () => {
  if (!formData.username || !formData.password) {
    ElMessage.warning('请输入用户名和密码')
    return
  }

  loading.value = true
  try {
    await authStore.login(formData.username, formData.password)

    // 记住我功能：保存用户名（密码用简单编码，不清真但避免明文）
    if (rememberMe.value) {
      localStorage.setItem('saved_username', formData.username)
      localStorage.setItem('saved_password', btoa(formData.password))
    } else {
      localStorage.removeItem('saved_username')
      localStorage.removeItem('saved_password')
    }

    ElMessage.success('登录成功')
    router.push({ name: 'ProjectList' })
  } catch (error) {
    console.error('登录失败:', error)
    const msg = error?.response?.data?.message || error?.message || '登录失败'
    ElMessage.error(msg)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-container">
      <div class="login-header">
        <div class="logo">
          <span class="logo-icon">🏛️</span>
          <span class="logo-text">良渚古城资产公司</span>
        </div>
        <div class="platform-name">勘探项目管理平台</div>
      </div>

      <el-card class="login-card">
        <template #header>
          <div class="card-title">用户登录</div>
        </template>

        <el-form
          :model="formData"
          :rules="formRules"
          label-width="0"
          class="login-form"
          @keyup.enter="handleLogin"
        >
          <el-form-item prop="username">
            <el-input
              v-model="formData.username"
              placeholder="请输入用户名"
              size="large"
              prefix-icon="User"
            />
          </el-form-item>

          <el-form-item prop="password">
            <el-input
              v-model="formData.password"
              type="password"
              placeholder="请输入密码"
              size="large"
              prefix-icon="Lock"
              show-password
            />
          </el-form-item>

          <el-form-item>
            <el-checkbox v-model="rememberMe">记住我</el-checkbox>
          </el-form-item>

          <el-form-item>
            <el-button
              type="primary"
              size="large"
              :loading="loading"
              class="login-btn"
              @click="handleLogin"
            >
              登录
            </el-button>
          </el-form-item>
        </el-form>

        <div class="login-tips">
          <div class="tips-title">测试账号：</div>
          <div class="tips-item">管理员：admin / admin123</div>
          <div class="tips-item">普通用户：user / user123</div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<style scoped lang="scss">
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #F5F7FA;
}

.login-container {
  width: 400px;
  padding: 20px;
}

.login-header {
  text-align: center;
  margin-bottom: 30px;

  .logo {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-bottom: 8px;

    .logo-icon {
      font-size: 32px;
      color: #1D4ED8;
    }

    .logo-text {
      font-size: 24px;
      font-weight: 600;
      color: #1F2937;
    }
  }

  .platform-name {
    font-size: 14px;
    color: #6B7280;
  }
}

.login-card {
  border-radius: 12px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);

  .card-title {
    text-align: center;
    font-size: 18px;
    font-weight: 600;
    color: #303133;
  }
}

.login-form {
  margin-top: 20px;

  .login-btn {
    width: 100%;
  }
}

.login-tips {
  margin-top: 20px;
  padding: 12px;
  background: #F5F7FA;
  border-radius: 8px;
  font-size: 12px;
  color: #909399;

  .tips-title {
    font-weight: 600;
    margin-bottom: 8px;
    color: #606266;
  }

  .tips-item {
    line-height: 1.8;
  }
}
</style>