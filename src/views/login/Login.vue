<!-- 登录页 — Aurora渐变背景 + 考古主题图片 + 毛玻璃卡片 + JWT认证 -->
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

onMounted(() => {
  // 记住我：仅恢复用户名，不再存储密码（安全考虑）
  const savedUsername = localStorage.getItem('saved_username')
  if (savedUsername) {
    formData.username = savedUsername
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

    if (rememberMe.value) {
      localStorage.setItem('saved_username', formData.username)
    } else {
      localStorage.removeItem('saved_username')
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
    <!-- Aurora 渐变背景 -->
    <div class="login-bg"></div>

    <!-- 考古勘探主题背景图 -->
    <div class="login-bg-img"></div>

    <!-- 装饰光晕 -->
    <div class="orb orb-1"></div>
    <div class="orb orb-2"></div>
    <div class="orb orb-3"></div>

    <!-- 登录主体 -->
    <div class="login-container">
      <!-- 品牌标识 -->
      <div class="login-brand">
        <div class="brand-icon">
          <span class="brand-emoji">&#x1F3DB;&#xFE0F;</span>
        </div>
        <h1 class="brand-title">良渚古城资产公司</h1>
        <p class="brand-subtitle">勘探项目管理平台</p>
      </div>

      <!-- 毛玻璃登录卡片 -->
      <div class="login-card">
        <div class="card-inner">
          <h2 class="card-title">欢迎回来</h2>
          <p class="card-desc">登录以继续使用平台功能</p>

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
                placeholder="用户名"
                size="large"
                prefix-icon="User"
              />
            </el-form-item>

            <el-form-item prop="password">
              <el-input
                v-model="formData.password"
                type="password"
                placeholder="密码"
                size="large"
                prefix-icon="Lock"
                show-password
              />
            </el-form-item>

            <div class="form-options">
              <el-checkbox v-model="rememberMe">记住我</el-checkbox>
            </div>

            <el-form-item>
              <el-button
                type="primary"
                size="large"
                :loading="loading"
                class="login-btn"
                @click="handleLogin"
              >
                <span v-if="!loading">登 录</span>
                <span v-else>正在登录...</span>
              </el-button>
            </el-form-item>
          </el-form>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
}

// ========== Aurora 渐变背景 ==========
.login-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  background:
    radial-gradient(ellipse 90% 70% at 15% 25%, hsl(250 80% 78% / 0.35) 0%, transparent 55%),
    radial-gradient(ellipse 70% 60% at 85% 75%, hsl(20 90% 80% / 0.28) 0%, transparent 50%),
    radial-gradient(ellipse 80% 65% at 50% 15%, hsl(200 80% 82% / 0.30) 0%, transparent 55%),
    radial-gradient(ellipse 50% 40% at 80% 20%, hsl(280 70% 85% / 0.20) 0%, transparent 50%),
    linear-gradient(160deg, hsl(230 25% 97%) 0%, hsl(250 22% 96%) 40%, hsl(220 22% 97%) 100%);
}

// ========== 考古勘探主题背景图 ==========
.login-bg-img {
  position: fixed;
  inset: 0;
  z-index: 0;
  background-image: url('/images/login-bg.jpeg');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: 0.18;
  filter: saturate(0.6) brightness(1.1);
  pointer-events: none;
}

// ========== 装饰浮动光晕 ==========
.orb {
  position: fixed;
  border-radius: 50%;
  filter: blur(80px);
  z-index: 1;
  pointer-events: none;
  animation: orbFloat 8s ease-in-out infinite;
}

.orb-1 {
  width: 400px;
  height: 400px;
  top: -10%;
  left: -5%;
  background: hsl(var(--primary-h) 80% 75% / 0.30);
  animation-delay: 0s;
}

.orb-2 {
  width: 300px;
  height: 300px;
  bottom: -5%;
  right: -3%;
  background: hsl(20 85% 78% / 0.25);
  animation-delay: -3s;
  animation-duration: 10s;
}

.orb-3 {
  width: 250px;
  height: 250px;
  top: 50%;
  right: 20%;
  background: hsl(200 70% 80% / 0.20);
  animation-delay: -5s;
  animation-duration: 12s;
}

@keyframes orbFloat {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33% { transform: translate(20px, -30px) scale(1.05); }
  66% { transform: translate(-15px, 15px) scale(0.95); }
}

// ========== 登录主体容器 ==========
.login-container {
  width: 420px;
  max-width: 92vw;
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  animation: containerEnter 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes containerEnter {
  from {
    opacity: 0;
    transform: translateY(30px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

// ========== 品牌标识 ==========
.login-brand {
  text-align: center;
  margin-bottom: 28px;
  animation: brandEnter 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.15s both;

  .brand-icon {
    width: 64px;
    height: 64px;
    margin: 0 auto 16px;
    border-radius: 20px;
    background: hsl(0 0% 100% / 0.40);
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border: 1px solid hsl(0 0% 100% / 0.50);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow:
      0 8px 32px hsl(0 0% 0% / 0.06),
      inset 0 1px 0 0 hsl(0 0% 100% / 0.45);
  }

  .brand-emoji {
    font-size: 28px;
  }

  .brand-title {
    font-size: 26px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    letter-spacing: -0.03em;
    line-height: 1.2;
    margin: 0;
  }

  .brand-subtitle {
    font-size: 14px;
    color: hsl(220 9% 55%);
    margin: 6px 0 0;
    font-weight: 500;
  }
}

@keyframes brandEnter {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

// ========== 毛玻璃登录卡片 ==========
.login-card {
  width: 100%;
  background: hsl(0 0% 100% / 0.50);
  backdrop-filter: saturate(180%) blur(32px);
  -webkit-backdrop-filter: saturate(180%) blur(32px);
  border: 1px solid hsl(0 0% 100% / 0.55);
  border-radius: 24px;
  box-shadow:
    0 16px 64px hsl(0 0% 0% / 0.08),
    0 4px 16px hsl(0 0% 0% / 0.04),
    inset 0 1px 0 0 hsl(0 0% 100% / 0.50);
  overflow: hidden;
  animation: cardEnter 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.3s both;

  .card-inner {
    padding: 36px 32px 28px;
  }

  .card-title {
    font-size: 22px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    letter-spacing: -0.02em;
    margin: 0 0 4px;
  }

  .card-desc {
    font-size: 14px;
    color: hsl(220 9% 55%);
    margin: 0 0 28px;
  }
}

@keyframes cardEnter {
  from { opacity: 0; transform: translateY(20px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

// ========== 表单 ==========
.login-form {
  :deep(.el-input__wrapper) {
    background: hsl(0 0% 100% / 0.45) !important;
    border: 1px solid hsl(0 0% 100% / 0.50) !important;
    box-shadow: none !important;
    border-radius: 14px !important;
    padding: 4px 16px;
    transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

    &:hover {
      background: hsl(0 0% 100% / 0.60) !important;
      box-shadow: 0 0 0 1px hsl(220 13% 82%) inset !important;
    }

    &.is-focus {
      background: hsl(0 0% 100% / 0.70) !important;
      box-shadow: 0 0 0 1.5px hsl(var(--primary-h) var(--primary-s) var(--primary-l)) inset !important;
    }
  }

  :deep(.el-input--large .el-input__wrapper) {
    padding: 6px 16px;
  }

  :deep(.el-input__prefix .el-icon) {
    color: hsl(220 9% 55%);
    font-size: 17px;
  }

  .form-options {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 20px;
    margin-top: -4px;
  }

  .login-btn {
    width: 100%;
    height: 48px !important;
    font-size: 16px !important;
    font-weight: 700 !important;
    letter-spacing: 0.08em;
    border-radius: 16px !important;
    box-shadow: 0 8px 24px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.30) !important;
    transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1) !important;

    &:hover {
      box-shadow: 0 12px 32px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.40) !important;
      transform: translateY(-2px);
    }

    &:active {
      transform: translateY(0);
    }
  }
}

// ========== 暗色模式适配 ==========
:global(html.dark) {
  .login-bg {
    background:
      radial-gradient(ellipse 90% 70% at 15% 25%, hsl(250 60% 25% / 0.45) 0%, transparent 55%),
      radial-gradient(ellipse 70% 60% at 85% 75%, hsl(20 50% 20% / 0.30) 0%, transparent 50%),
      radial-gradient(ellipse 80% 65% at 50% 15%, hsl(200 50% 22% / 0.35) 0%, transparent 55%),
      linear-gradient(160deg, hsl(230 30% 8%) 0%, hsl(250 25% 9%) 40%, hsl(220 25% 8%) 100%);
  }

  .orb-1 { background: hsl(var(--primary-h) 60% 30% / 0.30); }
  .orb-2 { background: hsl(20 50% 25% / 0.25); }
  .orb-3 { background: hsl(200 50% 25% / 0.20); }

  .login-brand {
    .brand-icon {
      background: hsl(230 25% 14% / 0.50);
      border-color: hsl(0 0% 100% / 0.08);
    }
    .brand-title { color: hsl(210 40% 98%); }
    .brand-subtitle { color: hsl(218 18% 58%); }
  }

  .login-card {
    background: hsl(230 25% 14% / 0.65);
    border-color: hsl(0 0% 100% / 0.08);

    .card-title { color: hsl(210 40% 98%); }
    .card-desc { color: hsl(218 18% 58%); }
  }

  .login-form {
    :deep(.el-input__wrapper) {
      background: hsl(230 25% 12% / 0.50) !important;
      border-color: hsl(0 0% 100% / 0.06) !important;
    }
  }

  .login-bg-img {
    opacity: 0.12;
    filter: saturate(0.3) brightness(0.6);
  }

}
</style>
