import { test, expect, createSessionViaUI, waitForSync, joinSessionViaUI } from './fixtures'
import { getLocalStorageItem, clearLocalStorage, countParticipants, waitForParticipant } from './utils'

test.describe('Bugfixes Validation', () => {
  
  test.describe('Issue Sync', () => {
    test('should sync issues in real-time without manual refresh', async ({ page, context }) => {
      const sessionName = `Issue Sync Test ${Date.now()}`
      
      // User 1 creates session
      await createSessionViaUI(page, sessionName, 'User1')
      
      // User 1 sets initial issue
      await page.getByLabel(/issue key/i).fill('SYNC-1')
      await page.getByLabel(/issue title/i).fill('Initial Issue')
      await page.getByRole('button', { name: /set issue/i }).click()
      await waitForSync(page)
      
      // Verify issue is set
      await expect(page.getByText('SYNC-1')).toBeVisible()
      await expect(page.getByText('Initial Issue')).toBeVisible()
      
      // Get session ID for User 2
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      expect(sessionId).toBeTruthy()
      
      // User 2 joins session in new page (navigate first, then clear localStorage)
      const page2 = await context.newPage()
      await page2.goto('/')
      await clearLocalStorage(page2)
      await page2.reload() // Reload to apply cleared localStorage
      await joinSessionViaUI(page2, sessionId!, 'User2')
      await waitForSync(page2)
      
      // User 2 should see initial issue
      await expect(page2.getByText('SYNC-1')).toBeVisible({ timeout: 5000 })
      await expect(page2.getByText('Initial Issue')).toBeVisible()
      
      // User 1 changes issue to a new one
      await page.getByRole('button', { name: /edit/i }).click()
      await page.getByLabel(/issue key/i).clear()
      await page.getByLabel(/issue key/i).fill('SYNC-2')
      await page.getByLabel(/issue title/i).clear()
      await page.getByLabel(/issue title/i).fill('Updated Issue')
      await page.getByRole('button', { name: /set issue/i }).click()
      
      // Verify User 1 sees new issue
      await expect(page.getByText('SYNC-2')).toBeVisible()
      await expect(page.getByText('Updated Issue')).toBeVisible()
      
      // Wait for sync interval (2s polling + buffer)
      await waitForSync(page2)
      
      // User 2 should see updated issue automatically (NO page.reload())
      await expect(page2.getByText('SYNC-2')).toBeVisible({ timeout: 5000 })
      await expect(page2.getByText('Updated Issue')).toBeVisible()
      await expect(page2.getByText('Initial Issue')).not.toBeVisible()
      
      await page2.close()
    })
  })
  
  test.describe('localStorage Persistence', () => {
    test('should persist session after page refresh', async ({ page }) => {
      const sessionName = `Persist Test ${Date.now()}`
      const participantName = 'PersistUser'
      
      // Create session via UI
      await createSessionViaUI(page, sessionName, participantName)
      
      // Verify we're in the session room
      await expect(page.getByText(/participants/i)).toBeVisible()
      await expect(page.getByText(sessionName)).toBeVisible()
      
      // Get session data before reload
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      const participantId = await getLocalStorageItem(page, 'poker-participant-id')
      const storedName = await getLocalStorageItem(page, 'poker-participant-name')
      
      expect(sessionId).toBeTruthy()
      expect(participantId).toBeTruthy()
      expect(storedName).toBe(participantName)
      
      // Reload the page
      await page.reload()
      
      // Should still be in session room (NOT back to setup)
      await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      await expect(page.getByText(sessionName)).toBeVisible()
      
      // Should NOT see the setup form
      await expect(page.getByLabel(/session name/i)).not.toBeVisible()
      
      // Verify localStorage still contains values
      const sessionIdAfter = await getLocalStorageItem(page, 'poker-session-id')
      const participantIdAfter = await getLocalStorageItem(page, 'poker-participant-id')
      const storedNameAfter = await getLocalStorageItem(page, 'poker-participant-name')
      
      expect(sessionIdAfter).toBe(sessionId)
      expect(participantIdAfter).toBe(participantId)
      expect(storedNameAfter).toBe(participantName)
    })
    
    test('should clear localStorage on leave session', async ({ page }) => {
      const sessionName = `Leave Test ${Date.now()}`
      
      // Create session
      await createSessionViaUI(page, sessionName, 'LeaveUser')
      
      // Verify we're in session
      await expect(page.getByText(/participants/i)).toBeVisible()
      
      // Verify localStorage has values
      let sessionId = await getLocalStorageItem(page, 'poker-session-id')
      expect(sessionId).toBeTruthy()
      
      // Click Leave Session button
      await page.getByRole('button', { name: /leave session/i }).click()
      
      // Should be back at setup page
      await expect(page.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      await expect(page.getByText(/participants/i)).not.toBeVisible()
      
      // Verify localStorage is cleared
      sessionId = await getLocalStorageItem(page, 'poker-session-id')
      const participantId = await getLocalStorageItem(page, 'poker-participant-id')
      const participantName = await getLocalStorageItem(page, 'poker-participant-name')
      
      expect(sessionId).toBeNull()
      expect(participantId).toBeNull()
      expect(participantName).toBeNull()
    })
  })
  
  test.describe('Duplicate Participants', () => {
    test('should remove duplicate participants on rejoin', async ({ page }) => {
      const sessionName = `Duplicate Test ${Date.now()}`
      const participantName = 'Alice'
      
      // Create session as Alice
      await createSessionViaUI(page, sessionName, participantName)
      
      // Wait for participant to sync
      await waitForSync(page)
      
      // Verify Alice appears in participant list
      await waitForParticipant(page, participantName)
      
      // Count how many times "Alice" appears (should be 1)
      const countBefore = await countParticipants(page, participantName)
      expect(countBefore).toBe(1)
      
      // Simulate refresh by reloading
      await page.reload()
      
      // Wait for page to load (should still be in session due to localStorage)
      await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      
      // Wait for sync after reload
      await waitForSync(page)
      
      // Count again - should STILL be 1 (duplicate should be removed by backend)
      const countAfter = await countParticipants(page, participantName)
      expect(countAfter).toBe(1)
      
      // Verify only one Alice in the list
      const aliceElements = page.locator(`text=${participantName}`)
      const aliceCount = await aliceElements.count()
      expect(aliceCount).toBeLessThanOrEqual(2) // May appear once or twice in UI (name + maybe label)
    })
    
    test('should handle multiple users rejoining', async ({ page, context }) => {
      const sessionName = `Multi Rejoin ${Date.now()}`
      
      // User 1 creates session
      await createSessionViaUI(page, sessionName, 'Bob')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // User 2 joins (navigate and clear localStorage first)
      const page2 = await context.newPage()
      await page2.goto('/')
      await clearLocalStorage(page2)
      await page2.reload()
      
      // Fill in manually instead of using joinSessionViaUI to avoid issues
      await page2.getByRole('tab', { name: /join/i }).click()
      await page2.getByLabel(/session id/i).fill(sessionId!)
      await page2.getByLabel(/your name/i).fill('Charlie')
      await page2.getByRole('button', { name: /join session/i }).click()
      await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      
      // Wait for sync
      await waitForSync(page)
      await waitForSync(page2)
      
      // Both should see each other
      await waitForParticipant(page, 'Bob')
      await waitForParticipant(page, 'Charlie')
      await waitForParticipant(page2, 'Bob')
      await waitForParticipant(page2, 'Charlie')
      
      // User 1 reloads
      await page.reload()
      await expect(page.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      await waitForSync(page)
      
      // User 2 reloads
      await page2.reload()
      await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      await waitForSync(page2)
      
      // Both should still see each other without duplicates
      await waitForParticipant(page, 'Bob')
      await waitForParticipant(page, 'Charlie')
      await waitForParticipant(page2, 'Bob')
      await waitForParticipant(page2, 'Charlie')
      
      // Count Bob occurrences - should be 1 on each page
      const bobCountPage1 = await countParticipants(page, 'Bob')
      const bobCountPage2 = await countParticipants(page2, 'Bob')
      const charlieCountPage1 = await countParticipants(page, 'Charlie')
      const charlieCountPage2 = await countParticipants(page2, 'Charlie')
      
      expect(bobCountPage1).toBe(1)
      expect(bobCountPage2).toBe(1)
      expect(charlieCountPage1).toBe(1)
      expect(charlieCountPage2).toBe(1)
      
      await page2.close()
    })
    
    test('should prevent ghost participants after refresh', async ({ page, context }) => {
      const sessionName = `Ghost Prevention ${Date.now()}`
      
      // Create session with 3 participants
      await createSessionViaUI(page, sessionName, 'User1')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      const page2 = await context.newPage()
      await page2.goto('/')
      await clearLocalStorage(page2)
      await page2.reload()
      
      // Join manually
      await page2.getByRole('tab', { name: /join/i }).click()
      await page2.getByLabel(/session id/i).fill(sessionId!)
      await page2.getByLabel(/your name/i).fill('User2')
      await page2.getByRole('button', { name: /join session/i }).click()
      await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      
      const page3 = await context.newPage()
      await page3.goto('/')
      await clearLocalStorage(page3)
      await page3.reload()
      
      // Join manually
      await page3.getByRole('tab', { name: /join/i }).click()
      await page3.getByLabel(/session id/i).fill(sessionId!)
      await page3.getByLabel(/your name/i).fill('User3')
      await page3.getByRole('button', { name: /join session/i }).click()
      await expect(page3.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      
      // Wait for all to sync
      await waitForSync(page)
      await waitForSync(page2)
      await waitForSync(page3)
      
      // All should see 3 participants (with longer timeout)
      await expect(page.getByText('User1')).toBeVisible({ timeout: 8000 })
      await expect(page.getByText('User2')).toBeVisible({ timeout: 8000 })
      await expect(page.getByText('User3')).toBeVisible({ timeout: 8000 })
      
      // User2 refreshes
      await page2.reload()
      await expect(page2.getByText(/participants/i)).toBeVisible({ timeout: 10000 })
      await waitForSync(page2)
      
      // Wait for others to sync
      await waitForSync(page)
      await waitForSync(page3)
      
      // Should still see 3 participants (not 4!)
      await waitForParticipant(page, 'User1')
      await waitForParticipant(page, 'User2')
      await waitForParticipant(page, 'User3')
      
      // Verify counts
      const user2CountPage1 = await countParticipants(page, 'User2')
      const user2CountPage2 = await countParticipants(page2, 'User2')
      const user2CountPage3 = await countParticipants(page3, 'User2')
      
      expect(user2CountPage1).toBe(1)
      expect(user2CountPage2).toBe(1)
      expect(user2CountPage3).toBe(1)
      
      await page2.close()
      await page3.close()
    })
  })

  test.describe('Leave Session', () => {
    test('should remove participant from backend when leaving session', async ({ page }) => {
      const sessionName = `Leave Test ${Date.now()}`
      
      // Create session and add participant
      await createSessionViaUI(page, sessionName, 'Alice')
      
      // Verify participant is in the list
      await expect(page.getByText('Alice')).toBeVisible()
      
      // Get session ID
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // Leave session
      await page.getByRole('button', { name: /leave session/i }).click()
      
      // Verify returned to setup
      await expect(page.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      // Rejoin the same session to verify participant was removed
      await page.getByRole('tab', { name: /join/i }).click()
      await page.getByLabel(/session id/i).fill(sessionId!)
      await page.getByLabel(/your name/i).fill('Bob')
      await page.getByRole('button', { name: /join session/i }).click()
      
      await waitForSync(page)
      
      // Should only see Bob, not Alice
      await expect(page.getByText('Bob')).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('Alice')).not.toBeVisible()
    })

    test('should handle leave session with multiple participants', async ({ page, context }) => {
      const sessionName = `Multi Leave ${Date.now()}`
      
      // User1 creates session
      await createSessionViaUI(page, sessionName, 'User1')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // User2 joins
      const page2 = await context.newPage()
      await page2.goto('/')
      await clearLocalStorage(page2)
      await page2.reload()
      
      await page2.getByRole('tab', { name: /join/i }).click()
      await page2.getByLabel(/session id/i).fill(sessionId!)
      await page2.getByLabel(/your name/i).fill('User2')
      await page2.getByRole('button', { name: /join session/i }).click()
      
      await waitForSync(page2)
      
      // Both see each other
      await expect(page.getByText('User1')).toBeVisible()
      await expect(page.getByText('User2')).toBeVisible()
      await expect(page2.getByText('User1')).toBeVisible()
      await expect(page2.getByText('User2')).toBeVisible()
      
      // User2 leaves
      await page2.getByRole('button', { name: /leave session/i }).click()
      await waitForSync(page2)
      
      // Wait for sync on page1
      await waitForSync(page)
      
      // User1 should only see themselves
      await expect(page.getByText('User1')).toBeVisible()
      await expect(page.getByText('User2')).not.toBeVisible({ timeout: 5000 })
      
      await page2.close()
    })

    test('should remove observer from backend when leaving', async ({ page }) => {
      const sessionName = `Observer Leave ${Date.now()}`
      
      // Create session with observer
      await createSessionViaUI(page, sessionName, 'Observer1', true)
      
      // Verify observer is in the list
      await expect(page.getByText('Observer1')).toBeVisible()
      
      // Get session ID
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // Leave session
      await page.getByRole('button', { name: /leave session/i }).click()
      
      // Verify returned to setup
      await expect(page.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      // Rejoin as different user to verify observer was removed
      await page.getByRole('tab', { name: /join/i }).click()
      await page.getByLabel(/session id/i).fill(sessionId!)
      await page.getByLabel(/your name/i).fill('NewUser')
      await page.getByRole('button', { name: /join session/i }).click()
      
      await waitForSync(page)
      
      // Should only see NewUser, not Observer1
      await expect(page.getByText('NewUser')).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('Observer1')).not.toBeVisible()
    })
  })

  test.describe('Session Deletion by Creator', () => {
    test('should kick all participants when creator leaves session', async ({ page, context }) => {
      const sessionName = `Creator Leave Test ${Date.now()}`
      
      // Creator creates session
      await createSessionViaUI(page, sessionName, 'Creator')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // Participant joins
      const page2 = await context.newPage()
      await joinSessionViaUI(page2, sessionId!, 'Participant1')
      await waitForSync(page2)
      
      // Observer joins
      const page3 = await context.newPage()
      await joinSessionViaUI(page3, sessionId!, 'Observer1', true)
      await waitForSync(page3)
      
      // All see each other
      await expect(page.getByText('Creator')).toBeVisible()
      await expect(page.getByText('Participant1')).toBeVisible()
      await expect(page2.getByText('Creator')).toBeVisible()
      await expect(page3.getByText('Creator')).toBeVisible()
      
      // Creator leaves (deletes session)
      await page.getByRole('button', { name: /leave session/i }).click()
      
      // Creator should be back at setup
      await expect(page.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      // Wait for other users to detect session is gone (polling every 2s + margin)
      await page.waitForTimeout(4000)
      
      // Participant and Observer should be automatically kicked out
      await expect(page2.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      await expect(page3.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      await page2.close()
      await page3.close()
    })

    test('should NOT allow participant to delete session', async ({ page, context }) => {
      const sessionName = `Participant Delete Test ${Date.now()}`
      
      // Creator creates session
      await createSessionViaUI(page, sessionName, 'Creator')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // Participant joins
      const page2 = await context.newPage()
      await joinSessionViaUI(page2, sessionId!, 'Participant1')
      await waitForSync(page2)
      
      // Participant leaves (should NOT delete session)
      await page2.getByRole('button', { name: /leave session/i }).click()
      await expect(page2.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      // Wait a bit
      await page.waitForTimeout(3000)
      
      // Creator should still be in session (not kicked)
      await expect(page.getByText('Creator')).toBeVisible()
      await expect(page.getByText('Participant1')).not.toBeVisible() // Participant left
      
      await page2.close()
    })

    test('should handle observer not deleting session when leaving', async ({ page, context }) => {
      const sessionName = `Observer Leave Test ${Date.now()}`
      
      // Creator creates session
      await createSessionViaUI(page, sessionName, 'Creator')
      const sessionId = await getLocalStorageItem(page, 'poker-session-id')
      
      // Observer joins
      const page2 = await context.newPage()
      await joinSessionViaUI(page2, sessionId!, 'Observer1', true)
      await waitForSync(page2)
      
      // Both see each other
      await expect(page.getByText('Creator')).toBeVisible()
      await expect(page.getByText('Observer1')).toBeVisible()
      await expect(page2.getByText('Creator')).toBeVisible()
      
      // Observer leaves (should NOT delete session)
      await page2.getByRole('button', { name: /leave session/i }).click()
      await expect(page2.getByLabel(/session name/i)).toBeVisible({ timeout: 5000 })
      
      // Wait a bit
      await page.waitForTimeout(3000)
      
      // Creator should still be in session (not kicked)
      await expect(page.getByText('Creator')).toBeVisible()
      await expect(page.getByText('Observer1')).not.toBeVisible() // Observer left
      
      await page2.close()
    })
  })
})
