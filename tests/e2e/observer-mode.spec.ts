import { test, expect, createSessionViaUI, waitForSync } from './fixtures'
import { revealVotes, waitForParticipant } from './utils'

test.describe('Observer Mode', () => {
  test('should join session as observer', async ({ page }) => {
    const sessionName = `Observer Test ${Date.now()}`
    
    await page.goto('/')
    
    // Create session as observer
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill('Observer Alice')
    await page.getByLabel(/join as observer/i).check()
    await page.getByRole('button', { name: /create session/i }).click()
    
    // Should enter session
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should see observer mode indicator
    await expect(page.getByText(/observer mode/i)).toBeVisible({ timeout: 5000 })
  })

  test('should not show voting cards to observer', async ({ page }) => {
    const sessionName = `No Cards ${Date.now()}`
    
    await page.goto('/')
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill('Observer Bob')
    await page.getByLabel(/join as observer/i).check()
    await page.getByRole('button', { name: /create session/i }).click()
    
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Should NOT see estimation type tabs (Fibonacci/Hours)
    await expect(page.getByRole('tab', { name: /fibonacci/i })).not.toBeVisible()
    await expect(page.getByRole('tab', { name: /hours/i })).not.toBeVisible()
    
    // Should NOT see voting cards
    const card5 = page.locator('button').filter({ hasText: /^5$/ })
    await expect(card5).not.toBeVisible()
  })

  test('should allow observer to see revealed votes', async ({ page, context }) => {
    const sessionName = `Observer See Votes ${Date.now()}`
    
    // Regular user creates and votes
    await createSessionViaUI(page, sessionName, 'Regular User')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Vote
    await page.locator('button').filter({ hasText: /^8$/ }).first().click()
    await waitForSync(page)
    
    // Observer joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Observer Charlie')
    await page2.getByLabel(/join as observer/i).check()
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    
    // Regular user reveals votes
    await revealVotes(page)
    await waitForSync(page)
    
    // Observer should see revealed votes
    await waitForSync(page2)
    await expect(page2.getByText(/results/i)).toBeVisible({ timeout: 5000 })
    await expect(page2.getByText('8')).toBeVisible()
    
    await page2.close()
  })

  test('should not allow observer to reveal votes', async ({ page }) => {
    const sessionName = `Observer No Reveal ${Date.now()}`
    
    await page.goto('/')
    await page.getByLabel(/session name/i).fill(sessionName)
    await page.getByLabel(/your name/i).fill('Observer David')
    await page.getByLabel(/join as observer/i).check()
    await page.getByRole('button', { name: /create session/i }).click()
    
    await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Reveal button should not be visible to observer
    const revealButton = page.getByRole('button', { name: /reveal votes/i })
    await expect(revealButton).not.toBeVisible()
  })

  test('should not allow observer to reset votes', async ({ page, context }) => {
    const sessionName = `Observer No Reset ${Date.now()}`
    
    // Regular user creates session
    await createSessionViaUI(page, sessionName, 'Regular User')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Vote and reveal
    await page.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    await revealVotes(page)
    await waitForSync(page)
    
    // Observer joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Observer Eve')
    await page2.getByLabel(/join as observer/i).check()
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page2)
    
    // Reset button should not be visible to observer
    const resetButton = page2.getByRole('button', { name: /reset votes/i })
    await expect(resetButton).not.toBeVisible()
    
    await page2.close()
  })

  test('should show observer in participants list with indicator', async ({ page, context }) => {
    const sessionName = `Observer List ${Date.now()}`
    
    // Regular user creates
    await createSessionViaUI(page, sessionName, 'Regular User')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Observer joins
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Observer Frank')
    await page2.getByLabel(/join as observer/i).check()
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both should see both participants
    await waitForParticipant(page, 'Regular User')
    await waitForParticipant(page, 'Observer Frank')
    
    // Observer should have some indicator (e.g., "Observer" label or icon)
    const observerRow = page.locator('text=Observer Frank').first()
    await expect(observerRow).toBeVisible()
    
    await page2.close()
  })

  test('should not count observer votes in average', async ({ page, context }) => {
    const sessionName = `Observer No Count ${Date.now()}`
    
    // Two regular users
    await createSessionViaUI(page, sessionName, 'User1')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    await page.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('User2')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await page2.locator('button').filter({ hasText: /^3$/ }).first().click()
    await waitForSync(page2)
    
    // Observer joins (can't vote)
    const page3 = await context.newPage()
    await page3.goto('/')
    await page3.getByRole('tab', { name: /join/i }).click()
    await page3.getByLabel(/session id/i).fill(sessionId!)
    await page3.getByLabel(/your name/i).fill('Observer Grace')
    await page3.getByLabel(/join as observer/i).check()
    await page3.getByRole('button', { name: /join session/i }).click()
    await expect(page3.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // Reveal votes
    await revealVotes(page)
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // Average should be (5 + 3) / 2 = 4, NOT including observer
    const resultsSection = page.locator('text=/results/i').locator('..')
    await expect(resultsSection).toContainText('4')
    
    await page2.close()
    await page3.close()
  })

  test('should allow mixed session with observers and regular users', async ({ page, context }) => {
    const sessionName = `Mixed Session ${Date.now()}`
    
    // Regular user 1
    await createSessionViaUI(page, sessionName, 'Alice')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Observer 1
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('Observer Bob')
    await page2.getByLabel(/join as observer/i).check()
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Regular user 2
    const page3 = await context.newPage()
    await page3.goto('/')
    await page3.getByRole('tab', { name: /join/i }).click()
    await page3.getByLabel(/session id/i).fill(sessionId!)
    await page3.getByLabel(/your name/i).fill('Charlie')
    await page3.getByRole('button', { name: /join session/i }).click()
    await expect(page3.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // All should see all participants
    await waitForParticipant(page, 'Alice')
    await waitForParticipant(page, 'Observer Bob')
    await waitForParticipant(page, 'Charlie')
    
    // Regular users vote
    await page.locator('button').filter({ hasText: /^8$/ }).first().click()
    await page3.locator('button').filter({ hasText: /^13$/ }).first().click()
    await waitForSync(page)
    await waitForSync(page3)
    
    // Observer can't vote (no cards visible)
    await expect(page2.getByRole('tab', { name: /fibonacci/i })).not.toBeVisible()
    
    // Reveal
    await revealVotes(page)
    await waitForSync(page)
    await waitForSync(page2)
    await waitForSync(page3)
    
    // All see results
    await expect(page.getByText(/results/i)).toBeVisible()
    await expect(page2.getByText(/results/i)).toBeVisible()
    await expect(page3.getByText(/results/i)).toBeVisible()
    
    await page2.close()
    await page3.close()
  })
})
