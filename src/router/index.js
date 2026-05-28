import { createRouter, createWebHistory } from 'vue-router'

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
    path: '/project-process',
    name: 'ProjectProcess',
    component: () => import('../views/process/ProjectProcess.vue'),
    meta: {
      title: '项目流程',
      menuIndex: 'ProjectProcess',
      requiresAuth: true
    }
  },
  {
    path: '/progress',
    name: 'Progress',
    component: () => import('../views/progress/Progress.vue'),
    meta: {
      title: '进度管理',
      menuIndex: 'Progress',
      requiresAuth: true
    }
  },
  {
    path: '/archive',
    name: 'Archive',
    component: () => import('../views/archive/Archive.vue'),
    meta: {
      title: '归档项目',
      menuIndex: 'Archive',
      requiresAuth: true
    }
  },
  {
    path: '/statistics',
    name: 'Statistics',
    component: () => import('../views/Statistics.vue'),
    meta: {
      title: '统计分析',
      menuIndex: 'Statistics',
      requiresAuth: true
    }
  },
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
    name: 'UserManagement',
    component: () => import('../views/system/UserManagement.vue'),
    meta: {
      title: '用户管理',
      menuIndex: 'UserManagement',
      requiresAuth: true,
      roles: ['ADMIN']
    }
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
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// 路由守卫
router.beforeEach((to, from, next) => {
  if (to.meta.title) {
    document.title = `${to.meta.title} - 良渚古城资产公司勘探项目管理平台`
  }

  // 检查是否需要登录
  if (to.meta.requiresAuth !== false) {
    const token = localStorage.getItem('accessToken')
    const loginTime = localStorage.getItem('loginTime')
    const now = Date.now()
    const sevenDays = 7 * 24 * 60 * 60 * 1000

    // 检查 Token 是否过期（7天）
    if (!token || (loginTime && now - parseInt(loginTime) > sevenDays)) {
      // Token 过期或不存在，清除并跳转到登录页
      localStorage.removeItem('accessToken')
      localStorage.removeItem('userInfo')
      localStorage.removeItem('loginTime')
      next({ name: 'Login' })
      return
    }

    // 检查角色权限
    if (to.meta.roles && to.meta.roles.length > 0) {
      const userInfo = localStorage.getItem('userInfo')
      if (userInfo) {
        const user = JSON.parse(userInfo)
        if (!to.meta.roles.includes(user.role)) {
          // 用户角色不在允许列表中，跳转到项目列表
          next({ name: 'ProjectList' })
          return
        }
      }
    }
  }

  next()
})

export default router