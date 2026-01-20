import { test, expect } from './fixtures'
import { getSessionIdFromUrl } from './utils'

test.describe('Session Creation', () => {
  test('should create a new session with valid name', async ({ page }) => {
    await page.goto('/')
    
    // Should see the session setup page
    await expect(page.getByRole('heading', { name: /planning poker/i })).toBeVisible()
    
    // Create tab should be active by default
    await expect(page.getByRole('tab', { name: /create/i })).toHaveAttribute('data-state', 'active')
    
    // Fill in session details
    const sessionName = `E2E Test Session ${Date.now()}`
    const participantName = 'Test User'
    
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill(participantName)
    
    // Create session
    await page.getByRole('button', { name: /create session/i }).click()
    
    // Should navigate to the session room
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should see the session name in header
    await expect(page.getByText(sessionName)).toBeVisible()
    
    // Should see estimation cards
    await expect(page.getByRole('tab', { name: /fibonacci/i })).toBeVisible()
    
    // URL should contain session ID
    const url = page.url()
    expect(url).toContain('localhost:3000')
    
    const sessionId = getSessionIdFromUrl(url)
    expect(sessionId).not.toBeNull()
    expect(sessionId).toMatch(/^session:/)
  })

  test('should show participant in participants list', async ({ page }) => {
    await page.goto('/')
    
    const sessionName = `E2E Test ${Date.now()}`
    const participantName = 'Alice'
    
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill(participantName)
    await page.getByRole('button', { name: /create session/i }).click()
    
    // Wait for session room
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Wait for polling to sync participant
    await page.waitForTimeout(3000)
    
    // Should see participant name in the list
    await expect(page.locator('text=' + participantName)).toBeVisible()
  })

  test('should not create session without name', async ({ page }) => {
    await page.goto('/')
    
    // Fill only participant name, leave session name empty
    await page.getByLabel(/your name/i).fill('Test User')
    
    // Try to create - button might be disabled or show error
    const createButton = page.getByRole('button', { name: /create session/i })
    
    // If button is enabled, click and expect error
    if (await createButton.isEnabled()) {
      await createButton.click()
      
      // Should either stay on same page or show error
      await page.waitForTimeout(1000)
      const url = page.url()
      expect(url).not.toContain('session:')
    }
  })

  test('should not create session without participant name', async ({ page }) => {
    await page.goto('/')
    
    // Fill only session name, leave participant name empty
    await page.getByLabel(/session name/i).fill('Test Session')
    
    // Try to create
    const createButton = page.getByRole('button', { name: /create session/i })
    
    if (await createButton.isEnabled()) {
      await createButton.click()
      
      // Should stay on same page
      await page.waitForTimeout(1000)
      const url = page.url()
      expect(url).not.toContain('session:')
    }
  })

  test('should create session as observer', async ({ page }) => {
    await page.goto('/')
    
    const sessionName = `Observer Test ${Date.now()}`
    const participantName = 'Observer User'
    
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill(participantName)
    
    // Check observer checkbox
    await page.getByLabel(/join as observer/i).check()
    
    await page.getByRole('button', { name: /create session/i }).click()
    
    // Should enter session
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should see observer mode message
    await expect(page.getByText(/observer mode/i)).toBeVisible({ timeout: 5000 })
    
    // Should NOT see estimation cards (observers can't vote)
    await expect(page.getByRole('tab', { name: /fibonacci/i })).not.toBeVisible()
  })
})
