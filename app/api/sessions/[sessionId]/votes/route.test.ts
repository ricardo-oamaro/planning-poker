/**
 * @jest-environment node
 */

jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mockednanoid'),
}))

jest.mock('@/lib/redis')
jest.mock('@/lib/security')

import { GET, POST, DELETE } from './route'
import { NextRequest } from 'next/server'
import * as redis from '@/lib/redis'
import * as security from '@/lib/security'

describe('POST /api/sessions/[sessionId]/votes', () => {
  const mockSubmitVote = redis.submitVote as jest.MockedFunction<typeof redis.submitVote>
  const mockGetSession = redis.getSession as jest.MockedFunction<typeof redis.getSession>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockIsValidVoteValue = security.isValidVoteValue as jest.MockedFunction<typeof security.isValidVoteValue>
  const mockCheckRateLimit = security.checkRateLimit as jest.MockedFunction<typeof security.checkRateLimit>
  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockIsValidVoteValue.mockReturnValue(true)
    mockCheckRateLimit.mockReturnValue({ allowed: true, remaining: 59 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
    mockSubmitVote.mockResolvedValue()
  })

  it('should submit vote successfully', async () => {
    const mockSession = {
      id: 'session:123',
      name: 'Test',
      createdAt: 123456,
      currentIssue: null,
      estimationType: 'fibonacci' as const,
      votesRevealed: false,
    }
    mockGetSession.mockResolvedValue(mockSession)

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        participantName: 'Alice',
        value: '5',
        timestamp: 123456,
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    expect(mockSubmitVote).toHaveBeenCalledWith('session:123', {
      participantId: 'user:1',
      participantName: 'Alice',
      value: '5',
      timestamp: expect.any(Number),
    })
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        participantName: 'Alice',
        value: '5',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 400 for missing vote data', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'POST',
      body: JSON.stringify({ participantId: 'user:1' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid vote data')
  })

  it('should return 404 when session not found', async () => {
    mockGetSession.mockResolvedValue(null)

    const request = new NextRequest('http://localhost/api/sessions/session:999/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        participantName: 'Alice',
        value: '5',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:999' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(404)
    expect(data.error).toBe('Session not found')
  })

  it('should return 400 for invalid vote value', async () => {
    const mockSession = {
      id: 'session:123',
      name: 'Test',
      createdAt: 123456,
      currentIssue: null,
      estimationType: 'fibonacci' as const,
      votesRevealed: false,
    }
    mockGetSession.mockResolvedValue(mockSession)
    mockIsValidVoteValue.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        participantName: 'Alice',
        value: '999',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid vote value')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        participantName: 'Alice',
        value: '5',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(429)
    expect(data.error).toBe('Too many requests')
  })

  it('should sanitize participant data', async () => {
    const mockSession = {
      id: 'session:123',
      name: 'Test',
      createdAt: 123456,
      currentIssue: null,
      estimationType: 'fibonacci' as const,
      votesRevealed: false,
    }
    mockGetSession.mockResolvedValue(mockSession)
    mockSanitizeInput
      .mockReturnValueOnce('clean-id')
      .mockReturnValueOnce('Clean Name')

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'POST',
      body: JSON.stringify({
        participantId: '<script>bad</script>',
        participantName: 'Alice<script>',
        value: '5',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    await POST(request, { params })

    expect(mockSanitizeInput).toHaveBeenCalledWith('<script>bad</script>', 50)
    expect(mockSanitizeInput).toHaveBeenCalledWith('Alice<script>', 50)
  })
})

describe('DELETE /api/sessions/[sessionId]/votes', () => {
  const mockClearVotes = redis.clearVotes as jest.MockedFunction<typeof redis.clearVotes>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockCheckRateLimit = security.checkRateLimit as jest.MockedFunction<typeof security.checkRateLimit>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockCheckRateLimit.mockReturnValue({ allowed: true, remaining: 19 })
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
    mockClearVotes.mockResolvedValue()
  })

  it('should clear votes successfully', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'DELETE',
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    expect(mockClearVotes).toHaveBeenCalledWith('session:123')
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/votes', {
      method: 'DELETE',
    })
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes', {
      method: 'DELETE',
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(429)
    expect(data.error).toBe('Too many requests')
  })
})

describe('GET /api/sessions/[sessionId]/votes', () => {
  const mockGetVotes = redis.getVotes as jest.MockedFunction<typeof redis.getVotes>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  it('should return votes successfully', async () => {
    const mockVotes = [
      { participantId: 'user:1', participantName: 'Alice', value: '5', timestamp: 123 },
      { participantId: 'user:2', participantName: 'Bob', value: '8', timestamp: 456 },
    ]
    mockGetVotes.mockResolvedValue(mockVotes)

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes')
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.votes).toEqual(mockVotes)
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/votes')
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 500 on error', async () => {
    mockGetVotes.mockRejectedValue(new Error('Database error'))

    const request = new NextRequest('http://localhost/api/sessions/session:123/votes')
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})
