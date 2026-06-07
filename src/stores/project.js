import { defineStore } from 'pinia'
import {
  getProjectList,
  getProjectDetail,
  getProjectStatistics,
  startPhase,
  completePhase,
  updateMilestones,
  recordPayment
} from '../api/project'
import { deriveSubStatus } from '../constants/project'
import { useDictionaryStore } from './dictionary'
import dayjs from 'dayjs'

/**
 * 项目数据状态管理 (Pinia Store)
 *
 * 【核心价值】所有页面共享同一份项目数据，不用每个页面各自请求。
 * 看板、进度跟踪、时间线、驾驶舱 → 都读这里的 list 和 statistics。
 *
 * 【SWR 缓存策略】（Stale-While-Revalidate）
 * 类似"先用旧数据顶着，后台偷偷刷新"：
 * ┌─────────────────┬──────────────────┬──────────────────────┐
 * │  距上次请求时间   │     策略          │      用户体验         │
 * ├─────────────────┼──────────────────┼──────────────────────┤
 * │ < 15 分钟        │ 直接用缓存        │ 秒开，不等待          │
 * │ 15~20 分钟       │ 先用缓存+后台刷新  │ 不卡顿，数据最终一致   │
 * │ > 20 分钟        │ 强制拉新数据      │ 显示 loading          │
 * │ 手动 needsRefresh │ 强制拉新数据      │ 增删改后立即同步       │
 * └─────────────────┴──────────────────┴──────────────────────┘
 */
