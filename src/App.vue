<!--
  考古勘探平台 — 根布局组件

  【三种布局模式】
  1. Login 模式：全屏登录页，不显示导航/侧边栏
  2. Cockpit 模式：全屏驾驶舱大屏（z-index 9999覆盖一切）
  3. 默认模式：顶部导航 + 侧边栏 + 内容区，Aurora渐变背景 + 毛玻璃效果

  【侧边栏菜单结构】
  工作台 ─── 决策看板
  项目管理 ─ 项目列表 / 项目地图 / 归档项目
  项目跟踪 ─ 进度跟踪 / 时间线 / 统计报表
  系统设置 ─ 通讯录 / 系统设置（+ 回收站仅管理员可见）

  【响应式适配】
  手机(<768px)：侧边栏变为底部抽屉，表格变为卡片
  平板(768-1024px)：侧边栏自动折叠
  桌面(>1200px)：完整侧边栏
-->
<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from './stores/auth'
import { useDictionaryStore } from './stores/dictionary'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const isFullscreen = computed(() => route.name === 'Cockpit')
const isLoginPage = computed(() => route.name === 'Login')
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

  if (width >= 768 && width < 1200) {
    isCollapse.value = true
  }
}

const toggleMobileDrawer = () => {
  showMobileDrawer.value = !showMobileDrawer.value
}

const handleMobileMenuSelect = (index) => {
  router.push({ name: index })
  showMobileDrawer.value = false
}

const menuList = computed(() => {
  const menus = [
    {
      title: '工作台',
      icon: 'Odometer',
      children: [
        { path: '/dashboard', name: 'Dashboard', title: '决策看板', icon: 'DataAnalysis' }
      ]
    },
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
        { path: '/progress-tracking', name: 'ProgressTracking', title: '进度跟踪', icon: 'DataLine' },
        { path: '/timeline', name: 'Timeline', title: '时间线', icon: 'Timer' },
        { path: '/reports', name: 'Reports', title: '统计报表', icon: 'TrendCharts' },
        { path: '/project-map', name: 'ProjectMap', title: '项目地图', icon: 'MapLocation' }
      ]
    },
    {
      title: '数据交换',
      icon: 'Upload',
      children: [
        { path: '/data-exchange', name: 'DataExchange', title: '导入导出', icon: 'Upload' }
      ]
    },
    {
      title: '电子台账',
      icon: 'Notebook',
      children: [
        { path: '/ledger/archive', name: 'ArchiveLedger', title: '归档材料台账', icon: 'FolderChecked' },
        { path: '/ledger/process', name: 'ProcessLedger', title: '流程节点台账', icon: 'Timer' },
        { path: '/ledger/finance', name: 'FinanceLedger', title: '财务收支台账', icon: 'Money' },
        { path: '/ledger/exploration', name: 'ExplorationLedger', title: '勘探数据台账', icon: 'Reading' }
      ]
    },
    {
      title: '系统设置',
      icon: 'Setting',
      children: [
        { path: '/address-book', name: 'AddressBook', title: '通讯录', icon: 'User' },
        { path: '/settings', name: 'Settings', title: '系统设置', icon: 'Tools' }
      ]
    }
  ]

  if (authStore.isAdmin) {
    menus[3].children.push({
      path: '/recycle-bin',
      name: 'RecycleBin',
      title: '回收站',
      icon: 'Delete'
    })
  }

  return menus
})

const activeMenu = computed(() => route.name)

onMounted(() => {
  authStore.restoreFromStorage()
  if (!authStore.isLoggedIn) {
    router.push({ name: 'Login' })
  }
  checkViewport()
  window.addEventListener('resize', checkViewport)
  // 预加载字典数据（字典驱动阶段体系）
  const dictStore = useDictionaryStore()
  dictStore.loadAll().catch(e => console.warn('字典预加载失败:', e))
})

watch(() => route.path, () => {
  // 路由切换时滚动到顶部
  document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' })
})

const handleMenuSelect = (index) => {
  router.push({ name: index })
}

