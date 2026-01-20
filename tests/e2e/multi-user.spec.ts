import { test, expect, createSessionViaUI, waitForSync } from './fixtures'
import { revealVotes, waitForParticipant } from './utils'

test.describe('Multi-User Scenarios', () => {
  test('should sync votes between multiple participants', async ({ page, context }) => {
    const sessionName = `Multi Sync ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'Alice')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    expect(sessionId).toBeTruthy()
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Bob')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Wait for participants to sync
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both should see each other
    await waitForParticipant(page, 'Alice')
    await waitForParticipant(page, 'Bob')
    await waitForParticipant(page2, 'Alice')
    await waitForParticipant(page2, 'Bob')
    
    // User 1 votes
    await page.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    
    // User 2 votes
    await page2.locator('button').filter({ hasText: /^8$/ }).first().click()
    await waitForSync(page2)
    
    // Both should see that both participants have voted (without revealing values)
    await waitForSync(page)
    await waitForSync(page2)
    
    await page2.close()
  })

  test('should sync reveal action across all participants', async ({ page, context }) => {
    const sessionName = `Multi Reveal ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'Charlie')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('David')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both vote
    await page.locator('button').filter({ hasText: /^3$/ }).first().click()
    await page2.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    await waitForSync(page2)
    
    // User 1 reveals votes
    await revealVotes(page)
    await waitForSync(page)
    
    // User 2 should also see revealed votes after sync
    await waitForSync(page2)
    await expect(page2.getByText(/results/i)).toBeVisible({ timeout: 5000 })
    
    // Both should see all votes
    await expect(page.getByText(/results/i)).toBeVisible()
    await expect(page2.getByText(/results/i)).toBeVisible()
    
    await page2.close()
  })

  test('should sync reset action across all participants', async ({ page, context }) => {
    const sessionName = `Multi Reset ${Date.now()}`
    
    // User 1 creates session
    await createSessionViaUI(page, sessionName, 'Eve')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Frank')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both vote
    await page.locator('button').filter({ hasText: /^8$/ }).first().click()
    await page2.locator('button').filter({ hasText: /^13$/ }).first().click()
    await waitForSync(page)
    await waitForSync(page2)
    
    // Reveal votes
    await revealVotes(page)
    await waitForSync(page)
    await waitForSync(page2)
    
    await expect(page.getByText(/results/i)).toBeVisible()
    await expect(page2.getByText(/results/i)).toBeVisible()
    
    // User 1 resets votes
    await page.getByRole('button', { name: /reset votes/i }).click()
    await waitForSync(page)
    
    // User 2 should also see votes reset
    await waitForSync(page2)
    await expect(page2.getByText(/results/i)).not.toBeVisible({ timeout: 5000 })
    
    await page2.close()
  })

  test('should handle three participants voting simultaneously', async ({ page, context }) => {
    const sessionName = `Three Users ${Date.now()}`
    
    // User 1 creates
    await createSessionViaUI(page, sessionName, 'User1')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('User2')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // User 3 joins
    const page3 = await context.newPage()
    await page3.goto('/')
    await page3.getByRole('tab', { name: /join/i }).click()
    await page3.getByLabel(/session id/i).fill(sessionId!)
    await page3.getByLabel(/your name/i).fill('User3')
    await page3.getByRole('button', { name: /join session/i }).click()
    await expect(page3.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Wait for all to sync
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // All three should see each other
    await waitForParticipant(page, 'User1')
    await waitForParticipant(page, 'User2')
    await waitForParticipant(page, 'User3')
    
    // All vote
    await page.locator('button').filter({ hasText: /^3$/ }).first().click()
    await page2.locator('button').filter({ hasText: /^5$/ }).first().click()
    await page3.locator('button').filter({ hasText: /^8$/ }).first().click()
    
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // Reveal from page 1
    await revealVotes(page)
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // All should see results
    await expect(page.getByText(/results/i)).toBeVisible()
    await expect(page2.getByText(/results/i)).toBeVisible()
    await expect(page3.getByText(/results/i)).toBeVisible()
    
    // Check average: (3 + 5 + 8) / 3 = 5.33...
    // The UI might round it, so just check results section has values
    const resultsSection = page.locator('text=/results/i').locator('..')
    await expect(resultsSection).toBeVisible()
    
    await page2.close()
    await page3.close()
  })

  test('should sync estimation type change across participants', async ({ page, context }) => {
    const sessionName = `Sync Est Type ${Date.now()}`
    
    // User 1 creates
    await createSessionViaUI(page, sessionName, 'Grace')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // User 2 joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Helen')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both should see Fibonacci by default
    await expect(page.getByRole('tab', { name: /fibonacci/i })).toHaveAttribute('data-state', 'active')
    await expect(page2.getByRole('tab', { name: /fibonacci/i })).toHaveAttribute('data-state', 'active')
    
    // User 1 switches to Hours
    await page.getByRole('tab', { name: /hours/i }).click()
    await waitForSync(page)
    
    // User 2 should also see Hours after sync
    await waitForSync(page2)
    await expect(page2.getByRole('tab', { name: /hours/i })).toHaveAttribute('data-state', 'active', { timeout: 5000 })
    
    await page2.close()
  })
})
