import { defineStore } from 'pinia'

/**
 * 字典数据 Store — 字典驱动阶段体系的核心
 *
 * 【为什么需要字典驱动】
 * 以前阶段名称（"合同签订""现场踏勘"等）硬编码在前端代码里。
 * 领导想改个名字、加个阶段、调个颜色，都要改代码+重新部署。
 *
 * 现在所有阶段配置（名称、子状态、颜色）都存在数据库 dictionaries 表里，
 * 管理员在「系统设置→字典管理」界面就能改，不用动代码。
 *
 * 【数据流】
 * 数据库 dictionaries 表 → 后端 API /api/dictionaries → 本 Store 的 allDicts → 所有页面
 *
 * 【缓存策略】
 * 10分钟缓存：加载过一次后，10分钟内不重复请求后端。
 * 管理员在字典管理页面保存后，调用 invalidateCache() 强制刷新。
 *
 * 【字典类型一览】
 *   '项目阶段'     → 5大阶段（合同签订/现场踏勘/...）
 *   '阶段子状态_N'  → 每个阶段下的子状态
 *   '阶段颜色'     → 每个阶段的配色
 *   'projectType'  → 项目类型
 *   'projectStatus'→ 项目状态
 */
export const useDictionaryStore = defineStore('dictionary', {
  state: () => ({
    /** 所有字典数据，结构：{ '项目阶段': [...], '阶段颜色': [...], ... } */
    allDicts: {},
    // 缓存加载时间
    _loadedAt: null,
    // 缓存有效期：10分钟
    CACHE_TTL: 10 * 60 * 1000
  }),

  getters: {
    /** 5大阶段列表（含颜色）—— 内置默认 fallback，无需调用方兜底 */
    projectPhases(state) {
      const items = state.allDicts['项目阶段'] || []
      const defaultPhases = [
        { id: 1, name: '合同签订', color: '#2D5B99', sortOrder: 1 },
        { id: 2, name: '现场踏勘', color: '#3A7D44', sortOrder: 2 },
        { id: 3, name: '进场勘探', color: '#D97706', sortOrder: 3 },
        { id: 4, name: '报告审核', color: '#7C3AED', sortOrder: 4 },
        { id: 5, name: '结款归档', color: '#059669', sortOrder: 5 }
      ]
      if (!items.length) return defaultPhases

      const colorItems = state.allDicts['阶段颜色'] || []
      const colorMap = {}
      colorItems.forEach(c => { colorMap[parseInt(c.value)] = c.label })
      const defaultColors = { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#059669' }
      return items.map(item => ({
        id: parseInt(item.value),
        name: item.label,
        color: colorMap[parseInt(item.value)] || defaultColors[parseInt(item.value)] || '#9ca3af',
        sortOrder: parseInt(item.sort_order || item.sortOrder || 0)
      })).sort((a, b) => a.sortOrder - b.sortOrder)
    },

    /** 获取指定阶段的子状态列表 */
    getSubStatuses(state) {
      return (phaseId) => {
        const dictType = `阶段子状态_${phaseId}`
        return (state.allDicts[dictType] || []).map(item => ({
          id: parseInt(item.value),
          name: item.label,
          sortOrder: parseInt(item.sort_order || item.sortOrder || 0)
        })).sort((a, b) => a.sortOrder - b.sortOrder)
      }
    },

    /** 所有子状态（扁平列表） */
    allSubStatuses(state) {
      const all = []
      for (let i = 1; i <= 5; i++) {
        const dictType = `阶段子状态_${i}`
        const items = state.allDicts[dictType] || []
        items.forEach(item => {
          all.push({
            id: parseInt(item.value),
            name: item.label,
            parentId: i,
            sortOrder: parseInt(item.sort_order || item.sortOrder || 0)
          })
        })
      }
      return all
    },

    /** 根据子状态ID查名称 */
    getSubStatusName() {
      return (subId) => {
        const found = this.allSubStatuses.find(s => s.id === subId)
        return found ? found.name : '未知'
      }
    },

    /** 阶段颜色映射 { phaseId: colorHex } */
    phaseColors(state) {
      const colorItems = state.allDicts['阶段颜色'] || []
      const defaultColors = { 1: '#2D5B99', 2: '#3A7D44', 3: '#D97706', 4: '#7C3AED', 5: '#059669' }
      if (!colorItems.length) return defaultColors
      const map = {}
      colorItems.forEach(c => {
        map[parseInt(c.value)] = c.label
      })
      return map
    }
  },

  actions: {
    /** 加载所有字典（带10分钟缓存） */
    async loadAll() {
      if (this._loadedAt && Date.now() - this._loadedAt < this.CACHE_TTL) return

      try {
        // 调用后端字典API（按type分组返回）
        const token = localStorage.getItem('accessToken')
        const res = await fetch('/api/dictionaries?groupByType=true', {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()

        // 后端可能返回 { data: {...} } 或直接返回分组对象
        const grouped = data.data || data
        if (typeof grouped === 'object' && !Array.isArray(grouped)) {
          this.allDicts = grouped
        } else if (Array.isArray(grouped)) {
          // 如果后端返回扁平数组，前端分组
          const map = {}
          grouped.forEach(item => {
            const type = item.dict_type || item.dictType
            if (!map[type]) map[type] = []
            map[type].push(item)
          })
          this.allDicts = map
        }
        this._loadedAt = Date.now()
      } catch (e) {
        console.warn('字典加载失败，使用默认值:', e)
        // 使用内置默认值作为 fallback
        this.allDicts = {
          '项目阶段': [
            { value: '1', label: '合同签订', sort_order: 1 },
            { value: '2', label: '现场踏勘', sort_order: 2 },
            { value: '3', label: '进场勘探', sort_order: 3 },
            { value: '4', label: '报告审核', sort_order: 4 },
            { value: '5', label: '结款归档', sort_order: 5 }
          ]
        }
        this._loadedAt = Date.now()
      }
    },

    /** 强制刷新缓存（字典被管理员修改后调用） */
    invalidateCache() {
      this._loadedAt = null
    }
  }
})
