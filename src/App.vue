<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from './stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const isFullscreen = computed(() => route.name === 'Cockpit')
const isMapPage = computed(() => route.name === 'ProjectMap')

// ========== 响应式断点 ==========
const isMobile = ref(false)
const isTablet = ref(false)
const isCollapse = ref(false)
const showMobileDrawer = ref(false)

const checkViewport = () => {
  const width = window.innerWidth
  isMobile.value = width < 768
  isTablet.value = width >= 768 && width < 1024
  isCollapse.value = width < 1200

  // 在小屏幕上自动隐藏侧边栏
  if (width >= 768 && width < 1200) {
    isCollapse.value = true
  }
}

const toggleMobileDrawer = () => {
  showMobileDrawer.value = !showMobileDrawer.value
}

const handleMobileMenuSelect = (index) => {
  router.push({ name: index })
  showMobileDrawer.value = false // 移动端点击菜单后关闭抽屉
}

// 根据用户角色获取菜单
const menuList = computed(() => {
  const menus = [
    {
      title: '项目管理',
      icon: 'Folder',
      children: [
        { path: '/project-list', name: 'ProjectList', title: '项目列表', icon: 'List' },
        { path: '/archive', name: 'Archive', title: '归档项目', icon: 'FolderChecked' }
      ]
    },
    {
      title: '项目跟踪',
      icon: 'DataLine',
      children: [
        { path: '/project-process', name: 'ProjectProcess', title: '流程总览', icon: 'Guide' },
        { path: '/progress', name: 'Progress', title: '进度管理', icon: 'TrendCharts' },
        { path: '/gantt', name: 'Gantt', title: '项目甘特图', icon: 'Calendar' },
        { path: '/statistics', name: 'Statistics', title: '统计分析', icon: 'DataAnalysis' },
        { path: '/project-map', name: 'ProjectMap', title: '项目地图', icon: 'MapLocation' }
      ]
    },
    {
      title: '系统设置',
      icon: 'Setting',
      children: [
        { path: '/address-book', name: 'AddressBook', title: '通讯录', icon: 'User' }
      ]
    }
  ]

  // 只有系统管理员能看到用户管理
  if (authStore.isAdmin) {
    menus[2].children.push({
      path: '/user-management',
      name: 'UserManagement',
      title: '用户管理',
      icon: 'Tools'
    })
  }

  return menus
})

const activeMenu = computed(() => route.name)

// 初始化：恢复用户信息 并监听路由变化
onMounted(() => {
  authStore.restoreFromStorage()
  if (!authStore.isLoggedIn) {
    router.push({ name: 'Login' })
  }
  checkViewport()
  window.addEventListener('resize', checkViewport)
})

// 监听路由变化，刷新页面标题 + 滚动到顶部
watch(() => route.path, () => {
  authStore.restoreFromStorage()
  // 切换页面时滚动到顶部
  document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' })
})

const handleMenuSelect = (index) => {
  router.push({ name: index })
}

