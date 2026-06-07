import { describe, it, expect, beforeAll } from 'vitest'

const API_BASE = 'http://localhost:3002'

let authToken = null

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

describe('Address Book API Tests', () => {
  const testContact = {
    name: '测试联系人_' + Date.now(),
    unit: '测试单位_' + Date.now(),
    position: '测试职位',
    phone: '13800138000',
    email: 'test@example.com',
    remark: '自动化测试添加'
  }

  let createdContactId = null

  beforeAll(async () => {
    const result = await apiRequest('POST', '/api/auth/login', {
      username: 'admin',
      password: 'admin123'
    })
    if (result.code === 200) {
      authToken = result.data.accessToken || result.data.token
    }
  })

  it('GET /api/address-book - should return contacts list', async () => {
    const result = await apiRequest('GET', '/api/address-book')
    expect(result.code).toBe(200)
    expect(Array.isArray(result.data.records)).toBe(true)
  })

  it('POST /api/address-book - should create a contact', async () => {
    const result = await apiRequest('POST', '/api/address-book', testContact)
    expect(result.code).toBe(200)
    expect(result.data).toHaveProperty('id')
    createdContactId = result.data.id
  })

  it('GET /api/address-book - should contain the new contact', async () => {
    const result = await apiRequest('GET', '/api/address-book')
    expect(result.code).toBe(200)
    // Find the contact we just created
    const found = result.data.records.find(c => c.id === createdContactId)
    expect(found).toBeDefined()
    expect(found.name).toBe(testContact.name)
  })

  it('PUT /api/address-book/:id - should update contact', async () => {
    if (!createdContactId) {
      console.warn('Skipping - no contact created')
      return
    }
    const updateData = {
      ...testContact,
      name: '更新后的名称',
      phone: '13900139000'
    }
    const result = await apiRequest('PUT', `/api/address-book/${createdContactId}`, updateData)
    expect(result.code).toBe(200)
  })

  it('DELETE /api/address-book/:id - should delete contact', async () => {
    if (!createdContactId) {
      console.warn('Skipping - no contact created')
      return
    }
    const result = await apiRequest('DELETE', `/api/address-book/${createdContactId}`)
    expect(result.code).toBe(200)
  })

  it('GET /api/address-book - should not contain deleted contact', async () => {
    if (!createdContactId) {
      console.warn('Skipping - no contact created')
      return
    }
    const result = await apiRequest('GET', '/api/address-book')
    expect(result.code).toBe(200)
    const found = result.data.records.find(c => c.id === createdContactId)
    expect(found).toBeUndefined()
  })
})

describe('Address Book Search Tests', () => {
  it('GET /api/address-book?keyword= - should filter by keyword', async () => {
    const result = await apiRequest('GET', '/api/address-book?keyword=测试')
    expect(result.code).toBe(200)
    expect(Array.isArray(result.data.records)).toBe(true)
  })
})

describe('Contact Import/Export Tests', () => {
  it('GET /api/address-book/template - should return Excel template file', async () => {
    // Template endpoint returns binary file (Excel), not JSON
    // We test that it returns successfully by checking response headers
    const headers = {}
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`
    }
    const response = await fetch(`${API_BASE}/api/address-book/template`, { headers })
    expect(response.ok).toBeTruthy()
    const contentType = response.headers.get('content-type')
    expect(contentType).toContain('spreadsheetml')
  })

  it('POST /api/address-book/import - should handle array import', async () => {
    const contacts = [
      { name: '导入联系人A', unit: '单位A', phone: '111' },
      { name: '导入联系人B', unit: '单位B', phone: '222' }
    ]
    const result = await apiRequest('POST', '/api/address-book/import', { contacts })
    expect(result.code).toBe(200)
    expect(result.data).toHaveProperty('success')
  })
})