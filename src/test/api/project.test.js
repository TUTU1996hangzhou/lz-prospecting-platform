import { describe, it, expect, beforeAll, afterAll } from 'vitest'

// API base URL for testing
const API_BASE = 'http://localhost:3002'

let authToken = null

// Helper to make requests (auto-attaches auth token if available)
async function apiRequest(method, path, body = null) {
  const headers = { 'Content-Type': 'application/json' }
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`
  }
  const options = { method, headers }
  if (body) {
    options.body = JSON.stringify(body)
  }
  const res = await fetch(`${API_BASE}${path}`, options)
  return res.json()
}

// Login before running tests
beforeAll(async () => {
  const result = await apiRequest('POST', '/api/auth/login', {
    username: 'admin',
    password: 'admin123'
  })
  if (result.code === 200) {
    authToken = result.data.accessToken || result.data.token
  }
})

// Mock project data for testing
const testProject = {
  name: '测试项目_Vitest_' + Date.now(),
  type: 'PROSPECTING',
  typeName: '考古勘探项目',
  commissionTime: '2026-03-15',
  province: '浙江省',
  city: '杭州市',
  district: '余杭区',
  address: '良渚街道梦栖路',
  area: 15000,
  remark: '自动化测试创建',
  entrustingUnit: '浙江省文物局',
  localHeritageOffice: '杭州市文物局',
  constructionUnit: '良渚古城资产公司',
  teamLeader: '张三',
  status: 1,
  urgency: 1,
  processPhase: 1
}

describe('Project API Tests', () => {
  let createdProjectId = null

  it('GET /api/projects - should return project list', async () => {
    const result = await apiRequest('GET', '/api/projects')
    expect(result.code).toBe(200)
    expect(result.data).toHaveProperty('records')
    expect(result.data).toHaveProperty('total')
    expect(Array.isArray(result.data.records)).toBe(true)
  })

  it('POST /api/projects - should create a new project', async () => {
    const result = await apiRequest('POST', '/api/projects', testProject)
    expect(result.code).toBe(200)
    expect(result.data).toHaveProperty('projectId')
    createdProjectId = result.data.projectId
  })

  it('GET /api/projects/:id - should return project details', async () => {
    if (!createdProjectId) {
      console.warn('Skipping - no project created in previous test')
      return
    }
    const result = await apiRequest('GET', `/api/projects/${createdProjectId}`)
    expect(result.code).toBe(200)
    expect(result.data.name).toBe(testProject.name)
    expect(result.data.province).toBe(testProject.province)
    expect(result.data.city).toBe(testProject.city)
  })

  it('PUT /api/projects/:id - should update project', async () => {
    if (!createdProjectId) {
      console.warn('Skipping - no project created')
      return
    }
    const updateData = {
      ...testProject,
      teamLeader: '李四',
      area: 20000
    }
    const result = await apiRequest('PUT', `/api/projects/${createdProjectId}`, updateData)
    expect(result.code).toBe(200)
  })

  it('GET /api/projects/:id - should reflect updates', async () => {
    if (!createdProjectId) {
      console.warn('Skipping - no project created')
      return
    }
    const result = await apiRequest('GET', `/api/projects/${createdProjectId}`)
    expect(result.data.teamLeader).toBe('李四')
    expect(result.data.area).toBe(20000)
  })

  it('DELETE /api/projects/:id - should delete project', async () => {
    if (!createdProjectId) {
      console.warn('Skipping - no project created')
      return
    }
    const result = await apiRequest('DELETE', `/api/projects/${createdProjectId}`)
    expect(result.code).toBe(200)
  })

  it('GET /api/projects/:id - should return 404 after deletion', async () => {
    if (!createdProjectId) {
      console.warn('Skipping - no project created')
      return
    }
    const result = await apiRequest('GET', `/api/projects/${createdProjectId}`)
    expect(result.code).toBe(404)
  })

  it('GET /api/statistics - should return project statistics', async () => {
    const result = await apiRequest('GET', '/api/statistics')
    expect(result.code).toBe(200)
    expect(result.data).toHaveProperty('total')
    expect(result.data).toHaveProperty('normal')
    expect(result.data).toHaveProperty('abnormal')
  })
})

describe('Project Filtering & Search Tests', () => {
  it('GET /api/projects?keyword= - should filter by keyword', async () => {
    const result = await apiRequest('GET', '/api/projects?keyword=良渚')
    expect(result.code).toBe(200)
    // All records should contain 良渚 in some field
    result.data.records.forEach(record => {
      const match = record.name?.includes('良渚') ||
        record.entrustingUnit?.includes('良渚') ||
        record.teamLeader?.includes('良渚') ||
        record.address?.includes('良渚')
      expect(match).toBeTruthy()
    })
  })

  it('GET /api/projects?status= - should filter by status', async () => {
    const result = await apiRequest('GET', '/api/projects?status=true')
    expect(result.code).toBe(200)
    result.data.records.forEach(record => {
      expect(record.status).toBe(true)
    })
  })

  it('GET /api/projects?type= - should filter by project type', async () => {
    const result = await apiRequest('GET', '/api/projects?type=PROSPECTING')
    expect(result.code).toBe(200)
    result.data.records.forEach(record => {
      expect(record.type).toBe('PROSPECTING')
    })
  })
})

describe('Project Types & Constants Tests', () => {
  it('GET /api/projects/types - should return project types', async () => {
    const result = await apiRequest('GET', '/api/projects/types')
    expect(result.code).toBe(200)
    expect(Array.isArray(result.data)).toBe(true)
    expect(result.data.length).toBeGreaterThan(0)
    expect(result.data[0]).toHaveProperty('id')
    expect(result.data[0]).toHaveProperty('name')
  })

  it('GET /api/events/types - should return event types', async () => {
    const result = await apiRequest('GET', '/api/events/types')
    expect(result.code).toBe(200)
    expect(Array.isArray(result.data)).toBe(true)
    expect(result.data.length).toBeGreaterThan(0)
  })
})