const handleLogout = async () => {
  await authStore.logout()
  ElMessage.success('已退出登录')
  router.push({ name: 'Login' })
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
        <!-- 移动端汉堡菜单按钮 -->
        <el-button
          v-if="isMobile"
          class="hamburger-btn"
          @click="toggleMobileDrawer"
        >
          <el-icon><Fold v-if="!showMobileDrawer" /><Expand v-else /></el-icon>
        </el-button>
        <div class="logo">
          <span class="logo-text">良渚古城资产公司</span>
          <span class="divider" v-if="!isMobile">|</span>
          <span class="platform-name" v-if="!isMobile">勘探项目管理平台</span>
        </div>
      </div>
      <div class="header-right">
        <el-button @click="goToCockpit">
          <el-icon><DataAnalysis /></el-icon>
          <span class="desktop-only">驾驶舱</span>
        </el-button>
        <el-button @click="goToLandBlockList" class="hide-on-mobile">
          <el-icon><Link /></el-icon>
          <span class="desktop-only">考古项目管理平台</span>
        </el-button>
        <el-button @click="sendEmail" class="hide-on-mobile">
          <el-icon><Message /></el-icon>
          <span class="desktop-only">单位邮箱</span>
        </el-button>
        <el-dropdown @command="handleLogout">
          <span class="user-info">
            <el-icon><User /></el-icon>
            <span class="user-name">{{ authStore.userInfo?.name || '用户' }}</span>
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
      <!-- 移动端抽屉式导航 -->
      <el-drawer
        v-model="showMobileDrawer"
        direction="ltr"
        :size="280"
        :show-close="false"
        v-if="isMobile"
        class="mobile-drawer"
      >
        <template #title>
          <div class="drawer-header">
            <span class="logo-text">良渚古城资产公司</span>
          </div>
        </template>
        <el-menu
          :default-active="activeMenu"
          :default-openeds="menuList.map(g => g.title)"
          @select="handleMobileMenuSelect"
          class="sidebar-menu mobile-menu"
        >
          <el-sub-menu
            v-for="group in menuList"
            :key="group.title"
            :index="group.title"
          >
            <template #title>
              <el-icon><component :is="group.icon" /></el-icon>
              <span>{{ group.title }}</span>
            </template>
            <el-menu-item
              v-for="item in group.children"
              :key="item.name"
              :index="item.name"
            >
              <el-icon><component :is="item.icon" /></el-icon>
              <template #title>{{ item.title }}</template>
            </el-menu-item>
          </el-sub-menu>
        </el-menu>
      </el-drawer>

      <!-- 桌面端左侧导航 -->
      <div class="sidebar" :class="{ 'is-collapse': isCollapse }" v-show="!isMobile">
        <el-menu
          :default-active="activeMenu"
          :default-openeds="menuList.map(g => g.title)"
          :collapse="isCollapse"
          @select="handleMenuSelect"
          class="sidebar-menu"
        >
          <el-sub-menu
            v-for="group in menuList"
            :key="group.title"
            :index="group.title"
          >
            <template #title>
              <el-icon><component :is="group.icon" /></el-icon>
              <span>{{ group.title }}</span>
            </template>
            <el-menu-item
              v-for="item in group.children"
              :key="item.name"
              :index="item.name"
            >
              <el-icon><component :is="item.icon" /></el-icon>
              <template #title>{{ item.title }}</template>
            </el-menu-item>
          </el-sub-menu>
        </el-menu>
      </div>

      <!-- 主内容区 -->
      <div class="content" :class="{ 'content--no-padding': isMapPage }">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </div>
    </div>

    <!-- 驾驶舱全屏模式 -->
    <div v-if="isFullscreen" class="cockpit-fullscreen">
      <router-view v-slot="{ Component }">
        <transition name="page-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </div>
  </div>
</template>

<style scoped lang="scss">
// ========== 响应式断点变量 ==========
$breakpoint-mobile: 768px;
$breakpoint-tablet: 1024px;
$breakpoint-desktop: 1200px;

.app-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #F8FAFC;
}

// 顶部导航
.header {
  height: 56px;
  background: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  flex-shrink: 0;
  border-bottom: 1px solid #E5E7EB;
  position: relative;
  z-index: 10;

  // 移动端响应式
  @media (max-width: $breakpoint-mobile - 1) {
    padding: 0 12px;
  }

  &-left {
    display: flex;
    align-items: center;
  }

  &-right {
    display: flex;
    align-items: center;
    gap: 4px;

    .el-button {
      background: transparent;
      border: none;
      color: #4B5563;
      font-size: 13px;
      font-weight: 500;
      border-radius: 8px;
      padding: 6px 12px;
      transition: all 0.2s ease;

      &:hover {
        background: #F1F5F9;
        color: #111827;
      }

      // 移动端触摸优化 - 最小44px触摸目标
      @media (max-width: $breakpoint-mobile - 1) {
        padding: 10px 12px;
        min-width: 44px;
        min-height: 44px;
      }

      .el-icon {
        margin-right: 4px;
      }

      .desktop-only {
        @media (max-width: $breakpoint-mobile - 1) {
          display: none;
        }
      }
    }
  }
}

// 移动端完全隐藏
.hide-on-mobile {
  @media (max-width: $breakpoint-mobile - 1) {
    display: none !important;
  }
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;

  &-text {
    font-size: 16px;
    font-weight: 600;
    color: #111827;
    letter-spacing: -0.01em;

    @media (max-width: $breakpoint-mobile - 1) {
      font-size: 14px;
    }
  }

  .divider {
    color: #D1D5DB;
    font-weight: 300;
  }

  .platform-name {
    font-size: 14px;
    color: #6B7280;
    font-weight: 500;

    @media (max-width: $breakpoint-mobile - 1) {
      display: none;
    }
  }
}

// 移动端汉堡菜单按钮
.hamburger-btn {
  background: transparent !important;
  border: none !important;
  padding: 8px !important;
  margin-right: 8px;
  min-width: 44px !important;
  min-height: 44px !important;
  display: flex;
  align-items: center;
  justify-content: center;

  .el-icon {
    font-size: 20px;
    color: #4B5563;
  }

  &:hover {
    background: #F1F5F9 !important;
  }
}

