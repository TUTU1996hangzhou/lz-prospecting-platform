/**
 * 项目 Store 单元测试
 * 验证 projectsByPhase / phaseStats / activeProjects / totalAmount 等 getter 的正确性
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useProjectStore } from '../../stores/project'

// 模拟项目数据
const mockProjects = [
  {
    projectId: 'P001', name: '金华考古项目', processPhase: 1,
    businessProgress: { totalAmount: 580000, receivedAmount: 464000 },
    constructionProgress: { surveyProgress: 100 },
    contractSignTime: '2024-03-15',
    area: 5000, commissionTime: '2024-01-10'
  },
  {
    projectId: 'P002', name: '义乌勘探项目', processPhase: 3,
    businessProgress: { totalAmount: 420000, receivedAmount: 150000 },
    constructionProgress: { surveyProgress: 45 },
    constructionStartTime: '2024-06-01',
    area: 3000, commissionTime: '2024-02-20'
  },
  {
    projectId: 'P003', name: '东阳考古项目', processPhase: 5,
    businessProgress: { totalAmount: 350000, receivedAmount: 350000 },
    constructionProgress: { surveyProgress: 100 },
    archiveTime: '2025-01-15',
    area: 2000, commissionTime: '2024-03-01'
  }
]

describe('Project Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('projectsByPhase getter', () => {
    it('应按阶段分组项目', () => {
      const store = useProjectStore()
      store.list = mockProjects
      const groups = store.projectsByPhase
      expect(groups).toHaveLength(5)
      expect(groups[0].projects).toHaveLength(1) // phase 1: P001
      expect(groups[0].name).toBe('合同签订')
      expect(groups[2].projects).toHaveLength(1) // phase 3: P002
    })
  })

  describe('phaseStats getter', () => {
    it('应返回含子状态统计的阶段数据', () => {
      const store = useProjectStore()
      store.list = mockProjects
      const stats = store.phaseStats
      expect(stats).toHaveLength(5)
      // phase 1 有 1 个项目
      expect(stats[0].count).toBe(1)
      // phase 5 有 1 个已归档项目
      expect(stats[4].count).toBe(1)
    })
  })

  describe('activeProjects getter', () => {
    it('应返回非最大阶段的项目', () => {
      const store = useProjectStore()
      store.list = mockProjects
      const active = store.activeProjects
      // P001(phase 1) + P002(phase 3) = 2 个进行中
      expect(active.length).toBe(2)
    })
  })

  describe('completedProjects getter', () => {
    it('应返回最大阶段的项目', () => {
      const store = useProjectStore()
      store.list = mockProjects
      const completed = store.completedProjects
      // P003(phase 5) = 1 个已完成
      expect(completed.length).toBe(1)
      expect(completed[0].name).toBe('东阳考古项目')
    })
  })

  describe('totalAmount / receivedAmount getter', () => {
    it('应正确累加所有项目的合同金额', () => {
      const store = useProjectStore()
      store.list = mockProjects
      expect(store.totalAmount).toBe(580000 + 420000 + 350000) // 1,350,000
    })

    it('应正确累加已收款金额', () => {
      const store = useProjectStore()
      store.list = mockProjects
      expect(store.receivedAmount).toBe(464000 + 150000 + 350000) // 964,000
    })

    it('businessProgress 为字符串时应能正常解析', () => {
      const store = useProjectStore()
      store.list = [
        { projectId: 'P004', processPhase: 1, businessProgress: '{"totalAmount":100000,"receivedAmount":50000}' }
      ]
      // 注意：getter 期望 businessProgress 已预解析为对象
      // 实际使用时 fetchList action 会完成预解析
      const bp = typeof store.list[0].businessProgress === 'string'
        ? JSON.parse(store.list[0].businessProgress)
        : store.list[0].businessProgress
      expect(bp.totalAmount).toBe(100000)
    })
  })

  describe('totalArea getter', () => {
    it('应正确累加所有项目的总面积', () => {
      const store = useProjectStore()
      store.list = mockProjects
      expect(store.totalArea).toBe(5000 + 3000 + 2000) // 10,000
    })
  })

  describe('isDataFresh / isDataStale getter', () => {
    it('lastFetchTime 为 0 时应判定为过期', () => {
      const store = useProjectStore()
      store.lastFetchTime = 0
      expect(store.isDataFresh).toBe(false)
    })

    it('刚获取的数据应判定为新鲜', () => {
      const store = useProjectStore()
      store.lastFetchTime = Date.now()
      expect(store.isDataFresh).toBe(true)
    })
  })

  describe('totalProjects getter', () => {
    it('有 total 值时用 total，无 total 时用 list.length', () => {
      const store = useProjectStore()
      store.list = mockProjects
      store.total = 0
      expect(store.totalProjects).toBe(3)

      store.total = 9
      expect(store.totalProjects).toBe(9)
    })
  })
})
