import { test, expect, createSession, joinSessionViaUI } from './fixtures'
import { waitForParticipant } from './utils'

test.describe('Session Join', () => {
  test('should join an existing session with valid ID', async ({ page }) => {
    // First create a session via API
    const session = await createSession(`Join Test ${Date.now()}`)
    
    // Now join via UI
    await page.goto('/')
    
    // Switch to Join tab
    await page.getByRole('tab', { name: /join/i }).click()
    await expect(page.getByRole('tab', { name: /join/i })).toHaveAttribute('data-state', 'active')
    
    // Fill in session ID and participant name
    const participantName = 'Bob'
    await page.getByLabel(/session id/i).fill(session.sessionId)
    await page.getByLabel(/your name/i).fill(participantName)
    
    // Join session
    await page.getByRole('button', { name: /join session/i }).click()
    
    // Should enter the session room
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should see the session name
    await expect(page.getByText(session.sessionName)).toBeVisible()
    
    // URL should contain the session ID
    expect(page.url()).toContain(session.sessionId)
  })

  test('should allow multiple participants to join same session', async ({ page, context }) => {
    // Create session via API
    const session = await createSession(`Multi Join ${Date.now()}`)
    
    // First participant joins
    await joinSessionViaUI(page, session.sessionId, 'Alice')
    
    // Wait for sync
    await page.waitForTimeout(3000)
    
    // Open a new page in the same context (simulate second user)
    const page2 = await context.newPage()
    
    // Second participant joins
    await joinSessionViaUI(page2, session.sessionId, 'Bob')
    
    // Wait for sync
    await page2.waitForTimeout(3000)
    
    // Both pages should see both participants
    await waitForParticipant(page, 'Alice')
    await waitForParticipant(page, 'Bob')
    
    await waitForParticipant(page2, 'Alice')
    await waitForParticipant(page2, 'Bob')
    
    await page2.close()
  })

  test('should show error when joining non-existent session', async ({ page }) => {
    await page.goto('/')
    
    // Switch to Join tab
    await page.getByRole('tab', { name: /join/i }).click()
    
    // Try to join with invalid session ID
    await page.getByLabel(/session id/i).fill('session:nonexistent123')
    await page.getByLabel(/your name/i).fill('Test User')
    
    await page.getByRole('button', { name: /join session/i }).click()
    
    // Wait a bit
    await page.waitForTimeout(2000)
    
    // Should either show error message or stay on same page
    const url = page.url()
    if (url.includes('session:nonexistent123')) {
      // If it navigated, should show error or no participants
      await expect(page.getByText(/not found|error/i)).toBeVisible({ timeout: 5000 })
    } else {
      // Should stay on setup page
      expect(url).not.toContain('session:')
    }
  })

  test('should join as observer', async ({ page }) => {
    // Create session
    const session = await createSession(`Observer Join ${Date.now()}`)
    
    await page.goto('/')
    
    // Switch to Join tab
    await page.getByRole('tab', { name: /join/i }).click()
    
    // Fill details and check observer
    await page.getByLabel(/session id/i).fill(session.sessionId)
    await page.getByLabel(/your name/i).fill('Observer Charlie')
    await page.getByLabel(/join as observer/i).check()
    
    await page.getByRole('button', { name: /join session/i }).click()
    
    // Should enter session
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should see observer mode
    await expect(page.getByText(/observer mode/i)).toBeVisible({ timeout: 5000 })
  })

  test('should not allow joining without participant name', async ({ page }) => {
    const session = await createSession(`No Name Join ${Date.now()}`)
    
    await page.goto('/')
    
    // Switch to Join tab
    await page.getByRole('tab', { name: /join/i }).click()
    
    // Only fill session ID, leave name empty
    await page.getByLabel(/session id/i).fill(session.sessionId)
    
    const joinButton = page.getByRole('button', { name: /join session/i })
    
    if (await joinButton.isEnabled()) {
      await joinButton.click()
      
      // Should stay on same page or show error
      await page.waitForTimeout(1000)
      const url = page.url()
      // Should not successfully navigate to session
      if (url.includes(session.sessionId)) {
        // If it did navigate, there should be an error
        await expect(page.getByText(/error|invalid/i)).toBeVisible({ timeout: 3000 })
      }
    }
  })

  test('should not allow joining without session ID', async ({ page }) => {
    await page.goto('/')
    
    // Switch to Join tab
    await page.getByRole('tab', { name: /join/i }).click()
    
    // Only fill name, leave session ID empty
    await page.getByLabel(/your name/i).fill('Test User')
    
    const joinButton = page.getByRole('button', { name: /join session/i })
    
    // Button should be disabled or clicking does nothing
    if (await joinButton.isEnabled()) {
      await joinButton.click()
      
      await page.waitForTimeout(1000)
      const url = page.url()
      expect(url).not.toContain('session:')
    }
  })
})
