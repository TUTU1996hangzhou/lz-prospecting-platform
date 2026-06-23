import { createRouter, createWebHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '../stores/auth'

// Token 有效期配置
const ACCESS_TOKEN_TTL = 2 * 60 * 60 * 1000   // Access Token：2小时
const REFRESH_TOKEN_TTL = 7 * 24 * 60 * 60 * 1000 // Refresh Token：7天

const routes = [
  {
    path: '/',
    redirect: '/project-list'
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/login/Login.vue'),
    meta: {
      title: '用户登录',
      requiresAuth: false
    }
  },
  {
    path: '/project-list',
    name: 'ProjectList',
    component: () => import('../views/project/ProjectList.vue'),
    meta: {
      title: '项目列表',
      menuIndex: 'ProjectList',
      requiresAuth: true
    }
  },
  {
    path: '/archive',
    name: 'Archive',
    component: () => import('../views/project/ProjectArchiveList.vue'),
    meta: {
      title: '归档项目',
      menuIndex: 'Archive',
      requiresAuth: true
    }
  },
  // 旧统计分析页已合并到统计报表 /reports，保留重定向兼容书签
  { path: '/statistics', redirect: '/reports' },
  // ===== 新页面路由（Day 2-3 重构） =====
  {
    path: '/progress-tracking',
    name: 'ProgressTracking',
    component: () => import('../views/tracking/ProgressTracking.vue'),
    meta: {
      title: '进度跟踪',
      menuIndex: 'ProgressTracking',
      requiresAuth: true
    }
  },
  {
    path: '/timeline',
    name: 'Timeline',
    component: () => import('../views/tracking/Timeline.vue'),
    meta: {
      title: '时间线',
      menuIndex: 'Timeline',
      requiresAuth: true
    }
  },
  {
    path: '/reports',
    name: 'Reports',
    component: () => import('../views/tracking/Reports.vue'),
    meta: {
      title: '统计报表',
      menuIndex: 'Reports',
      requiresAuth: true
    }
  },
  // ===== 旧路径重定向（兼容） =====
  { path: '/project-process', redirect: '/progress-tracking' },
  { path: '/progress', redirect: '/progress-tracking' },
  { path: '/gantt', redirect: '/timeline' },
  { path: '/statistics-old', redirect: '/reports' },
  {
    path: '/address-book',
    name: 'AddressBook',
    component: () => import('../views/addressBook/AddressBook.vue'),
    meta: {
      title: '通讯录',
      menuIndex: 'AddressBook',
      requiresAuth: true
    }
  },
  {
    path: '/user-management',
    redirect: '/settings',
    meta: { requiresAuth: false }
  },
  {
    path: '/cockpit',
    name: 'Cockpit',
    component: () => import('../views/Cockpit.vue'),
    meta: {
      title: '项目驾驶舱',
      requiresAuth: true
    }
  },
  {
    path: '/project-detail/:id',
    name: 'ProjectDetail',
    component: () => import('../views/project/ProjectDetail.vue'),
    meta: {
      title: '项目详情',
      requiresAuth: true
    }
  },
  {
    path: '/project-edit/:id',
    name: 'ProjectEdit',
    component: () => import('../views/project/ProjectEdit.vue'),
    meta: {
      title: '编辑项目',
      requiresAuth: true
    }
  },
  {
    path: '/project-create',
    name: 'ProjectCreate',
    component: () => import('../views/project/ProjectCreate.vue'),
    meta: {
      title: '新建项目',
      requiresAuth: true
    }
  },
  {
    path: '/project-map',
    name: 'ProjectMap',
    component: () => import('../views/map/ProjectMap.vue'),
    meta: {
      title: '项目地图',
      requiresAuth: true
    }
  },
  // ===== 电子台账 =====
  {
    path: '/ledger/archive',
    name: 'ArchiveLedger',
    component: () => import('../views/ledger/ArchiveLedger.vue'),
    meta: { title: '归档材料台账', menuIndex: 'ArchiveLedger', requiresAuth: true }
  },
  {
    path: '/ledger/process',
    name: 'ProcessLedger',
    component: () => import('../views/ledger/ProcessLedger.vue'),
    meta: { title: '流程节点台账', menuIndex: 'ProcessLedger', requiresAuth: true }
  },
  {
    path: '/ledger/finance',
    name: 'FinanceLedger',
    component: () => import('../views/ledger/FinanceLedger.vue'),
    meta: { title: '财务收支台账', menuIndex: 'FinanceLedger', requiresAuth: true }
  },
  {
    path: '/ledger/exploration',
    name: 'ExplorationLedger',
    component: () => import('../views/ledger/ExplorationLedger.vue'),
    meta: { title: '勘探数据台账', menuIndex: 'ExplorationLedger', requiresAuth: true }
  },
  // ===== 数据交换 =====
  {
    path: '/data-exchange',
    name: 'DataExchange',
    component: () => import('../views/exchange/DataExchange.vue'),
    meta: {
      title: '数据交换',
      menuIndex: 'DataExchange',
      requiresAuth: true
    }
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('../views/dashboard/Dashboard.vue'),
    meta: {
      title: '经营决策看板',
      menuIndex: 'Dashboard',
      requiresAuth: true
    }
  },
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../views/system/Settings.vue'),
    meta: {
      title: '系统设置',
      menuIndex: 'Settings',
      requiresAuth: true
    }
  },
  {
    path: '/recycle-bin',
    name: 'RecycleBin',
    component: () => import('../views/recycle/RecycleBin.vue'),
    meta: {
      title: '回收站',
      menuIndex: 'RecycleBin',
      requiresAuth: true,
      roles: ['ADMIN']
    }
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    redirect: '/project-list',
    meta: { requiresAuth: false }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

/**
 * 全局路由守卫（导航拦截器）
 *
 * 【每次页面跳转都会经过这里，按顺序检查】
 *
 *  用户点击链接 / 输入URL
 *        ↓
 *  ① 更新页面标题
 *        ↓
 *  ② 是登录页？ → 是 → 直接放行（还没登录呢）
 *        ↓ 否
 *  ③ 有 Token 吗？ → 没有 → 踢到登录页
 *        ↓ 有
 *  ④ Refresh Token 过期了吗？（7天）
 *     → 过期 → 踢到登录页，清除所有缓存
 *        ↓ 未过期
 *  ⑤ Access Token 过期了吗？（2小时）
 *     → 过期 → 静默用 Refresh Token 换新的（用户无感知）
 *        ↓ 刷新成功
 *  ⑥ 需要特定角色吗？（如回收站只允许 ADMIN）
 *     → 角色不匹配 → 提示"无权限"，退回项目列表
 *        ↓ 通过
 *  ⑦ 放行，进入目标页面
 */
router.beforeEach(async (to, from, next) => {
  // ① 设置页面标题
  if (to.meta.title) {
    document.title = `${to.meta.title} - 良渚古城资产公司勘探项目管理平台`
  }

  // ② 登录页直接放行
  if (to.name === 'Login') {
    next()
    return
  }

  // ③④⑤ Token 校验（标记了 requiresAuth 的页面才需要）
  if (to.meta.requiresAuth !== false) {
    const authStore = useAuthStore()
    const token = authStore.accessToken || localStorage.getItem('accessToken')
    const loginTime = parseInt(localStorage.getItem('loginTime')) || 0

    // ④ Refresh Token 7天过期 → 彻底登出
    const refreshExpired = !loginTime || (Date.now() - loginTime) > REFRESH_TOKEN_TTL
    if (!token || refreshExpired) {
      authStore.logout()
      next({ name: 'Login', replace: true })
      return
    }

    // ⑤ Access Token 2小时过期 → 静默刷新（用户无感知）
    const accessExpired = !loginTime || (Date.now() - loginTime) > ACCESS_TOKEN_TTL
    if (accessExpired) {
      try {
        await authStore.refreshAccessToken()
      } catch {
        authStore.logout()
        next({ name: 'Login', replace: true })
        return
      }
    }

    // ⑥ 角色权限检查（routes 中配置了 roles: ['ADMIN'] 的页面）
    if (to.meta.roles && to.meta.roles.length > 0) {
      if (!authStore.hasRole(to.meta.roles)) {
        ElMessage.warning('无访问权限')
        next({ name: 'ProjectList' })
        return
      }
    }
  }

  // ⑦ 一切正常，放行
  next()
})

export default router