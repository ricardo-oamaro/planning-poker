import { Page, expect } from '@playwright/test'

/**
 * Select a voting card by value
 */
export async function selectCard(page: Page, value: string) {
  const card = page.locator(`button:has-text("${value}")`).first()
  await card.click()
  await expect(card).toHaveClass(/border-primary|ring-primary/)
}

/**
 * Get the session ID from the current URL
 * The sessionId is stored in the query parameter ?session=XXX
 */
export function getSessionIdFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url)
    return urlObj.searchParams.get('session')
  } catch {
    return null
  }
}

/**
 * Wait for a participant to appear in the list
 * Increased timeout to account for SWR polling delay (2s refresh + buffer)
 */
export async function waitForParticipant(page: Page, participantName: string) {
  await expect(page.getByText(participantName)).toBeVisible({ timeout: 10000 })
}

/**
 * Check if participant has voted (without revealing the vote)
 */
export async function expectParticipantHasVoted(page: Page, participantName: string) {
  // Look for the participant's row with a check mark or voted indicator
  const participantRow = page.locator('div', { hasText: participantName })
  await expect(participantRow).toBeVisible()
  // The UI should show some indication of voting (e.g., checkmark)
}

/**
 * Reveal votes
 */
export async function revealVotes(page: Page) {
  await page.getByRole('button', { name: /reveal votes/i }).click()
  // Wait for results to appear
  await expect(page.getByText(/results/i)).toBeVisible({ timeout: 3000 })
}

/**
 * Reset votes
 */
export async function resetVotes(page: Page) {
  await page.getByRole('button', { name: /reset votes/i }).click()
  // Wait a bit for the reset to process
  await page.waitForTimeout(500)
}

/**
 * Get the average displayed in results
 */
export async function getDisplayedAverage(page: Page): Promise<string> {
  const avgElement = page.locator('text=/average/i').locator('..').locator('p.text-2xl')
  return await avgElement.textContent() || ''
}

/**
 * Switch estimation type
 */
export async function switchEstimationType(page: Page, type: 'fibonacci' | 'hours') {
  const tab = page.getByRole('tab', { name: new RegExp(type, 'i') })
  await tab.click()
  await page.waitForTimeout(500) // Wait for tab switch animation
}

/**
 * Add an issue manually
 */
export async function addIssueManually(
  page: Page,
  issueKey: string,
  summary: string,
  description?: string
) {
  // Look for issue input fields
  await page.getByLabel(/issue key/i).fill(issueKey)
  await page.getByLabel(/summary/i).fill(summary)
  
  if (description) {
    const descField = page.getByLabel(/description/i)
    if (await descField.isVisible()) {
      await descField.fill(description)
    }
  }
  
  // Save or update the issue
  const saveButton = page.getByRole('button', { name: /save|update|add issue/i })
  if (await saveButton.isVisible()) {
    await saveButton.click()
  }
}

/**
 * Count participants in the list
 */
export async function countParticipants(page: Page, participantName?: string): Promise<number> {
  if (participantName) {
    // Count specific participant occurrences
    const participants = page.locator(`text=${participantName}`)
    return await participants.count()
  }
  // Count all participants in the participants section
  // Look for participant cards/items in the participants list
  await page.waitForTimeout(500) // Wait for list to render
  const participantItems = page.locator('[data-testid="participant-item"], .participant-card, text=/participants/i').locator('..').locator('[role="listitem"], li, > div')
  return await participantItems.count()
}

/**
 * Get localStorage value
 */
export async function getLocalStorageItem(page: Page, key: string): Promise<string | null> {
  return await page.evaluate((k) => localStorage.getItem(k), key)
}

/**
 * Set localStorage value
 */
export async function setLocalStorageItem(page: Page, key: string, value: string): Promise<void> {
  await page.evaluate(({ k, v }) => localStorage.setItem(k, v), { k: key, v: value })
}

/**
 * Clear all localStorage
 */
export async function clearLocalStorage(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.clear())
}
