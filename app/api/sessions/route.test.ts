/**
 * @jest-environment node
 */

jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mockednanoid'),
}))

jest.mock('@/lib/redis')
jest.mock('@/lib/security')

import { POST } from './route'
import { NextRequest } from 'next/server'
import * as redis from '@/lib/redis'
import * as security from '@/lib/security'

describe('POST /api/sessions', () => {
  const mockCreateSession = redis.createSession as jest.MockedFunction<typeof redis.createSession>
  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockCheckRateLimit = security.checkRateLimit as jest.MockedFunction<typeof security.checkRateLimit>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    jest.clearAllMocks()
    mockCheckRateLimit.mockReturnValue({ allowed: true, remaining: 9 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  it('should create a session successfully', async () => {
    const mockSession = {
      id: 'session:123',
      name: 'Test Session',
      createdAt: Date.now(),
      currentIssue: null,
      estimationType: 'fibonacci' as const,
      votesRevealed: false,
    }
    mockCreateSession.mockResolvedValue(mockSession)

    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Session' }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.session).toEqual(mockSession)
    expect(mockCreateSession).toHaveBeenCalledWith('Test Session')
  })

  it('should return 400 when name is missing', async () => {
    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({}),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Session name is required')
  })

  it('should return 400 when name is not a string', async () => {
    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: 123 }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Session name is required')
  })

  it('should return 400 when sanitized name is empty', async () => {
    mockSanitizeInput.mockReturnValue('')

    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: '   ' }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid session name')
  })

  it('should return 429 when rate limit is exceeded', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test' }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(429)
    expect(data.error).toBe('Too many requests. Please try again later.')
  })

  it('should sanitize the session name', async () => {
    mockSanitizeInput.mockReturnValue('Clean Name')
    mockCreateSession.mockResolvedValue({
      id: 'session:123',
      name: 'Clean Name',
      createdAt: Date.now(),
      currentIssue: null,
      estimationType: 'fibonacci',
      votesRevealed: false,
    })

    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: '<script>alert("xss")</script>' }),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(request)

    expect(mockSanitizeInput).toHaveBeenCalledWith('<script>alert("xss")</script>', 100)
    expect(mockCreateSession).toHaveBeenCalledWith('Clean Name')
  })

  it('should return 500 on internal error', async () => {
    mockCreateSession.mockRejectedValue(new Error('Database error'))

    const request = new NextRequest('http://localhost/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test' }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})