const handleLogout = async () => {
  await authStore.logout()
  // 用 location.replace 强制全页重载，确保所有状态彻底清除
  window.location.replace('/login')
}

const goToLandBlockList = () => {
  window.open('https://land-pc.changtech.cn/pages/land-block/index.html#/land-block-list?t=1757492210803', '_blank')
}

const goToCockpit = () => {
  router.push({ name: 'Cockpit' })
}

const sendEmail = () => {
  window.open('https://www.yeah.net/', '_blank')
}
</script>

<template>
  <div class="app-container">
    <!-- Aurora 渐变背景层 -->
    <div class="aurora-bg" v-if="!isFullscreen && !isLoginPage"></div>

    <!-- 顶部导航栏 — 毛玻璃（登录页隐藏） -->
    <div class="header" v-if="!isFullscreen && !isLoginPage">
      <div class="header-left">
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
        <el-button @click="goToCockpit" class="header-action-btn">
          <el-icon><DataAnalysis /></el-icon>
          <span class="desktop-only">驾驶舱</span>
        </el-button>
        <el-button @click="goToLandBlockList" class="hide-on-mobile header-action-btn">
          <el-icon><Link /></el-icon>
          <span class="desktop-only">考古项目管理平台</span>
        </el-button>
        <el-button @click="sendEmail" class="hide-on-mobile header-action-btn">
          <el-icon><Message /></el-icon>
          <span class="desktop-only">单位邮箱</span>
        </el-button>
        <el-dropdown>
          <span class="user-info">
            <div class="user-avatar">
              <el-icon :size="16"><User /></el-icon>
            </div>
            <span class="user-name">{{ authStore.userInfo?.name || '用户' }}</span>
            <el-icon class="arrow"><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="handleLogout">
                <el-icon><SwitchButton /></el-icon>
                退出登录
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <!-- 主体内容（登录页隐藏，用独立布局） -->
    <div class="main-container" v-if="!isFullscreen && !isLoginPage">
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

      <!-- 桌面端左侧导航 — 毛玻璃 -->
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

    <!-- 登录页独立布局（无Header/Sidebar） -->
    <div v-if="isLoginPage" class="login-standalone">
      <router-view v-slot="{ Component }">
        <transition name="page-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </div>
  </div>
</template>

<style scoped lang="scss">
$breakpoint-mobile: 768px;
$breakpoint-tablet: 1024px;
$breakpoint-desktop: 1200px;

// ========== Aurora 渐变背景 ==========
.aurora-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  background: var(--bg-mesh);
  pointer-events: none;
}

.app-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
  position: relative;
  z-index: 1;
}

// ========== 顶部导航 — 毛玻璃 ==========
.header {
  height: 58px;
  background: hsl(0 0% 100% / 0.45);
  backdrop-filter: saturate(180%) blur(28px);
  -webkit-backdrop-filter: saturate(180%) blur(28px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  flex-shrink: 0;
  border-bottom: 1px solid hsl(0 0% 100% / 0.50);
  box-shadow:
    0 1px 8px hsl(0 0% 0% / 0.04),
    inset 0 -1px 0 0 hsl(0 0% 100% / 0.15);
  position: relative;
  z-index: 10;

  @media (max-width: $breakpoint-mobile - 1) {
    padding: 0 12px;
    height: 52px;
  }

  &-left {
    display: flex;
    align-items: center;
  }

  &-right {
    display: flex;
    align-items: center;
    gap: 2px;

    .header-action-btn {
      background: hsl(0 0% 100% / 0.35) !important;
      border: 1px solid hsl(0 0% 100% / 0.40) !important;
      color: hsl(220 9% 46%) !important;
      font-size: 13px;
      font-weight: 600;
      border-radius: 14px !important;
      padding: 6px 14px;
      transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

      &:hover {
        background: hsl(0 0% 100% / 0.60) !important;
        border-color: hsl(0 0% 100% / 0.65) !important;
        color: hsl(224 71% 4%) !important;
        box-shadow: 0 2px 8px hsl(0 0% 0% / 0.06);
        transform: translateY(-1px);
      }

      @media (max-width: $breakpoint-mobile - 1) {
        padding: 10px 12px;
        min-width: 44px;
        min-height: 44px;
      }

      .el-icon { margin-right: 4px; }

      .desktop-only {
        @media (max-width: $breakpoint-mobile - 1) { display: none; }
      }
    }
  }
}

.hide-on-mobile {
  @media (max-width: $breakpoint-mobile - 1) { display: none !important; }
}

// ========== Logo ==========
.logo {
  display: flex;
  align-items: center;
  gap: 10px;

  &-text {
    font-size: 17px;
    font-weight: 800;
    color: hsl(224 71% 4%);
    letter-spacing: -0.03em;

    @media (max-width: $breakpoint-mobile - 1) { font-size: 14px; }
  }

  .divider {
    color: hsl(220 13% 82%);
    font-weight: 200;
    font-size: 16px;
  }

  .platform-name {
    font-size: 13px;
    color: hsl(220 9% 55%);
    font-weight: 500;
    letter-spacing: 0.01em;

    @media (max-width: $breakpoint-mobile - 1) { display: none; }
  }
}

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
  border-radius: 12px !important;

  .el-icon { font-size: 20px; color: hsl(220 9% 46%); }
  &:hover { background: hsl(0 0% 100% / 0.4) !important; }
}

