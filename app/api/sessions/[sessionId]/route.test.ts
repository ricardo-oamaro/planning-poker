import { NextRequest } from 'next/server'
import { GET, PATCH, DELETE } from './route'

// Mock dependencies
jest.mock('@/lib/redis', () => ({
  getSession: jest.fn(),
  updateSession: jest.fn(),
  getVotes: jest.fn(),
  getParticipants: jest.fn(),
  redisCommand: jest.fn(),
}))

jest.mock('@/lib/security', () => ({
  isValidSessionId: jest.fn(),
  sanitizeInput: jest.fn((input: string) => input),
  sanitizeErrorForClient: jest.fn((error) => String(error)),
}))

jest.mock('@/lib/rate-limit-redis', () => ({
  checkRateLimitRedis: jest.fn(),
}))

jest.mock('@/lib/get-client-ip', () => ({
  getRateLimitIdentifier: jest.fn(() => 'test-identifier'),
}))

import { getSession, updateSession, getVotes, getParticipants, redisCommand } from '@/lib/redis'
import { isValidSessionId, sanitizeInput } from '@/lib/security'
import { checkRateLimitRedis } from '@/lib/rate-limit-redis'

describe('API /api/sessions/[sessionId]', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(isValidSessionId as jest.Mock).mockReturnValue(true)
    ;(checkRateLimitRedis as jest.Mock).mockResolvedValue({ allowed: true })
  })

  describe('PATCH - Update Session', () => {
    it('should allow creator to update currentIssue', async () => {
      const mockSession = {
        id: 'session:123',
        name: 'Test Session',
        createdAt: Date.now(),
        creatorId: 'participant:creator',
        currentIssue: null,
        estimationType: 'fibonacci' as const,
        votesRevealed: false,
      }

      ;(getSession as jest.Mock).mockResolvedValue(mockSession)
      ;(updateSession as jest.Mock).mockResolvedValue(undefined)

      const request = new NextRequest('http://localhost:3000/api/sessions/session:123', {
        method: 'PATCH',
        body: JSON.stringify({
          currentIssue: { key: 'TEST-1', summary: 'Test Issue' },
          participantId: 'participant:creator',
        }),
      })

      const params = Promise.resolve({ sessionId: 'session:123' })
      const response = await PATCH(request, { params })

      expect(response.status).toBe(200)
      expect(updateSession).toHaveBeenCalledWith('session:123', expect.objectContaining({
        currentIssue: expect.objectContaining({
          key: 'TEST-1',
          summary: 'Test Issue',
        }),
      }))
    })

    it('should reject non-creator from updating currentIssue', async () => {
      const mockSession = {
        id: 'session:123',
        name: 'Test Session',
        createdAt: Date.now(),
        creatorId: 'participant:creator',
        currentIssue: null,
        estimationType: 'fibonacci' as const,
        votesRevealed: false,
      }

      ;(getSession as jest.Mock).mockResolvedValue(mockSession)

      const request = new NextRequest('http://localhost:3000/api/sessions/session:123', {
        method: 'PATCH',
        body: JSON.stringify({
          currentIssue: { key: 'TEST-1', summary: 'Test Issue' },
          participantId: 'participant:other-user',
        }),
      })

      const params = Promise.resolve({ sessionId: 'session:123' })
      const response = await PATCH(request, { params })

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toBe('Only the session creator can update issues')
      expect(updateSession).not.toHaveBeenCalled()
    })

    it('should allow updates to other fields without checking creator', async () => {
      const mockSession = {
        id: 'session:123',
        name: 'Test Session',
        createdAt: Date.now(),
        creatorId: 'participant:creator',
        currentIssue: null,
        estimationType: 'fibonacci' as const,
        votesRevealed: false,
      }

      ;(getSession as jest.Mock).mockResolvedValue(mockSession)
      ;(updateSession as jest.Mock).mockResolvedValue(undefined)

      const request = new NextRequest('http://localhost:3000/api/sessions/session:123', {
        method: 'PATCH',
        body: JSON.stringify({
          votesRevealed: true,
          participantId: 'participant:other-user',
        }),
      })

      const params = Promise.resolve({ sessionId: 'session:123' })
      const response = await PATCH(request, { params })

      expect(response.status).toBe(200)
      expect(updateSession).toHaveBeenCalled()
    })

    it('should allow update when session has no creatorId (backward compatibility)', async () => {
      const mockSession = {
        id: 'session:123',
        name: 'Test Session',
        createdAt: Date.now(),
        creatorId: undefined,
        currentIssue: null,
        estimationType: 'fibonacci' as const,
        votesRevealed: false,
      }

      ;(getSession as jest.Mock).mockResolvedValue(mockSession)
      ;(updateSession as jest.Mock).mockResolvedValue(undefined)

      const request = new NextRequest('http://localhost:3000/api/sessions/session:123', {
        method: 'PATCH',
        body: JSON.stringify({
          currentIssue: { key: 'TEST-1', summary: 'Test Issue' },
          participantId: 'participant:any-user',
        }),
      })

      const params = Promise.resolve({ sessionId: 'session:123' })
      const response = await PATCH(request, { params })

      expect(response.status).toBe(200)
      expect(updateSession).toHaveBeenCalled()
    })
  })

  describe('DELETE /api/sessions/[sessionId]', () => {
    const mockGetSession = getSession as jest.Mock
    const mockRedisCommand = redisCommand as jest.Mock
    const mockSanitizeInput = sanitizeInput as jest.Mock
    const mockCheckRateLimitRedis = checkRateLimitRedis as jest.Mock
    
    beforeEach(() => {
      jest.clearAllMocks()
      mockSanitizeInput.mockImplementation((input: string) => input)
      mockCheckRateLimitRedis.mockResolvedValue({ allowed: true })
      ;(isValidSessionId as jest.Mock).mockReturnValue(true)
    })

    it('should allow creator to delete session', async () => {
      const sessionId = 'session:test123'
      const creatorId = 'participant:creator123'
      
      mockGetSession.mockResolvedValue({
        id: sessionId,
        name: 'Test Session',
        creatorId: creatorId,
      })
      mockRedisCommand.mockResolvedValue(undefined)

      const request = new NextRequest(`http://localhost/api/sessions/${sessionId}`, {
        method: 'DELETE',
        body: JSON.stringify({ participantId: creatorId }),
        headers: { 'Content-Type': 'application/json' },
      })
      const params = Promise.resolve({ sessionId })

      const response = await DELETE(request, { params })
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.success).toBe(true)
      
      // Verify all data was deleted
      expect(mockRedisCommand).toHaveBeenCalledWith(['DEL', sessionId])
      expect(mockRedisCommand).toHaveBeenCalledWith(['DEL', `${sessionId}:participants`])
      expect(mockRedisCommand).toHaveBeenCalledWith(['DEL', `${sessionId}:votes`])
    })

    it('should return 403 if non-creator tries to delete session', async () => {
      const sessionId = 'session:test123'
      const creatorId = 'participant:creator123'
      const participantId = 'participant:other456'
      
      mockGetSession.mockResolvedValue({
        id: sessionId,
        name: 'Test Session',
        creatorId: creatorId,
      })

      const request = new NextRequest(`http://localhost/api/sessions/${sessionId}`, {
        method: 'DELETE',
        body: JSON.stringify({ participantId: participantId }),
        headers: { 'Content-Type': 'application/json' },
      })
      const params = Promise.resolve({ sessionId })

      const response = await DELETE(request, { params })
      const json = await response.json()

      expect(response.status).toBe(403)
      expect(json.error).toBe('Only the session creator can delete the session')
      expect(mockRedisCommand).not.toHaveBeenCalled()
    })

    it('should return 404 if session does not exist', async () => {
      mockGetSession.mockResolvedValue(null)

      const request = new NextRequest('http://localhost/api/sessions/session:nonexistent', {
        method: 'DELETE',
        body: JSON.stringify({ participantId: 'participant:123' }),
        headers: { 'Content-Type': 'application/json' },
      })
      const params = Promise.resolve({ sessionId: 'session:nonexistent' })

      const response = await DELETE(request, { params })
      const json = await response.json()

      expect(response.status).toBe(404)
      expect(json.error).toBe('Session not found')
    })

    it('should return 400 if participantId is missing', async () => {
      const request = new NextRequest('http://localhost/api/sessions/session:test123', {
        method: 'DELETE',
        body: JSON.stringify({}),
        headers: { 'Content-Type': 'application/json' },
      })
      const params = Promise.resolve({ sessionId: 'session:test123' })

      const response = await DELETE(request, { params })
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error).toBe('Participant ID is required')
    })

    it('should allow delete if session has no creatorId (legacy sessions)', async () => {
      const sessionId = 'session:legacy123'
      
      mockGetSession.mockResolvedValue({
        id: sessionId,
        name: 'Legacy Session',
        creatorId: undefined, // No creator
      })
      mockRedisCommand.mockResolvedValue(undefined)

      const request = new NextRequest(`http://localhost/api/sessions/${sessionId}`, {
        method: 'DELETE',
        body: JSON.stringify({ participantId: 'participant:anyone' }),
        headers: { 'Content-Type': 'application/json' },
      })
      const params = Promise.resolve({ sessionId })

      const response = await DELETE(request, { params })
      const json = await response.json()

      expect(response.status).toBe(200)
      expect(json.success).toBe(true)
      expect(mockRedisCommand).toHaveBeenCalledWith(['DEL', sessionId])
    })
  })
})
