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

describe('POST /api/sessions/[sessionId]/participants', () => {
  const mockAddParticipant = redis.addParticipant as jest.MockedFunction<typeof redis.addParticipant>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockIsValidParticipantName = security.isValidParticipantName as jest.MockedFunction<
    typeof security.isValidParticipantName
  >
  const mockCheckRateLimit = security.checkRateLimit as jest.MockedFunction<typeof security.checkRateLimit>
  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockIsValidParticipantName.mockReturnValue(true)
    mockCheckRateLimit.mockReturnValue({ allowed: true, remaining: 9 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
    mockAddParticipant.mockResolvedValue()
  })

  it('should add participant successfully', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        name: 'Alice',
        isObserver: false,
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    expect(mockAddParticipant).toHaveBeenCalledWith('session:123', 'user:1', 'Alice', false)
  })

  it('should add observer participant', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:2',
        name: 'Observer',
        isObserver: true,
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    expect(mockAddParticipant).toHaveBeenCalledWith('session:123', 'user:2', 'Observer', true)
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/participants', {
      method: 'POST',
      body: JSON.stringify({ participantId: 'user:1', name: 'Alice' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 400 for missing participantId', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid participant data')
  })

  it('should return 400 for missing name', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({ participantId: 'user:1' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid participant data')
  })

  it('should return 400 for invalid participant name', async () => {
    mockSanitizeInput.mockReturnValue('x') // Return non-empty to pass first check
    mockIsValidParticipantName.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        name: 'x',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid participant name')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        name: 'Alice',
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
    mockSanitizeInput
      .mockReturnValueOnce('Clean Name')
      .mockReturnValueOnce('clean-id')

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: '<script>',
        name: 'Alice<script>',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    await POST(request, { params })

    expect(mockSanitizeInput).toHaveBeenCalledWith('Alice<script>', 50)
    expect(mockSanitizeInput).toHaveBeenCalledWith('<script>', 50)
  })

  it('should return 500 on internal error', async () => {
    mockAddParticipant.mockRejectedValue(new Error('Database error'))

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'POST',
      body: JSON.stringify({
        participantId: 'user:1',
        name: 'Alice',
      }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await POST(request, { params })
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})

describe('GET /api/sessions/[sessionId]/participants', () => {
  const mockGetParticipants = redis.getParticipants as jest.MockedFunction<typeof redis.getParticipants>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  it('should return participants successfully', async () => {
    const mockParticipants = {
      'user:1': 'Alice',
      'user:2': { name: 'Bob', isObserver: true },
    }
    mockGetParticipants.mockResolvedValue(mockParticipants)

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants')
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.participants).toEqual(mockParticipants)
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/participants')
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 500 on error', async () => {
    mockGetParticipants.mockRejectedValue(new Error('Database error'))

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants')
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await GET(request, { params })
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})

describe('DELETE /api/sessions/[sessionId]/participants', () => {
  const mockRedisCommand = redis.redisCommand as jest.MockedFunction<typeof redis.redisCommand>
  const mockIsValidSessionId = security.isValidSessionId as jest.MockedFunction<typeof security.isValidSessionId>
  const mockCheckRateLimitRedis = jest.fn()
  const mockGetRateLimitIdentifier = jest.fn()
  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsValidSessionId.mockReturnValue(true)
    mockSanitizeInput.mockImplementation((input) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
    mockCheckRateLimitRedis.mockResolvedValue({ allowed: true })
    mockGetRateLimitIdentifier.mockReturnValue('test-identifier')
    
    // Mock the rate limit modules
    jest.mock('@/lib/rate-limit-redis', () => ({
      checkRateLimitRedis: mockCheckRateLimitRedis,
    }))
    jest.mock('@/lib/get-client-ip', () => ({
      getRateLimitIdentifier: mockGetRateLimitIdentifier,
    }))
  })

  it('should remove participant successfully', async () => {
    mockRedisCommand.mockResolvedValue(undefined)

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'DELETE',
      body: JSON.stringify({ participantId: 'participant:456' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.success).toBe(true)
    
    // Verify participant was removed
    expect(mockRedisCommand).toHaveBeenCalledWith(['HDEL', 'session:123:participants', 'participant:456'])
    
    // Verify votes were also removed
    expect(mockRedisCommand).toHaveBeenCalledWith(['HDEL', 'session:123:votes', 'participant:456'])
  })

  it('should return 400 for missing participantId', async () => {
    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'DELETE',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Participant ID is required')
  })

  it('should return 400 for invalid session ID', async () => {
    mockIsValidSessionId.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/sessions/invalid/participants', {
      method: 'DELETE',
      body: JSON.stringify({ participantId: 'participant:456' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'invalid' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session ID')
  })

  it('should return 500 on error', async () => {
    mockRedisCommand.mockRejectedValue(new Error('Redis error'))

    const request = new NextRequest('http://localhost/api/sessions/session:123/participants', {
      method: 'DELETE',
      body: JSON.stringify({ participantId: 'participant:456' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const params = Promise.resolve({ sessionId: 'session:123' })

    const response = await DELETE(request, { params })
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})