// ========== 用户信息 ==========
.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 5px 12px 5px 5px;
  border-radius: 14px;
  transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  margin-left: 6px;

  @media (max-width: $breakpoint-mobile - 1) {
    padding: 8px;
    min-height: 44px;
  }

  &:hover {
    background: hsl(0 0% 100% / 0.50);
    box-shadow: 0 2px 8px hsl(0 0% 0% / 0.04);
  }

  .user-avatar {
    width: 30px;
    height: 30px;
    border-radius: 10px;
    background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
    color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .user-name {
    font-size: 14px;
    color: hsl(224 71% 4%);
    font-weight: 700;

    @media (max-width: $breakpoint-mobile - 1) { display: none; }
  }

  .arrow {
    font-size: 12px;
    color: hsl(220 9% 55%);
  }
}

// ========== 主容器 ==========
.main-container {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
  z-index: 1;
}

// ========== 侧边栏 — 毛玻璃 ==========
.sidebar {
  width: 210px;
  background: hsl(0 0% 100% / 0.38);
  backdrop-filter: saturate(180%) blur(28px);
  -webkit-backdrop-filter: saturate(180%) blur(28px);
  border-right: 1px solid hsl(0 0% 100% / 0.40);
  flex-shrink: 0;
  overflow-y: auto;
  transition: width 0.28s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow:
    1px 0 12px hsl(0 0% 0% / 0.03),
    inset -1px 0 0 0 hsl(0 0% 100% / 0.10);

  &.is-collapse { width: 64px; }

  &-menu {
    border-right: none;
    background: transparent;
    height: 100%;
    padding: 10px;

    // 分组标题
    :deep(.el-sub-menu) {
      margin-bottom: 4px;

      .el-sub-menu__title {
        height: 38px;
        line-height: 38px;
        margin: 2px 0;
        border-radius: 14px;
        font-size: 11.5px;
        font-weight: 700;
        color: hsl(220 9% 55%);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

        .el-icon {
          font-size: 16px;
          margin-right: 8px;
          color: hsl(220 9% 55%);
          transition: color 0.28s ease;
        }

        &:hover {
          background: hsl(0 0% 100% / 0.40);
          color: hsl(220 9% 35%);
        }
      }

      &.is-opened > .el-sub-menu__title {
        color: hsl(224 71% 4%);
        .el-icon { color: hsl(var(--primary-h) var(--primary-s) var(--primary-l)); }
      }
    }

    // 菜单项
    .el-menu-item {
      height: 40px;
      line-height: 40px;
      margin: 3px 0;
      border-radius: 14px;
      font-size: 14px;
      color: hsl(220 9% 46%);
      font-weight: 600;
      transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

      .el-icon {
        font-size: 17px;
        margin-right: 10px;
        color: hsl(220 9% 55%);
        transition: all 0.28s ease;
      }

      &.is-active {
        background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
        color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 5%));
        font-weight: 700;
        box-shadow: 0 2px 8px hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.08);

        .el-icon {
          color: hsl(var(--primary-h) var(--primary-s) var(--primary-l));
        }
      }

      &:not(.is-active):hover {
        background: hsl(0 0% 100% / 0.45);
        color: hsl(224 71% 4%);
        transform: translateX(2px);
      }
    }
  }
}

