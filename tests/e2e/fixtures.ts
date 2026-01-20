import { test as base, expect, Page } from '@playwright/test'

export interface SessionData {
  sessionId: string
  sessionName: string
  participantId: string
  participantName: string
}

/**
 * Create a new planning poker session via API
 */
export async function createSession(sessionName: string): Promise<SessionData> {
  const response = await fetch('http://localhost:3000/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: sessionName }),
  })

  if (!response.ok) {
    throw new Error(`Failed to create session: ${response.status}`)
  }

  const { session } = await response.json()
  
  return {
    sessionId: session.id,
    sessionName: session.name,
    participantId: `test-user-${Date.now()}`,
    participantName: `Tester ${Date.now()}`,
  }
}

/**
 * Join a session via UI
 */
export async function joinSessionViaUI(
  page: Page,
  sessionId: string,
  participantName: string,
  isObserver = false
) {
  await page.goto('/')
  
  // Click on Join tab
  await page.getByRole('tab', { name: /join/i }).click()
  
  // Fill in session ID
  await page.getByLabel(/session id/i).fill(sessionId)
  
  // Fill in participant name
  await page.getByLabel(/your name/i).fill(participantName)
  
  // Check observer checkbox if needed
  if (isObserver) {
    await page.getByLabel(/join as observer/i).check()
  }
  
  // Click join button
  await page.getByRole('button', { name: /join session/i }).click()
  
  // Wait for the session room to load
  await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
  
  // Wait for participant sync (SWR polling)
  await waitForSync(page)
}

/**
 * Create and enter a session via UI
 */
export async function createSessionViaUI(
  page: Page,
  sessionName: string,
  participantName: string,
  isObserver = false
) {
  await page.goto('/')
  
  // Should be on Create tab by default
  await page.getByLabel(/session name/i).fill(sessionName)
  await page.getByLabel(/your name/i).fill(participantName)
  
  if (isObserver) {
    await page.getByLabel(/join as observer/i).check()
  }
  
  await page.getByRole('button', { name: /create session/i }).click()
  
  // Wait for the session room to load
  await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
  
  // Wait for initial participant sync (SWR polling)
  await waitForSync(page)
}

/**
 * Wait for polling to sync (default 2 seconds + buffer)
 */
export async function waitForSync(page: Page, timeMs = 2500) {
  await page.waitForTimeout(timeMs)
}

export const test = base
export { expect }
