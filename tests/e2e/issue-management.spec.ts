import { test, expect, createSessionViaUI, waitForSync } from './fixtures'
import { revealVotes } from './utils'

test.describe('Issue Management', () => {
  test('should add issue manually with key and title', async ({ page }) => {
    await createSessionViaUI(page, `Issue Test ${Date.now()}`, 'Alice')
    
    // Should see issue input form
    await expect(page.getByText(/what are we estimating/i)).toBeVisible()
    
    // Fill in issue details
    await page.getByLabel(/issue key/i).fill('PROJ-123')
    await page.getByLabel(/issue title/i).fill('Implement user authentication')
    
    // Set issue
    await page.getByRole('button', { name: /set issue/i }).click()
    
    // Wait for issue to be saved
    await page.waitForTimeout(1000)
    
    // Should see the issue displayed
    await expect(page.getByText('PROJ-123')).toBeVisible()
    await expect(page.getByText('Implement user authentication')).toBeVisible()
  })

  test('should add issue with only title (no key)', async ({ page }) => {
    await createSessionViaUI(page, `No Key Issue ${Date.now()}`, 'Bob')
    
    // Only fill title, leave key empty
    await page.getByLabel(/issue title/i).fill('Fix bug in payment flow')
    
    // Set issue
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await page.waitForTimeout(1000)
    
    // Should see the issue with "MANUAL" as default key
    await expect(page.getByText(/MANUAL/i)).toBeVisible()
    await expect(page.getByText('Fix bug in payment flow')).toBeVisible()
  })

  test('should not allow setting issue without title', async ({ page }) => {
    await createSessionViaUI(page, `No Title ${Date.now()}`, 'Charlie')
    
    // Fill only key, leave title empty
    await page.getByLabel(/issue key/i).fill('PROJ-456')
    
    // Set issue button should be disabled
    const setButton = page.getByRole('button', { name: /set issue/i })
    await expect(setButton).toBeDisabled()
  })

  test('should edit existing issue', async ({ page }) => {
    await createSessionViaUI(page, `Edit Issue ${Date.now()}`, 'David')
    
    // Set initial issue
    await page.getByLabel(/issue title/i).fill('Initial issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await page.waitForTimeout(1000)
    
    await expect(page.getByText('Initial issue')).toBeVisible()
    
    // Click Edit button
    await page.getByRole('button', { name: /edit/i }).click()
    
    // Should see form again
    await expect(page.getByLabel(/issue title/i)).toBeVisible()
    
    // Update the issue
    await page.getByLabel(/issue key/i).fill('PROJ-789')
    await page.getByLabel(/issue title/i).clear()
    await page.getByLabel(/issue title/i).fill('Updated issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await page.waitForTimeout(1000)
    
    // Should see updated issue
    await expect(page.getByText('PROJ-789')).toBeVisible()
    await expect(page.getByText('Updated issue')).toBeVisible()
    await expect(page.getByText('Initial issue')).not.toBeVisible()
  })

  test('should clear current issue', async ({ page }) => {
    await createSessionViaUI(page, `Clear Issue ${Date.now()}`, 'Eve')
    
    // Set an issue
    await page.getByLabel(/issue title/i).fill('Issue to be cleared')
    await page.getByRole('button', { name: /set issue/i }).click()
    await page.waitForTimeout(1000)
    
    await expect(page.getByText('Issue to be cleared')).toBeVisible()
    
    // Click clear button (X icon)
    const clearButton = page.getByRole('button').filter({ has: page.locator('svg') }).last()
    await clearButton.click()
    
    // Should see form again
    await expect(page.getByText(/what are we estimating/i)).toBeVisible()
    await expect(page.getByText('Issue to be cleared')).not.toBeVisible()
  })

  test('should sync issue across participants', async ({ page, context }) => {
    const sessionName = `Sync Issue ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'User1')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Set an issue
    await page.getByLabel(/issue key/i).fill('SYNC-100')
    await page.getByLabel(/issue title/i).fill('Synced issue test')
    await page.getByRole('button', { name: /set issue/i }).click()
    await waitForSync(page)
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('User2')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Wait for sync
    await waitForSync(page2)
    
    // User 2 should see the issue
    await expect(page2.getByText('SYNC-100')).toBeVisible({ timeout: 5000 })
    await expect(page2.getByText('Synced issue test')).toBeVisible()
    
    await page2.close()
  })

  test('should maintain issue after voting and revealing', async ({ page }) => {
    await createSessionViaUI(page, `Issue Persist ${Date.now()}`, 'Frank')
    
    // Set issue
    await page.getByLabel(/issue key/i).fill('PERSIST-1')
    await page.getByLabel(/issue title/i).fill('Issue should persist')
    await page.getByRole('button', { name: /set issue/i }).click()
    await waitForSync(page)
    
    // Vote
    await page.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    
    // Reveal
    await revealVotes(page)
    await waitForSync(page)
    
    // Issue should still be visible
    await expect(page.getByText('PERSIST-1')).toBeVisible()
    await expect(page.getByText('Issue should persist')).toBeVisible()
  })

  test('should show placeholder when no issue is set for observer', async ({ page }) => {
    await page.goto('/')
    
    const sessionName = `No Issue Observer ${Date.now()}`
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill('Observer Grace')
    await page.getByLabel(/join as observer/i).check()
    await page.getByRole('button', { name: /create session/i }).click()
    
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Observer should see "no issue selected" message
    await expect(page.getByText(/no issue selected/i)).toBeVisible()
    await expect(page.getByText(/waiting for the host/i)).toBeVisible()
  })

  test('should update issue multiple times', async ({ page }) => {
    await createSessionViaUI(page, `Multiple Updates ${Date.now()}`, 'Helen')
    
    // First issue
    await page.getByLabel(/issue title/i).fill('First issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await page.waitForTimeout(1000)
    
    // Edit to second issue
    await page.getByRole('button', { name: /edit/i }).click()
    await page.getByLabel(/issue title/i).clear()
    await page.getByLabel(/issue title/i).fill('Second issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await page.waitForTimeout(1000)
    
    // Edit to third issue
    await page.getByRole('button', { name: /edit/i }).click()
    await page.getByLabel(/issue title/i).clear()
    await page.getByLabel(/issue title/i).fill('Third issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await page.waitForTimeout(1000)
    
    // Should see only the latest issue
    await expect(page.getByText('Third issue')).toBeVisible()
    await expect(page.getByText('First issue')).not.toBeVisible()
    await expect(page.getByText('Second issue')).not.toBeVisible()
  })

  test('should use Enter key to save issue', async ({ page }) => {
    await createSessionViaUI(page, `Enter Key ${Date.now()}`, 'Ian')
    
    // Fill title and press Enter
    const titleInput = page.getByLabel(/issue title/i)
    await titleInput.fill('Quick issue')
    await titleInput.press('Enter')
    
    await page.waitForTimeout(1000)
    
    // Issue should be saved
    await expect(page.getByText('Quick issue')).toBeVisible()
  })
})
