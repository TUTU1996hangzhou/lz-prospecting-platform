import { defineStore } from 'pinia'

/**
 * 应用全局状态
 * 管理 UI 状态、侧边栏折叠、全局配置等
 */
export const useAppStore = defineStore('app', {
  state: () => ({
    // 侧边栏是否折叠
    sidebarCollapsed: false,
    // 全局加载状态
    globalLoading: false,
    // 页面标题
    pageTitle: '良渚古城资产公司勘探项目管理平台'
  }),

  actions: {
    /** 切换侧边栏 */
    toggleSidebar() {
      this.sidebarCollapsed = !this.sidebarCollapsed
    },

    /** 设置全局加载 */
    setGlobalLoading(loading) {
      this.globalLoading = loading
    },

    /** 设置页面标题 */
    setPageTitle(title) {
      this.pageTitle = title
      if (title) {
        document.title = `${title} - 良渚古城资产公司勘探项目管理平台`
      }
    }
  }
})
