<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { logout } from './api/auth'

const router = useRouter()
const route = useRoute()

const isCollapse = ref(false)
const currentUser = ref(null)
const isFullscreen = computed(() => route.name === 'Cockpit')

// 根据用户角色获取菜单
const menuList = computed(() => {
  const menus = [
    {
      path: '/project-list',
      name: 'ProjectList',
      title: '项目列表',
      icon: 'List'
    },
    {
      path: '/project-process',
      name: 'ProjectProcess',
      title: '项目流程',
      icon: 'Guide'
    },
    {
      path: '/progress',
      name: 'Progress',
      title: '进度管理',
      icon: 'TrendCharts'
    },
    {
      path: '/archive',
      name: 'Archive',
      title: '归档项目',
      icon: 'FolderChecked'
    },
    {
      path: '/statistics',
      name: 'Statistics',
      title: '统计分析',
      icon: 'DataAnalysis'
    },
    {
      path: '/address-book',
      name: 'AddressBook',
      title: '通讯录',
      icon: 'User'
    }
  ]

  // 只有系统管理员能看到用户管理
  if (currentUser.value && currentUser.value.role === 'ADMIN') {
    menus.push({
      path: '/user-management',
      name: 'UserManagement',
      title: '用户管理',
      icon: 'Tools'
    })
  }

  return menus
})

const activeMenu = computed(() => route.name)

// 检查登录状态
const checkAuth = () => {
  const userInfo = localStorage.getItem('userInfo')
  if (userInfo) {
    try {
      currentUser.value = JSON.parse(userInfo)
    } catch {
      currentUser.value = null
    }
  }
  return !!currentUser.value
}

// 初始化检查
onMounted(() => {
  if (!checkAuth()) {
    // 未登录，跳转到登录页
    router.push({ name: 'Login' })
  }
})

const handleMenuSelect = (index) => {
  const menu = menuList.value.find(item => item.name === index)
  if (menu) {
    router.push(menu.path)
  }
}

const handleLogout = async () => {
  try {
    await logout()
  } catch (error) {
    console.error('登出失败:', error)
  }
  localStorage.removeItem('accessToken')
  localStorage.removeItem('userInfo')
  localStorage.removeItem('loginTime')
  currentUser.value = null
  ElMessage.success('已退出登录')
  router.push({ name: 'Login' })
}

const goToTaskCenter = () => {
  console.log('跳转到任务中心')
}

// 跳转到外部地块列表
const goToLandBlockList = () => {
  window.open('https://land-pc.changtech.cn/pages/land-block/index.html#/land-block-list?t=1757492210803', '_blank')
}

// 跳转到驾驶舱
const goToCockpit = () => {
  router.push({ name: 'Cockpit' })
}

// 发送邮件 - 打开网易邮箱网页版
const sendEmail = () => {
  window.open('https://www.yeah.net/', '_blank')
}
</script>

<template>
  <div class="app-container">
    <!-- 顶部导航栏 -->
    <div class="header" v-if="!isFullscreen">
      <div class="header-left">
        <div class="logo">
          <span class="logo-text">良渚古城资产公司</span>
          <span class="divider">|</span>
          <span class="platform-name">勘探项目管理平台</span>
        </div>
      </div>
      <div class="header-right">
        <el-button @click="goToCockpit">
          <el-icon><DataAnalysis /></el-icon>
          驾驶舱
        </el-button>
        <el-button @click="goToLandBlockList">
          <el-icon><Link /></el-icon>
          考古项目管理平台
        </el-button>
        <el-button @click="sendEmail">
          <el-icon><Message /></el-icon>
          单位邮箱
        </el-button>
        <el-dropdown @command="handleLogout">
          <span class="user-info">
            <el-icon><User /></el-icon>
            <span class="user-name">{{ currentUser?.name || '用户' }}</span>
            <el-icon class="arrow"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="logout">
                <el-icon><SwitchButton /></el-icon>
                退出登录
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <!-- 主体内容 -->
    <div class="main-container" v-if="!isFullscreen">
      <!-- 左侧导航 -->
      <div class="sidebar" :class="{ 'is-collapse': isCollapse }">
        <el-menu
          :default-active="activeMenu"
          :collapse="isCollapse"
          @select="handleMenuSelect"
          class="sidebar-menu"
        >
          <el-menu-item
            v-for="menu in menuList"
            :key="menu.name"
            :index="menu.name"
          >
            <el-icon><component :is="menu.icon" /></el-icon>
            <template #title>{{ menu.title }}</template>
          </el-menu-item>
        </el-menu>
      </div>

      <!-- 主内容区 -->
      <div class="content">
        <router-view />
      </div>
    </div>

    <!-- 驾驶舱全屏模式 -->
    <div v-if="isFullscreen" class="cockpit-fullscreen">
      <router-view />
    </div>
  </div>
