import { test, expect, createSessionViaUI, waitForSync } from './fixtures'
import { clearLocalStorage } from './utils'

test.describe('Issue Permissions', () => {
  test('creator can create and edit issues', async ({ page }) => {
    const sessionName = `Creator Test ${Date.now()}`
    
    // Create session as creator
    await createSessionViaUI(page, sessionName, 'Creator')
    
    // Verify CurrentIssueInput is visible (creator can edit)
    await expect(page.getByLabel(/issue title/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /set issue/i })).toBeVisible()
    
    // Create an issue
    await page.getByLabel(/issue key/i).fill('PERM-1')
    await page.getByLabel(/issue title/i).fill('First Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await waitForSync(page)
    
    // Verify issue is displayed
    await expect(page.getByText('PERM-1')).toBeVisible()
    await expect(page.getByText('First Issue')).toBeVisible()
    
    // Edit the issue
    await page.getByRole('button', { name: /edit/i }).click()
    await page.getByLabel(/issue title/i).clear()
    await page.getByLabel(/issue title/i).fill('Updated Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await waitForSync(page)
    
    // Verify update succeeded
    await expect(page.getByText('Updated Issue')).toBeVisible()
  })
  
  test('participant cannot create or edit issues', async ({ page, context }) => {
    const sessionName = `Participant Test ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'Creator')
    
    // Set an issue as creator
    await page.getByLabel(/issue key/i).fill('PERM-2')
    await page.getByLabel(/issue title/i).fill('Creator Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await waitForSync(page)
    
    // Get session ID from localStorage
    const sessionId = await page.evaluate(() => localStorage.getItem('poker-session-id'))
    expect(sessionId).toBeTruthy()
    
    // User 2 joins as regular participant (not observer)
    const page2 = await context.newPage()
    await page2.goto('/')
    await clearLocalStorage(page2)
    await page2.reload()
    
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Participant')
    // Explicitly NOT checking the observer checkbox
    await page2.getByRole('button', { name: /join session/i }).click()
    
    await waitForSync(page2)
    
    // Verify User2 sees the issue (read-only display)
    await expect(page2.getByText('PERM-2')).toBeVisible({ timeout: 10000 })
    await expect(page2.getByText('Creator Issue')).toBeVisible()
    
    // Verify User2 cannot edit (no input fields visible)
    await expect(page2.getByLabel(/issue title/i)).not.toBeVisible()
    await expect(page2.getByRole('button', { name: /set issue/i })).not.toBeVisible()
    await expect(page2.getByRole('button', { name: /edit/i })).not.toBeVisible()
    
    await page2.close()
  })
  
  test('observer cannot create or edit issues', async ({ page, context }) => {
    const sessionName = `Observer Test ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'Creator')
    
    // Set an issue as creator
    await page.getByLabel(/issue key/i).fill('PERM-3')
    await page.getByLabel(/issue title/i).fill('Observer Test Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    
    await waitForSync(page)
    
    // Get session ID
    const sessionId = await page.evaluate(() => localStorage.getItem('poker-session-id'))
    expect(sessionId).toBeTruthy()
    
    // User 2 joins as observer
    const page2 = await context.newPage()
    await page2.goto('/')
    await clearLocalStorage(page2)
    await page2.reload()
    
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Observer')
    await page2.getByLabel(/join as observer/i).check()
    await page2.getByRole('button', { name: /join session/i }).click()
    
    await waitForSync(page2)
    
    // Verify observer sees the issue (read-only)
    await expect(page2.getByText('PERM-3')).toBeVisible({ timeout: 10000 })
    await expect(page2.getByText('Observer Test Issue')).toBeVisible()
    
    // Verify observer cannot edit
    await expect(page2.getByLabel(/issue title/i)).not.toBeVisible()
    await expect(page2.getByRole('button', { name: /set issue/i })).not.toBeVisible()
    await expect(page2.getByRole('button', { name: /edit/i })).not.toBeVisible()
    
    // Verify observer also cannot vote (existing feature)
    await expect(page2.getByRole('button', { name: /^0$/i })).not.toBeVisible()
    await expect(page2.getByRole('button', { name: /^1$/i })).not.toBeVisible()
    
    await page2.close()
  })
  
  test('creator persists after page refresh', async ({ page }) => {
    const sessionName = `Persist Creator ${Date.now()}`
    
    // Create session
    await createSessionViaUI(page, sessionName, 'Creator')
    
    // Verify can edit
    await expect(page.getByLabel(/issue title/i)).toBeVisible()
    
    // Refresh the page
    await page.reload()
    
    await waitForSync(page)
    
    // Should still be able to edit after refresh
    await expect(page.getByLabel(/issue title/i)).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('button', { name: /set issue/i })).toBeVisible()
  })
  
  test('participant cannot edit after rejoining', async ({ page, context }) => {
    const sessionName = `Rejoin Test ${Date.now()}`
    
    // Creator creates session
    await createSessionViaUI(page, sessionName, 'Creator')
    
    const sessionId = await page.evaluate(() => localStorage.getItem('poker-session-id'))
    
    // Participant joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await clearLocalStorage(page2)
    await page2.reload()
    
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Participant')
    await page2.getByRole('button', { name: /join session/i }).click()
    
    await waitForSync(page2)
    
    // Verify cannot edit
    await expect(page2.getByLabel(/issue title/i)).not.toBeVisible()
    
    // Refresh page2
    await page2.reload()
    await waitForSync(page2)
    
    // Should still not be able to edit after refresh
    await expect(page2.getByLabel(/issue title/i)).not.toBeVisible()
    
    await page2.close()
  })
})