.user-info {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  padding: 6px 12px;
  border-radius: 8px;
  transition: background 0.2s;
  margin-left: 8px;

  // 移动端触摸优化
  @media (max-width: $breakpoint-mobile - 1) {
    padding: 10px;
    min-height: 44px;
  }

  &:hover {
    background: #F1F5F9;
  }

  .el-icon {
    color: #9CA3AF;
  }

  .user-name {
    font-size: 14px;
    color: #111827;
    font-weight: 500;

    @media (max-width: $breakpoint-mobile - 1) {
      display: none;
    }
  }

  .arrow {
    font-size: 12px;
    color: #9CA3AF;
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
  width: 200px;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-right: 1px solid #E5E7EB;
  flex-shrink: 0;
  overflow-y: auto;
  transition: width 0.15s ease;

  &.is-collapse {
    width: 64px;
  }

  &-menu {
    border-right: none;
    height: 100%;
    padding: 8px;

    // 分组标题样式
    :deep(.el-sub-menu) {
      margin-bottom: 4px;

      .el-sub-menu__title {
        height: 36px;
        line-height: 36px;
        margin: 2px 0;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        color: #9CA3AF;
        letter-spacing: 0.02em;
        transition: all 0.2s ease;

        .el-icon {
          font-size: 16px;
          margin-right: 8px;
          color: #9CA3AF;
        }

        &:hover {
          background: #F1F5F9;
          color: #6B7280;
        }
      }

      // 展开时分组标题高亮
      &.is-opened > .el-sub-menu__title {
        color: #111827;
      }
    }

    .el-menu-item {
      height: 38px;
      line-height: 38px;
      margin: 2px 0;
      border-radius: 8px;
      font-size: 14px;
      color: #4B5563;
      font-weight: 500;
      transition: all 0.2s ease;

      .el-icon {
        font-size: 17px;
        margin-right: 10px;
        color: #9CA3AF;
      }

      &.is-active {
        background: #EFF6FF;
        color: #2563EB;
        font-weight: 600;

        .el-icon {
          color: #2563EB;
        }
      }

      &:not(.is-active):hover {
        background: #F1F5F9;
        color: #111827;
      }
    }
  }
}

// 主内容区
.content {
  flex: 1;
  overflow-y: auto;
  background-color: #F8FAFC;
  padding: 24px;

  // 移动端响应式
  @media (max-width: $breakpoint-mobile - 1) {
    padding: 16px 12px;
  }

  // 平板端响应式
  @media (min-width: $breakpoint-mobile) and (max-width: $breakpoint-tablet - 1) {
    padding: 20px 16px;
  }

  // 全宽页面（如地图）去掉 padding
  &.content--no-padding {
    padding: 0;
    overflow: hidden;
    position: relative;
  }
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

// ========== 移动端抽屉样式 ==========
.mobile-drawer {
  // 抽屉头部
  .drawer-header {
    padding: 16px;
    border-bottom: 1px solid #E5E7EB;

    .logo-text {
      font-size: 16px;
      font-weight: 600;
      color: #111827;
    }
  }

  // 移动端菜单样式
  :deep(.el-drawer__body) {
    padding: 0;
  }
}

.mobile-menu {
  border-right: none;
  padding: 8px;

  // 触摸优化 - 增大菜单项触摸区域
  .el-menu-item {
    height: 48px !important;
    line-height: 48px !important;
    min-height: 48px !important;
    margin: 4px 0;
    border-radius: 8px;
    font-size: 15px;
    color: #4B5563;
    font-weight: 500;

    .el-icon {
      font-size: 18px;
      margin-right: 12px;
      color: #9CA3AF;
    }

    &.is-active {
      background: #EFF6FF;
      color: #2563EB;
      font-weight: 600;

      .el-icon {
        color: #2563EB;
      }
    }

    &:not(.is-active):hover {
      background: #F1F5F9;
      color: #111827;
    }
  }

  // 子菜单标题样式
  :deep(.el-sub-menu) {
    margin-bottom: 4px;

    .el-sub-menu__title {
      height: 44px !important;
      line-height: 44px !important;
      min-height: 44px !important;
      margin: 4px 0;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #9CA3AF;

      .el-icon {
        font-size: 17px;
        margin-right: 10px;
      }

      &:hover {
        background: #F1F5F9;
        color: #6B7280;
      }
    }

    &.is-opened > .el-sub-menu__title {
      color: #111827;
    }
  }
}

// 页面过渡动画
.page-fade-enter-active,
.page-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.page-fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.page-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>