</template>

<style scoped lang="scss">
.app-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #F5F7FA;
}

// 顶部导航
.header {
  height: 56px;
  background: linear-gradient(135deg, #2D5B99 0%, #1a3d66 100%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(45, 91, 153, 0.2);
  position: relative;
  z-index: 10;

  &-left {
    display: flex;
    align-items: center;
  }

  &-right {
    display: flex;
    align-items: center;
    gap: 8px;

    .el-button {
      background: rgba(255, 255, 255, 0.15);
      border-color: rgba(255, 255, 255, 0.25);
      color: #fff;
      font-size: 13px;
      border-radius: 6px;
      padding: 8px 14px;
      transition: all 0.25s ease;

      &:hover {
        background: rgba(255, 255, 255, 0.25);
        border-color: rgba(255, 255, 255, 0.4);
      }

      .el-icon {
        margin-right: 4px;
      }
    }
  }
}

.logo {
  display: flex;
  align-items: center;
  gap: 10px;

  &-text {
    font-size: 17px;
    font-weight: 700;
    color: #fff;
    letter-spacing: 1px;
  }

  .divider {
    color: rgba(255, 255, 255, 0.3);
    font-weight: 200;
  }

  .platform-name {
    font-size: 15px;
    color: rgba(255, 255, 255, 0.85);
    font-weight: 400;
    letter-spacing: 0.5px;
  }
}

.user-info {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 6px 14px;
  border-radius: 6px;
  transition: background 0.2s;
  margin-left: 8px;

  &:hover {
    background: rgba(255, 255, 255, 0.15);
  }

  .el-icon {
    color: rgba(255, 255, 255, 0.85);
  }

  .user-name {
    font-size: 14px;
    color: #fff;
    font-weight: 500;
  }

  .arrow {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.6);
  }
}

// 主体容器
.main-container {
  flex: 1;
  display: flex;
  overflow: hidden;
}

// 侧边栏
.sidebar {
  width: 192px;
  background: #fff;
  border-right: none;
  flex-shrink: 0;
  overflow-y: auto;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.04);
  transition: width 0.28s cubic-bezier(0.4, 0, 0.2, 1);

  &.is-collapse {
    width: 64px;
  }

  &-menu {
    border-right: none;
    height: 100%;
    padding-top: 8px;

    .el-menu-item {
      height: 48px;
      line-height: 48px;
      margin: 2px 8px;
      border-radius: 8px;
      font-size: 14px;
      color: #606266;
      transition: all 0.2s ease;

      .el-icon {
        font-size: 18px;
        margin-right: 8px;
      }

      &.is-active {
        background: linear-gradient(135deg, #2D5B99 0%, #3d7EFF 100%);
        color: #fff;
        box-shadow: 0 2px 8px rgba(45, 91, 153, 0.3);
        font-weight: 500;
      }

      &:not(.is-active):hover {
        background: #F0F5FF;
        color: #2D5B99;
      }
    }
  }
}

// 主内容区
.content {
  flex: 1;
  overflow-y: auto;
  background-color: #F5F7FA;
  padding: 20px;
}

// 驾驶舱全屏模式
.cockpit-fullscreen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
}
</style>