export const useProjectStore = defineStore('project', {
  state: () => ({
    /** 项目列表（核心数据，所有页面共享） */
    list: [],
    /** 项目总数 */
    total: 0,
    /** 列表是否正在加载 */
    listLoading: false,
    /** 当前页码 */
    currentPage: 1,
    /** 每页条数 */
    pageSize: 20,
    /** 列表查询参数（关键词、类型筛选等） */
    listQuery: {},
    /** 当前查看的项目详情（ProjectDetail 页面使用） */
    currentDetail: null,
    /** 详情是否正在加载 */
    detailLoading: false,
    /** 统计数据（Dashboard / Reports 页面使用） */
    statistics: null,
    /** 统计数据是否正在加载 */
    statisticsLoading: false,
    /** 最后一次列表拉取的时间戳（SWR 缓存判断依据） */
    lastFetchTime: 0,
    /** 统计数据最后拉取时间 */
    statsLastFetchTime: 0,
    /** 标记数据需要强制刷新（增删改操作后设为 true） */
    needsRefresh: false,
    /** SWR 缓存有效期：15 分钟 */
    cacheTTL: 15 * 60 * 1000,
    /** SWR 宽限期：缓存过期后再多撑 5 分钟（赶时间的人不等待） */
    staleTimeout: 5 * 60 * 1000,
    /** 合同总额汇总 */
    totalContractAmount: 0,
    /** 已收款汇总 */
    paidAmount: 0,
    /** 收款状态 */
    paymentStatus: 'unknown',
  }),

  getters: {
    /** 按大阶段分组（5组） — 阶段列表从字典动态获取 */
    projectsByPhase: (state) => {
      let phases
      try {
        const dictStore = useDictionaryStore()
        phases = dictStore.projectPhases
      } catch {
        phases = []
      }
      const groups = {}
      phases.forEach(p => {
        groups[p.id] = { name: p.name, color: p.color || '#9ca3af', projects: [] }
      })
      state.list.forEach(p => {
        const phase = p.processPhase || 1
        if (groups[phase]) groups[phase].projects.push(p)
      })
      return Object.values(groups)
    },

    /** 阶段统计（含子状态） */
    phaseStats: (state) => {
      let phases
      try {
        const dictStore = useDictionaryStore()
        phases = dictStore.projectPhases
      } catch {
        phases = []
      }
      return phases.map(phase => {
        const phaseProjects = state.list.filter(p => (p.processPhase || 1) === phase.id)
        let subs = []
        try {
          const dictStore = useDictionaryStore()
          subs = dictStore.getSubStatuses(phase.id)
        } catch {}
        return {
          id: phase.id,
          name: phase.name,
          color: phase.color || '#9ca3af',
          count: phaseProjects.length,
          subs: subs.map(sub => ({
            id: sub.id,
            name: sub.name,
            count: phaseProjects.filter(p => deriveSubStatus(p) === sub.id).length
          }))
        }
      })
    },

    /** 进行中项目（非最大阶段） */
    activeProjects: (state) => {
      let maxPhase = 5
      try {
        const dictStore = useDictionaryStore()
        if (dictStore.projectPhases.length) {
          maxPhase = Math.max(...dictStore.projectPhases.map(p => p.id))
        }
      } catch {}
      return state.list.filter(p => (p.processPhase || 1) < maxPhase)
    },

    /** 已完成项目（最大阶段） */
    completedProjects: (state) => {
      let maxPhase = 5
      try {
        const dictStore = useDictionaryStore()
        if (dictStore.projectPhases.length) {
          maxPhase = Math.max(...dictStore.projectPhases.map(p => p.id))
        }
      } catch {}
      return state.list.filter(p => p.processPhase === maxPhase)
    },

    /** 总项目数 */
    totalProjects: (state) => state.total || state.list.length,

    /** 总面积 */
    totalArea: (state) => state.list.reduce((sum, p) => sum + (p.area || 0), 0),

    /** 总合同金额（businessProgress 已预解析，无需 JSON.parse） */
    totalAmount: (state) => state.list.reduce((sum, p) => {
      const bp = p.businessProgress || {}
      return sum + (bp.totalAmount || 0)
    }, 0),

    /** 已收款金额 */
    receivedAmount: (state) => state.list.reduce((sum, p) => {
      const bp = p.businessProgress || {}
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
    /**
     * 获取项目列表（SWR 缓存策略）
     *
     * 【三级判断逻辑】
     * 1. 数据新鲜（<15分钟）→ 直接返回缓存，不发请求
     * 2. 数据陈旧但可接受（15-20分钟）→ 先返回缓存，后台静默刷新
     * 3. 数据过期（>20分钟）或强制刷新 → 显示 loading，拉新数据
     *
     * @param {Object} params - 查询参数（keyword, type, status 等）
     * @param {Object} options - forceRefresh: 强制刷新, useStale: 是否使用过期缓存
     */
    async fetchList(params = {}, options = {}) {
      const { forceRefresh = false, useStale = true } = options

      // Level 1: 数据还很新鲜 → 直接用缓存
      if (this.isDataFresh && this.list.length > 0 && !this.needsRefresh && Object.keys(params).length === 0 && !forceRefresh) {
        return { data: { records: this.list, total: this.total } }
      }

      // Level 2: 数据有点旧但还能用 → 缓存先顶上，后台偷偷刷新
      if (this.shouldBackgroundRevalidate && this.list.length > 0 && !this.needsRefresh && Object.keys(params).length === 0 && useStale) {
        this.refreshListInBackground(params)  // 后台刷新，不等结果
        return { data: { records: this.list, total: this.total } }
      }

      // Level 3: 过期或首次加载 → 老实等新数据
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

        this.list = (data.records || data.list || []).map(p => ({
          ...p,
          // 预解析 JSON 字段，避免 getter 中重复 JSON.parse
          businessProgress: typeof p.businessProgress === 'string' ? JSON.parse(p.businessProgress || '{}') : (p.businessProgress || {}),
          constructionProgress: typeof p.constructionProgress === 'string' ? JSON.parse(p.constructionProgress || '{}') : (p.constructionProgress || {})
        }))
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
    },

    /** 启动阶段 */
    async startPhase(projectId, data) {
      const res = await startPhase(projectId, data)
      this.markNeedsRefresh()
      return res
    },

    /** 完成阶段 */
    async completePhase(projectId, data) {
      const res = await completePhase(projectId, data)
      this.markNeedsRefresh()
      return res
    },

    /** 更新里程碑 */
    async updateMilestones(projectId, data) {
      const res = await updateMilestones(projectId, data)
      this.markNeedsRefresh()
      return res
    },

    /** 记录收款 */
    async recordPayment(projectId, data) {
      const res = await recordPayment(projectId, data)
      // 更新本地收款汇总
      this.paidAmount += (data.amount || 0)
      this.markNeedsRefresh()
      return res
    }
  }
})
