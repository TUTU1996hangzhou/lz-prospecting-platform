import { defineStore } from 'pinia'
import {
  getProjectList,
  getProjectDetail,
  getProjectStatistics
} from '../api/project'
import dayjs from 'dayjs'

/**
 * 项目数据状态管理
 * 集中管理项目列表、当前详情、统计数据
 * 避免各组件重复请求
 */
export const useProjectStore = defineStore('project', {
  state: () => ({
    // 项目列表
    list: [],
    // 列表总数
    total: 0,
    // 列表加载状态
    listLoading: false,
    // 当前页码
    currentPage: 1,
    // 每页条数
    pageSize: 20,
    // 列表查询参数（关键词、筛选等）
    listQuery: {},
    // 当前查看的项目详情
    currentDetail: null,
    // 详情加载状态
    detailLoading: false,
    // 项目统计数据
    statistics: null,
    // 统计加载状态
    statisticsLoading: false,
    // 最后一次列表拉取时间（用于缓存判断）
    lastFetchTime: 0,
    // 统计数据最后拉取时间
    statsLastFetchTime: 0,
    // 数据是否需要刷新（其他页面修改后设为 true）
    needsRefresh: false,
    // 缓存有效期（毫秒）- 默认15分钟
    cacheTTL: 15 * 60 * 1000,
    // stale-while-revalidate 宽限期（额外缓存5分钟）
    staleTimeout: 5 * 60 * 1000
  }),

  getters: {
    /** 按阶段分组 */
    projectsByPhase: (state) => {
      const phases = {
        1: { name: '合同签订', color: '#2D5B99', projects: [] },
        2: { name: '现场踏勘', color: '#3A7D44', projects: [] },
        3: { name: '进场勘探', color: '#D97706', projects: [] },
        4: { name: '报告审核', color: '#7C3AED', projects: [] },
        5: { name: '结款归档', color: '#10B981', projects: [] }
      }
      state.list.forEach(p => {
        const phase = p.processPhase || 1
        if (phases[phase]) {
          phases[phase].projects.push(p)
        }
      })
      return Object.values(phases)
    },

    /** 阶段统计 */
    phaseStats: (state) => {
      const phases = [
        { name: '合同签订', count: 0, color: '#2D5B99' },
        { name: '现场踏勘', count: 0, color: '#3A7D44' },
        { name: '进场勘探', count: 0, color: '#D97706' },
        { name: '报告审核', count: 0, color: '#7C3AED' },
        { name: '结款归档', count: 0, color: '#10B981' }
      ]
      state.list.forEach(p => {
        const phase = (p.processPhase || 1) - 1
        if (phase >= 0 && phase < phases.length) {
          phases[phase].count++
        }
      })
      return phases
    },

    /** 总项目数 */
    totalProjects: (state) => state.total || state.list.length,

    /** 总面积 */
    totalArea: (state) => state.list.reduce((sum, p) => sum + (p.area || 0), 0),

    /** 总合同金额 */
    totalAmount: (state) => state.list.reduce((sum, p) => {
      const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
      return sum + (bp.totalAmount || 0)
    }, 0),

    /** 已收款金额 */
    receivedAmount: (state) => state.list.reduce((sum, p) => {
      const bp = typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {})
      return sum + (bp.receivedAmount || 0)
    }, 0),

    /** 今日新增项目数 */
    todayNewCount: (state) => {
      const today = dayjs().format('YYYY-MM-DD')
      return state.list.filter(p => {
        const ct = p.commissionTime || p.created_at
        return ct && dayjs(ct).format('YYYY-MM-DD') === today
      }).length
    },

    /** 列表数据是否新鲜（在缓存 TTL 内） */
    isDataFresh: (state) => {
      return Date.now() - state.lastFetchTime < state.cacheTTL
    },

    /** 数据是否过期但可继续使用（超过 TTL 但在 staleTimeout 内） */
    isDataStale: (state) => {
      const age = Date.now() - state.lastFetchTime
      return age >= state.cacheTTL && age < (state.cacheTTL + state.staleTimeout)
    },

    /** 应该后台刷新（在 TTL 内但数据较旧，或已过期但不是非常旧） */
    shouldBackgroundRevalidate: (state) => {
      const age = Date.now() - state.lastFetchTime
      return age > state.cacheTTL && age < (state.cacheTTL + state.staleTimeout)
    },
  },

  actions: {
    /** 获取项目列表（带 stale-while-revalidate 缓存策略） */
    async fetchList(params = {}, options = {}) {
      const { forceRefresh = false, useStale = true } = options

      // 如果数据新鲜且无强制刷新，使用缓存
      if (this.isDataFresh && this.list.length > 0 && !this.needsRefresh && Object.keys(params).length === 0 && !forceRefresh) {
        return { data: { records: this.list, total: this.total } }
      }

      // 如果数据过期但在宽限期内，先返回过期数据，同时后台刷新
      if (this.shouldBackgroundRevalidate && this.list.length > 0 && !this.needsRefresh && Object.keys(params).length === 0 && useStale) {
        // 立即返回缓存数据，后台刷新
        this.refreshListInBackground(params)
        return { data: { records: this.list, total: this.total } }
      }

      this.listLoading = true
      try {
        const mergedParams = {
          page: this.currentPage,
          pageSize: this.pageSize,
          ...this.listQuery,
          ...params
        }
        const res = await getProjectList(mergedParams)
        const data = res.data || res

        this.list = data.records || data.list || []
        this.total = data.total || this.list.length
        this.lastFetchTime = Date.now()
        this.needsRefresh = false

        return res
      } finally {
        this.listLoading = false
      }
    },

    /** 后台刷新列表（用于 stale-while-revalidate） */
    async refreshListInBackground(params = {}) {
      try {
        const mergedParams = {
          page: this.currentPage,
          pageSize: this.pageSize,
          ...this.listQuery,
          ...params
        }
        const res = await getProjectList(mergedParams)
        const data = res.data || res

        // 无感更新
        this.list = data.records || data.list || []
        this.total = data.total || this.list.length
        this.lastFetchTime = Date.now()
        this.needsRefresh = false
      } catch (e) {
        console.warn('后台刷新列表失败:', e)
      }
    },

    /** 获取全部项目（不分页，用于驾驶舱等需要全量数据的场景） */
    async fetchAllProjects() {
      if (this.isDataFresh && this.list.length > 0 && !this.needsRefresh) {
        return this.list
      }

      this.listLoading = true
      try {
        const res = await getProjectList({ page: 1, pageSize: 1000 })
        const data = res.data || res

        this.list = data.records || data.list || []
        this.total = data.total || this.list.length
        this.lastFetchTime = Date.now()
        this.needsRefresh = false

        return this.list
      } finally {
        this.listLoading = false
      }
    },

    /** 获取项目详情 */
    async fetchDetail(projectId) {
      // 如果缓存的项目与请求的 ID 一致，直接返回
      if (this.currentDetail && this.currentDetail.projectId === projectId) {
        return this.currentDetail
      }

      this.detailLoading = true
      try {
        const res = await getProjectDetail(projectId)
        this.currentDetail = res.data || res
        return this.currentDetail
      } finally {
        this.detailLoading = false
      }
    },

    /** 获取统计数据（带缓存，15分钟内不重复请求） */
    async fetchStatistics() {
      // 统计数据缓存判断
      const statsAge = Date.now() - this.statsLastFetchTime
      if (statsAge < this.cacheTTL && this.statistics && !this.needsRefresh) {
        return { data: this.statistics }
      }

      // 后台刷新
      if (this.statistics && statsAge < this.cacheTTL + this.staleTimeout) {
        // 先返回过期数据，后台刷新
        this.refreshStatisticsInBackground()
        return { data: this.statistics }
      }

      this.statisticsLoading = true
      try {
        const res = await getProjectStatistics()
        this.statistics = res.data || res
        this.statsLastFetchTime = Date.now()
        return this.statistics
      } finally {
        this.statisticsLoading = false
      }
    },

    /** 后台刷新统计数据 */
    async refreshStatisticsInBackground() {
      try {
        const res = await getProjectStatistics()
        this.statistics = res.data || res
        this.statsLastFetchTime = Date.now()
      } catch (e) {
        console.warn('后台刷新统计数据失败:', e)
      }
    },

    /** 标记数据需要刷新（在项目创建/编辑/删除后调用） */
    markNeedsRefresh() {
      this.needsRefresh = true
      this.currentDetail = null
    },

    /** 更新查询参数 */
    setQuery(query) {
      this.listQuery = { ...this.listQuery, ...query }
      this.currentPage = 1
    },

    /** 设置页码 */
    setPage(page) {
      this.currentPage = page
    },

    /** 设置每页条数 */
    setPageSize(size) {
      this.pageSize = size
      this.currentPage = 1
    }
  }
})
