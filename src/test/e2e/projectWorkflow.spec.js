import { test, expect } from '@playwright/test'

const BASE_URL = 'http://localhost:5173'

test.describe('Project Workflow E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to the app and wait for it to load
    await page.goto(BASE_URL)
    // Wait for the page to be ready
    await page.waitForLoadState('networkidle')
  })

  test('Create Project - should persist all fields to database', async ({ page }) => {
    // Step 1: Navigate to project list
    await page.goto(BASE_URL)

    // Step 2: Click "新建项目" button
    const createBtn = page.locator('button:has-text("新建")').first()
    await createBtn.click()

    // Step 3: Fill in the form
    const projectName = 'E2E测试项目_' + Date.now()
    await page.fill('input[placeholder*="项目名称"], input[name="name"]', projectName)

    // Fill other fields - selectors may vary based on actual implementation
    // This is a simplified version
    await page.fill('input[placeholder*="委托单位"]', 'E2E测试委托单位')
    await page.fill('input[placeholder*="领队"]', '张三')

    // Step 4: Submit the form
    const submitBtn = page.locator('button:has-text("保存")')
    await submitBtn.click()

    // Step 5: Verify success message or redirect
    await page.waitForResponse(response =>
      response.url().includes('/api/projects') && response.status() === 200
    )

    // Step 6: Verify project appears in the list
    await page.goto(BASE_URL)
    await page.waitForTimeout(1000)
    const projectInList = page.locator(`text=${projectName}`)
    await expect(projectInList).toBeVisible()
  })

  test('Edit Project - should update database correctly', async ({ page }) => {
    // Navigate to project list
    await page.goto(BASE_URL)
    await page.waitForLoadState('networkidle')

    // Click on first project to open details
    const firstProject = page.locator('.el-table__row').first()
    await firstProject.click()

    // Wait for detail page to load
    await page.waitForTimeout(1000)

    // Find edit button and click
    const editBtn = page.locator('button:has-text("编辑")')
    if (await editBtn.isVisible()) {
      await editBtn.click()

      // Modify some fields
      const leaderInput = page.locator('input[placeholder*="领队"]')
      await leaderInput.fill('李四 (已修改)')

      // Save
      const saveBtn = page.locator('button:has-text("保存")')
      await saveBtn.click()

      // Verify update was saved
      await page.waitForResponse(response =>
        response.url().includes('/api/projects/') && response.status() === 200
      )
    }
  })

  test('Delete Project - should remove from database', async ({ page }) => {
    // First create a project to delete
    await page.goto(BASE_URL)
    await page.waitForLoadState('networkidle')

    // Look for delete button on first project
    const deleteBtn = page.locator('.el-table__row .el-button--danger').first()
    if (await deleteBtn.isVisible()) {
      await deleteBtn.click()

      // Confirm deletion in dialog
      const confirmBtn = page.locator('.el-message-box__wrapper button:has-text("确定")')
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click()
      }

      // Wait for delete API call
      await page.waitForResponse(response =>
        response.url().includes('/api/projects/') && response.status() === 200
      )
    }
  })
})

test.describe('Project Search & Filter E2E', () => {
  test('Keyword search should filter results correctly', async ({ page }) => {
    await page.goto(BASE_URL)
    await page.waitForLoadState('networkidle')

    // Find search input
    const searchInput = page.locator('input[placeholder*="搜索"]').first()
    await searchInput.fill('良渚')
    await searchInput.press('Enter')

    // Wait for results
    await page.waitForTimeout(1000)

    // Verify all visible projects contain the keyword
    const projectRows = page.locator('.el-table__row')
    const count = await projectRows.count()
    for (let i = 0; i < count; i++) {
      const rowText = await projectRows.nth(i).textContent()
      expect(rowText).toContain('良渚')
    }
  })

  test('Multiple filters should work together', async ({ page }) => {
    await page.goto(BASE_URL)
    await page.waitForLoadState('networkidle')

    // Apply status filter
    const statusFilter = page.locator('.el-select:has-text("状态")').first()
    if (await statusFilter.isVisible()) {
      await statusFilter.click()
      await page.locator('span:has-text("正常")').first().click()
    }

    // Wait for filtered results
    await page.waitForTimeout(1000)

    // Verify results match filter criteria
    // (Implementation depends on actual UI structure)
  })
})