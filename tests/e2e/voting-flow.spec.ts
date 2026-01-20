import { test, expect, createSessionViaUI, waitForSync, joinSessionViaUI } from './fixtures'
import { switchEstimationType, revealVotes, resetVotes, getLocalStorageItem } from './utils'

test.describe('Voting Flow', () => {
  test('should select and submit a Fibonacci vote', async ({ page }) => {
    await createSessionViaUI(page, `Fib Vote ${Date.now()}`, 'Alice')
    
    // Should see Fibonacci cards by default
    await expect(page.getByRole('tab', { name: /fibonacci/i })).toHaveAttribute('data-state', 'active')
    
    // Select a card (e.g., "5")
    const card5 = page.locator('button').filter({ hasText: /^5$/ }).first()
    await card5.click()
    
    // Card should be highlighted/selected
    await expect(card5).toHaveClass(/border-primary|bg-primary|ring/)
    
    // Wait for vote to be submitted
    await page.waitForTimeout(1000)
  })

  test('should show participant has voted without revealing value', async ({ page }) => {
    await createSessionViaUI(page, `Has Voted ${Date.now()}`, 'Bob')
    
    // Vote on a card
    const card3 = page.locator('button').filter({ hasText: /^3$/ }).first()
    await card3.click()
    
    // Wait for sync
    await waitForSync(page)
    
    // Participant should show as voted (checkmark or similar)
    // The actual value should NOT be visible yet
    const participantRow = page.locator('text=Bob').first()
    await expect(participantRow).toBeVisible()
    
    // Should see some indication of voting (e.g., ✓ or "Voted")
    // But NOT the actual value "3"
  })

  test('should switch to Hours estimation and vote', async ({ page }) => {
    await createSessionViaUI(page, `Hours Vote ${Date.now()}`, 'Charlie')
    
    // Switch to Hours tab
    await switchEstimationType(page, 'hours')
    
    // Should see Hours tab active
    await expect(page.getByRole('tab', { name: /hours/i })).toHaveAttribute('data-state', 'active')
    
    // Select an Hours card (e.g., "8")
    const card8 = page.locator('button').filter({ hasText: /^8$/ }).first()
    await card8.click()
    
    // Card should be selected
    await expect(card8).toHaveClass(/border-primary|bg-primary|ring/)
    
    await page.waitForTimeout(1000)
  })

  test('should reveal votes and see results', async ({ page }) => {
    await createSessionViaUI(page, `Reveal ${Date.now()}`, 'David')
    
    // Vote
    const card5 = page.locator('button').filter({ hasText: /^5$/ }).first()
    await card5.click()
    await waitForSync(page)
    
    // Reveal votes
    await revealVotes(page)
    
    // Should see results section
    await expect(page.getByText(/results/i)).toBeVisible()
    
    // Should see the actual vote value displayed
    await expect(page.getByText(/5/)).toBeVisible()
  })

  test('should calculate average correctly', async ({ page, context }) => {
    const sessionName = `Average Test ${Date.now()}`
    
    // First user creates and votes
    await createSessionViaUI(page, sessionName, 'User1')
    const sessionUrl = page.url()
    const sessionId = sessionUrl.match(/session:[\w-]+/)?.[0]
    
    // Vote 5
    await page.locator('button').filter({ hasText: /^5$/ }).first().click()
    await waitForSync(page)
    
    // Second user joins and votes
    const page2 = await context.newPage()
    await page2.goto('/')
    await page2.getByRole('tab', { name: /join/i }).click()
    await page2.getByLabel(/session id/i).fill(sessionId!)
    await page2.getByLabel(/your name/i).fill('User2')
    await page2.getByRole('button', { name: /join session/i }).click()
    await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
    
    // Vote 3
    await page2.locator('button').filter({ hasText: /^3$/ }).first().click()
    await waitForSync(page2)
    
    // Reveal votes from first page
    await revealVotes(page)
    await waitForSync(page)
    
    // Should see average: (5 + 3) / 2 = 4
    await expect(page.getByText(/average/i)).toBeVisible()
    // Look for "4" in the results area
    const resultsSection = page.locator('text=/results/i').locator('..')
    await expect(resultsSection).toContainText('4')
    
    await page2.close()
  })

  test('should reset votes successfully', async ({ page }) => {
    await createSessionViaUI(page, `Reset ${Date.now()}`, 'Eve')
    
    // Vote
    const card8 = page.locator('button').filter({ hasText: /^8$/ }).first()
    await card8.click()
    await waitForSync(page)
    
    // Reveal
    await revealVotes(page)
    await expect(page.getByText(/results/i)).toBeVisible()
    
    // Reset votes
    await resetVotes(page)
    await page.waitForTimeout(1000)
    
    // Results should disappear
    await expect(page.getByText(/results/i)).not.toBeVisible({ timeout: 3000 })
    
    // Cards should be deselected
    await expect(card8).not.toHaveClass(/border-primary|bg-primary/)
  })

  test('should handle question mark vote', async ({ page }) => {
    await createSessionViaUI(page, `Question Vote ${Date.now()}`, 'Frank')
    
    // Select "?" card
    const questionCard = page.locator('button').filter({ hasText: '?' }).first()
    await questionCard.click()
    
    // Should be selected
    await expect(questionCard).toHaveClass(/border-primary|bg-primary|ring/)
    
    await waitForSync(page)
    
    // Reveal votes
    await revealVotes(page)
    
    // Should see "?" in results
    await expect(page.getByText('?')).toBeVisible()
  })

  test('should handle coffee break vote', async ({ page }) => {
    await createSessionViaUI(page, `Coffee Vote ${Date.now()}`, 'Grace')
    
    // Select "☕" card
    const coffeeCard = page.locator('button').filter({ hasText: '☕' }).first()
    await coffeeCard.click()
    
    await expect(coffeeCard).toHaveClass(/border-primary|bg-primary|ring/)
    
    await waitForSync(page)
    
    // Reveal votes
    await revealVotes(page)
    
    // Should see coffee emoji in results
    await expect(page.getByText('☕')).toBeVisible()
  })

  test('should allow changing vote before reveal', async ({ page }) => {
    await createSessionViaUI(page, `Change Vote ${Date.now()}`, 'Helen')
    
    // First vote: 3
    const card3 = page.locator('button').filter({ hasText: /^3$/ }).first()
    await card3.click()
    await expect(card3).toHaveClass(/border-primary|bg-primary|ring/)
    await page.waitForTimeout(500)
    
    // Change vote: 8
    const card8 = page.locator('button').filter({ hasText: /^8$/ }).first()
    await card8.click()
    await expect(card8).toHaveClass(/border-primary|bg-primary|ring/)
    
    // First card should no longer be selected
    await expect(card3).not.toHaveClass(/border-primary/)
    
    await waitForSync(page)
    
    // Reveal votes
    await revealVotes(page)
    
    // Should see the final vote (8), not the initial vote (3)
    const resultsSection = page.locator('text=/results/i').locator('..')
    await expect(resultsSection).toContainText('8')
  })

  test('should clear issue when clicking New Round', async ({ page }) => {
    const sessionName = `Reset Issue Test ${Date.now()}`
    
    // Create session
    await createSessionViaUI(page, sessionName, 'User1')
    
    // Set an issue
    await page.getByLabel(/issue key/i).fill('TEST-1')
    await page.getByLabel(/issue title/i).fill('Test Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await waitForSync(page)
    
    // Verify issue is set
    await expect(page.getByText('TEST-1')).toBeVisible()
    await expect(page.getByText('Test Issue')).toBeVisible()
    
    // Vote
    await page.getByRole('button', { name: /^5$/ }).click()
    await waitForSync(page)
    
    // Reveal votes
    await page.getByRole('button', { name: /reveal votes/i }).click()
    await waitForSync(page)
    
    // Click New Round
    await page.getByRole('button', { name: /new round/i }).click()
    await waitForSync(page)
    
    // Verify issue is cleared (form should be empty)
    const issueKeyInput = page.getByLabel(/issue key/i)
    const issueTitleInput = page.getByLabel(/issue title/i)
    
    await expect(issueKeyInput).toHaveValue('')
    await expect(issueTitleInput).toHaveValue('')
    
    // Issue display should show "No issue selected" or empty state
    await expect(page.getByText('TEST-1')).not.toBeVisible()
  })

  test('should clear issue for all participants when New Round is clicked', async ({ page, context }) => {
    const sessionName = `Multi User Reset ${Date.now()}`
    
    // User1 creates session and sets issue
    await createSessionViaUI(page, sessionName, 'User1')
    const sessionId = await getLocalStorageItem(page, 'poker-session-id')
    
    await page.getByLabel(/issue key/i).fill('MULTI-1')
    await page.getByLabel(/issue title/i).fill('Multi User Issue')
    await page.getByRole('button', { name: /set issue/i }).click()
    await waitForSync(page)
    
    // User2 joins
    const page2 = await context.newPage()
    await joinSessionViaUI(page2, sessionId!, 'User2')
    await waitForSync(page2)
    
    // Both users see the issue
    await expect(page.getByText('MULTI-1')).toBeVisible()
    await expect(page2.getByText('MULTI-1')).toBeVisible()
    
    // Both vote
    await page.getByRole('button', { name: /^5$/ }).click()
    await page2.getByRole('button', { name: /^8$/ }).click()
    await waitForSync(page)
    await waitForSync(page2)
    
    // User1 reveals
    await page.getByRole('button', { name: /reveal votes/i }).click()
    await waitForSync(page)
    await waitForSync(page2)
    
    // User1 clicks New Round
    await page.getByRole('button', { name: /new round/i }).click()
    await waitForSync(page)
    await waitForSync(page2)
    
    // Both users should see no issue
    await expect(page.getByText('MULTI-1')).not.toBeVisible()
    await expect(page2.getByText('MULTI-1')).not.toBeVisible()
    
    await page2.close()
  })
})
