import { test, expect } from '@playwright/test'

const BASE_URL = 'http://localhost:3002'

test.describe('Data Persistence E2E Tests - Frontend Input to Database', () => {
  test('Project creation: all fields should persist correctly', async ({ page }) => {
    // Create project via API first
    const projectData = {
      name: '数据持久化测试_' + Date.now(),
      type: 'PROSPECTING',
      typeName: '考古勘探项目',
      commissionTime: '2026-03-15',
      startTime: '2026-03-20',
      endTime: '2026-06-30',
      province: '浙江省',
      city: '杭州市',
      district: '余杭区',
      address: '良渚街道梦栖小镇',
      area: 19297.5,
      remark: '包含特殊字符测试 ()[]-_',
      entrustingUnit: '浙江省文物考古研究所',
      localHeritageOffice: '杭州市文物局',
      constructionUnit: '杭州良渚古城资产经营管理有限公司',
      teamLeader: '张三',
      status: 1,
      urgency: 2,
      processPhase: 3,
      businessProgress: { totalAmount: 50000, receivedAmount: 30000, paymentProgress: 60 },
      constructionProgress: { surveyProgress: 75, exploredArea: 14473 }
    }

    // Create via API
    const createResponse = await page.request.post(`${BASE_URL}/api/projects`, {
      data: projectData
    })
    expect(createResponse.ok()).toBeTruthy()
    const createResult = await createResponse.json()
    expect(createResult.code).toBe(200)
    const projectId = createResult.data.projectId

    // Fetch from database
    const getResponse = await page.request.get(`${BASE_URL}/api/projects/${projectId}`)
    expect(getResponse.ok()).toBeTruthy()
    const getResult = await getResponse.json()
    expect(getResult.code).toBe(200)

    const saved = getResult.data

    // Verify all fields
    expect(saved.name).toBe(projectData.name)
    expect(saved.type).toBe(projectData.type)
    expect(saved.province).toBe(projectData.province)
    expect(saved.city).toBe(projectData.city)
    expect(saved.district).toBe(projectData.district)
    expect(saved.address).toBe(projectData.address)
    expect(saved.area).toBe(projectData.area)
    expect(saved.remark).toBe(projectData.remark)
    expect(saved.entrustingUnit).toBe(projectData.entrustingUnit)
    expect(saved.teamLeader).toBe(projectData.teamLeader)
    expect(saved.status).toBe(true) // 1 -> true
    expect(saved.urgency).toBe(2)
    expect(saved.processPhase).toBe(3)

    // Verify JSON fields
    expect(saved.businessProgress).toEqual(projectData.businessProgress)
    expect(saved.constructionProgress).toEqual(projectData.constructionProgress)

    // Verify date fields
    expect(saved.commissionTime).toBe(projectData.commissionTime)
    expect(saved.startTime).toBe(projectData.startTime)
    expect(saved.endTime).toBe(projectData.endTime)
  })

  test('Phase time fields should persist correctly', async ({ page }) => {
    const projectData = {
      name: '阶段时间测试_' + Date.now(),
      type: 'PROSPECTING',
      commissionTime: '2026-03-15',
      province: '浙江省',
      contractSignTime: '2026-03-16',
      surveyStartTime: '2026-03-20',
      constructionStartTime: '2026-04-01',
      reportSubmitTime: '2026-05-15',
      archiveTime: '2026-06-30'
    }

    const createResponse = await page.request.post(`${BASE_URL}/api/projects`, { data: projectData })
    const createResult = await createResponse.json()
    const projectId = createResult.data.projectId

    // Fetch and verify
    const getResponse = await page.request.get(`${BASE_URL}/api/projects/${projectId}`)
    const getResult = await getResponse.json()
    const saved = getResult.data

    expect(saved.contractSignTime).toBe('2026-03-16')
    expect(saved.surveyStartTime).toBe('2026-03-20')
    expect(saved.constructionStartTime).toBe('2026-04-01')
    expect(saved.reportSubmitTime).toBe('2026-05-15')
    expect(saved.archiveTime).toBe('2026-06-30')
  })

  test('Special characters in text fields should not cause corruption', async ({ page }) => {
    const projectData = {
      name: '特殊字符测试 ()[]{}<>""''::;;##@@$%%^^&&**',
      address: '地址 with spaces\tand\ttabs\nand\nnewlines',
      remark: '备注 with\nmultiple\nlines',
      entrustingUnit: '单位 with "quotes" and \'apostrophes\'',
      teamLeader: '领队 with special:colons;and/forward/slashes'
    }

    const createResponse = await page.request.post(`${BASE_URL}/api/projects`, { data: projectData })
    const createResult = await createResponse.json()
    const projectId = createResult.data.projectId

    // Fetch and verify
    const getResponse = await page.request.get(`${BASE_URL}/api/projects/${projectId}`)
    const getResult = await getResponse.json()
    const saved = getResult.data

    expect(saved.name).toBe(projectData.name)
    expect(saved.address).toBe(projectData.address)
    expect(saved.remark).toBe(projectData.remark)
    expect(saved.entrustingUnit).toBe(projectData.entrustingUnit)
    expect(saved.teamLeader).toBe(projectData.teamLeader)
  })
})

test.describe('JSON Field Parsing Tests', () => {
  test('business_progress JSON should be correctly stored and retrieved', async ({ page }) => {
    const businessProgress = {
      totalAmount: 100000,
      receivedAmount: 75000,
      paymentProgress: 75
    }

    const projectData = {
      name: '商务进度JSON测试_' + Date.now(),
      type: 'PROSPECTING',
      commissionTime: '2026-03-15',
      province: '浙江省',
      businessProgress
    }

    const createResponse = await page.request.post(`${BASE_URL}/api/projects`, { data: projectData })
    const createResult = await createResponse.json()
    const projectId = createResult.data.projectId

    const getResponse = await page.request.get(`${BASE_URL}/api/projects/${projectId}`)
    const getResult = await getResponse.json()
    const saved = getResult.data

    // Verify JSON is correctly stored as JSON object (not string)
    expect(typeof saved.businessProgress).toBe('object')
    expect(saved.businessProgress.totalAmount).toBe(100000)
    expect(saved.businessProgress.receivedAmount).toBe(75000)
    expect(saved.businessProgress.paymentProgress).toBe(75)
  })

  test('construction_progress JSON should be correctly stored and retrieved', async ({ page }) => {
    const constructionProgress = {
      surveyProgress: 100,
      exploredArea: 19297.5
    }

    const projectData = {
      name: '施工进度JSON测试_' + Date.now(),
      type: 'PROSPECTING',
      commissionTime: '2026-03-15',
      province: '浙江省',
      constructionProgress
    }

    const createResponse = await page.request.post(`${BASE_URL}/api/projects`, { data: projectData })
    const createResult = await createResponse.json()
    const projectId = createResult.data.projectId

    const getResponse = await page.request.get(`${BASE_URL}/api/projects/${projectId}`)
    const getResult = await getResponse.json()
    const saved = getResult.data

    expect(typeof saved.constructionProgress).toBe('object')
    expect(saved.constructionProgress.surveyProgress).toBe(100)
    expect(saved.constructionProgress.exploredArea).toBe(19297.5)
  })
})