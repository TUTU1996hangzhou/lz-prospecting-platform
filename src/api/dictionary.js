/**
 * 字典 API 模块 — 字典CRUD/类型别名/子集查询
 * 字典驱动阶段体系的核心数据源，所有页面从这读取阶段配置
 */
import request from './request'
import { withMock } from './index'
import mockService from './mockService'

// 获取所有字典（按类型分组）
export const getDictionaries = withMock(
  () => request({ url: '/api/dictionaries?groupByType=true', method: 'get' }),
  mockService.mockGetDictionaries
)

// 获取指定类型的字典
export const getDictionaryByType = withMock(
  (dictType) => request({ url: `/api/dictionaries/${encodeURIComponent(dictType)}`, method: 'get' }),
  mockService.mockGetDictionaryByType
)

// 添加字典项
export const addDictionaryItem = withMock(
  (data) => request({ url: '/api/dictionaries', method: 'post', data }),
  mockService.mockAddDictionaryItem
)

// 更新字典项
export const updateDictionaryItem = withMock(
  (id, data) => request({ url: `/api/dictionaries/${id}`, method: 'put', data }),
  mockService.mockUpdateDictionaryItem
)

// 删除字典项
export const deleteDictionaryItem = withMock(
  (id) => request({ url: `/api/dictionaries/${id}`, method: 'delete' }),
  mockService.mockDeleteDictionaryItem
)

// 批量更新排序
export const updateDictionarySort = withMock(
  (dictType, items) => request({ url: `/api/dictionaries/${encodeURIComponent(dictType)}/sort`, method: 'put', data: { items } }),
  mockService.mockUpdateDictionarySort
)

// 更新字典类型显示名称
export const updateDictTypeLabel = withMock(
  (dictType, displayName) => request({ url: `/api/dictionaries/type-label/${encodeURIComponent(dictType)}`, method: 'put', data: { displayName } }),
  () => Promise.resolve({ code: 200, message: 'ok' })
)

// 重置字典类型显示名称
export const resetDictTypeLabel = withMock(
  (dictType) => request({ url: `/api/dictionaries/type-label/${encodeURIComponent(dictType)}`, method: 'delete' }),
  () => Promise.resolve({ code: 200, message: 'ok' })
)

// ========== 字典子集查询（无Mock，直接查询） ==========

export const getPhaseList = () =>
  request({ url: '/api/dictionaries/type/项目阶段', method: 'get' })

export const getSubStatusList = (phaseId) =>
  request({ url: `/api/dictionaries/type/阶段子状态_${phaseId}`, method: 'get' })

export const getCities = () =>
  request({ url: '/api/dictionaries/type/城市', method: 'get' })

export const getSpecialties = () =>
  request({ url: '/api/dictionaries/type/专业', method: 'get' })

export const getMilestoneTemplates = () =>
  request({ url: '/api/dictionaries/type/里程碑模板', method: 'get' })
