/**
 * 电子台账 API 模块
 */
import request from './request'

// ===== 流程节点台账 =====
export const getProcessLedger = (params) => request({ url: '/api/process-ledger', method: 'get', params })
export const createProcessLedger = (data) => request({ url: '/api/process-ledger', method: 'post', data })
export const updateProcessLedger = (id, data) => request({ url: `/api/process-ledger/${id}`, method: 'put', data })
export const deleteProcessLedger = (id) => request({ url: `/api/process-ledger/${id}`, method: 'delete' })

// ===== 财务收支台账 =====
export const getFinanceLedger = (params) => request({ url: '/api/finance-ledger', method: 'get', params })
export const createFinanceLedger = (data) => request({ url: '/api/finance-ledger', method: 'post', data })
export const updateFinanceLedger = (id, data) => request({ url: `/api/finance-ledger/${id}`, method: 'put', data })
export const deleteFinanceLedger = (id) => request({ url: `/api/finance-ledger/${id}`, method: 'delete' })

// ===== 勘探数据台账 =====
export const getExplorationLedger = (params) => request({ url: '/api/exploration-ledger', method: 'get', params })
export const createExplorationLedger = (data) => request({ url: '/api/exploration-ledger', method: 'post', data })
export const updateExplorationLedger = (id, data) => request({ url: `/api/exploration-ledger/${id}`, method: 'put', data })
export const deleteExplorationLedger = (id) => request({ url: `/api/exploration-ledger/${id}`, method: 'delete' })

// ===== 归档材料台账 =====
export const getArchiveCompleteness = (params) => request({ url: '/api/ledger/archive-completeness', method: 'get', params })
export const refreshArchiveCompleteness = () => request({ url: '/api/ledger/archive-completeness/refresh', method: 'post' })
