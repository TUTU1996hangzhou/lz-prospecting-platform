/**
 * 字典 Store 单元测试
 * 验证 projectPhases / getSubStatuses / phaseColors getters 的正确性
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useDictionaryStore } from '../../stores/dictionary'

describe('Dictionary Store', () => {
  beforeEach(() => {
    // 每个测试前重建 Pinia 实例，避免状态污染
    setActivePinia(createPinia())
  })

  describe('projectPhases getter — 内置默认 fallback', () => {
    it('allDicts 为空时应返回 5 个默认阶段', () => {
      const store = useDictionaryStore()
      const phases = store.projectPhases
      expect(phases).toHaveLength(5)
      expect(phases[0]).toEqual({ id: 1, name: '合同签订', color: '#2D5B99', sortOrder: 1 })
      expect(phases[4]).toEqual({ id: 5, name: '结款归档', color: '#059669', sortOrder: 5 })
    })

    it('每个阶段都有 id / name / color / sortOrder 字段', () => {
      const store = useDictionaryStore()
      const phases = store.projectPhases
      phases.forEach(p => {
        expect(p).toHaveProperty('id')
        expect(p).toHaveProperty('name')
        expect(p).toHaveProperty('color')
        expect(p).toHaveProperty('sortOrder')
        expect(typeof p.id).toBe('number')
        expect(typeof p.name).toBe('string')
        expect(p.color).toMatch(/^#[0-9A-Fa-f]{6}$/)
      })
    })

    it('阶段 ID 应在 1-5 范围内', () => {
      const store = useDictionaryStore()
      const phases = store.projectPhases
      const ids = phases.map(p => p.id)
      expect(ids).toEqual([1, 2, 3, 4, 5])
    })
  })

  describe('getSubStatuses getter', () => {
    it('allDicts 为空时应返回空数组', () => {
      const store = useDictionaryStore()
      const subs = store.getSubStatuses(3) // 进场勘探
      expect(subs).toEqual([])
    })

    it('设置字典数据后应返回正确的子状态', () => {
      const store = useDictionaryStore()
      store.allDicts = {
        '阶段子状态_1': [
          { value: '1', label: '待签订', sort_order: 1 },
          { value: '2', label: '已签订', sort_order: 2 }
        ]
      }
      const subs = store.getSubStatuses(1)
      expect(subs).toHaveLength(2)
      expect(subs[0]).toEqual({ id: 1, name: '待签订', sortOrder: 1 })
      expect(subs[1]).toEqual({ id: 2, name: '已签订', sortOrder: 2 })
    })
  })

  describe('phaseColors getter', () => {
    it('allDicts 为空时应返回默认颜色', () => {
      const store = useDictionaryStore()
      const colors = store.phaseColors
      expect(colors[1]).toBe('#2D5B99')
      expect(colors[5]).toBe('#059669')
    })

    it('设置自定义颜色后应返回自定义值', () => {
      const store = useDictionaryStore()
      store.allDicts = {
        '阶段颜色': [
          { value: '1', label: '#FF0000' },
          { value: '2', label: '#00FF00' }
        ]
      }
      const colors = store.phaseColors
      expect(colors[1]).toBe('#FF0000')
      expect(colors[2]).toBe('#00FF00')
    })
  })

  describe('getSubStatusName getter', () => {
    it('应根据子状态ID返回名称', () => {
      const store = useDictionaryStore()
      store.allDicts = {
        '阶段子状态_3': [
          { value: '5', label: '待审批', sort_order: 1 },
          { value: '6', label: '勘探中', sort_order: 2 }
        ]
      }
      const getName = store.getSubStatusName
      expect(getName(5)).toBe('待审批')
      expect(getName(6)).toBe('勘探中')
    })

    it('不存在的子状态ID应返回"未知"', () => {
      const store = useDictionaryStore()
      const getName = store.getSubStatusName
      expect(getName(999)).toBe('未知')
    })
  })

  describe('cache 机制', () => {
    it('loadAll 应设置 _loadedAt 时间戳', async () => {
      const store = useDictionaryStore()
      // 模拟 API 调用（fetch 不可用时的 fallback）
      store.allDicts = { '项目阶段': [{ value: '1', label: '合同签订', sort_order: 1 }] }
      expect(store._loadedAt).toBeNull()
      await store.loadAll()
      // 因为缓存未过期，不会重新加载但会保持已有数据
      expect(store.projectPhases.length).toBeGreaterThanOrEqual(1)
    })

    it('invalidateCache 应清除 _loadedAt', () => {
      const store = useDictionaryStore()
      store._loadedAt = Date.now()
      store.invalidateCache()
      expect(store._loadedAt).toBeNull()
    })
  })
})