// ========== 主内容区 ==========
.content {
  flex: 1;
  overflow-y: auto;
  background: transparent;
  padding: 28px;
  position: relative;

  @media (max-width: $breakpoint-mobile - 1) { padding: 16px 12px; }
  @media (min-width: $breakpoint-mobile) and (max-width: $breakpoint-tablet - 1) { padding: 22px 18px; }

  &.content--no-padding {
    padding: 0;
    overflow: hidden;
    position: relative;
  }
}

// ========== 驾驶舱全屏 ==========
.cockpit-fullscreen {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  z-index: 9999;
}

// ========== 登录页独立布局 ==========
.login-standalone {
  position: fixed;
  inset: 0;
  z-index: 9999;
  overflow: auto;
}

// ========== 移动端抽屉 ==========
.mobile-drawer {
  :deep(.el-drawer) {
    background: hsl(0 0% 100% / 0.88) !important;
    backdrop-filter: saturate(180%) blur(28px);
    -webkit-backdrop-filter: saturate(180%) blur(28px);
  }

  .drawer-header {
    padding: 16px;
    border-bottom: 1px solid hsl(220 13% 91% / 0.5);

    .logo-text {
      font-size: 16px;
      font-weight: 800;
      color: hsl(224 71% 4%);
      letter-spacing: -0.02em;
    }
  }

  :deep(.el-drawer__body) { padding: 0; }
}

.mobile-menu {
  border-right: none;
  background: transparent;
  padding: 10px;

  .el-menu-item {
    height: 48px !important;
    line-height: 48px !important;
    min-height: 48px !important;
    margin: 4px 0;
    border-radius: 14px;
    font-size: 15px;
    color: hsl(220 9% 46%);
    font-weight: 600;
    transition: all 0.28s cubic-bezier(0.4, 0, 0.2, 1);

    .el-icon {
      font-size: 18px;
      margin-right: 12px;
      color: hsl(220 9% 55%);
    }

    &.is-active {
      background: hsl(var(--primary-h) var(--primary-s) var(--primary-l) / 0.10);
      color: hsl(var(--primary-h) var(--primary-s) calc(var(--primary-l) - 5%));
      font-weight: 700;
      .el-icon { color: hsl(var(--primary-h) var(--primary-s) var(--primary-l)); }
    }

    &:not(.is-active):hover {
      background: hsl(0 0% 100% / 0.45);
      color: hsl(224 71% 4%);
    }
  }

  :deep(.el-sub-menu) {
    margin-bottom: 4px;

    .el-sub-menu__title {
      height: 44px !important;
      line-height: 44px !important;
      min-height: 44px !important;
      margin: 4px 0;
      border-radius: 14px;
      font-size: 13px;
      font-weight: 700;
      color: hsl(220 9% 55%);

      .el-icon { font-size: 17px; margin-right: 10px; }
      &:hover { background: hsl(0 0% 100% / 0.40); color: hsl(220 9% 35%); }
    }

    &.is-opened > .el-sub-menu__title { color: hsl(224 71% 4%); }
  }
}

// ========== 页面过渡动画 ==========
.page-fade-enter-active {
  transition: opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1), transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.page-fade-leave-active {
  transition: opacity 0.18s cubic-bezier(0.4, 0, 0.2, 1), transform 0.18s cubic-bezier(0.4, 0, 0.2, 1);
}
.page-fade-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}
.page-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.99);
}
</style>
