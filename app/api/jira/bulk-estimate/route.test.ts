/**
 * @jest-environment node
 */

jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mockednanoid'),
}))

jest.mock('@/lib/security')
jest.mock('@/lib/rate-limit-redis')
jest.mock('@/lib/get-client-ip')

import { POST } from './route'
import { NextRequest } from 'next/server'
import * as security from '@/lib/security'
import * as rateLimitRedis from '@/lib/rate-limit-redis'
import * as getClientIp from '@/lib/get-client-ip'

describe('POST /api/jira/bulk-estimate', () => {
  const mockFetch = jest.fn()
  const originalFetch = global.fetch

  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockIsValidJiraUrl = security.isValidJiraUrl as jest.MockedFunction<typeof security.isValidJiraUrl>
  const mockIsValidEmail = security.isValidEmail as jest.MockedFunction<typeof security.isValidEmail>
  const mockCheckRateLimitRedis = rateLimitRedis.checkRateLimitRedis as jest.MockedFunction<typeof rateLimitRedis.checkRateLimitRedis>
  const mockGetRateLimitIdentifier = getClientIp.getRateLimitIdentifier as jest.MockedFunction<typeof getClientIp.getRateLimitIdentifier>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    global.fetch = mockFetch as any
    jest.clearAllMocks()
    mockIsValidJiraUrl.mockReturnValue(true)
    mockIsValidEmail.mockReturnValue(true)
    mockGetRateLimitIdentifier.mockReturnValue('test-identifier')
    mockCheckRateLimitRedis.mockResolvedValue({ allowed: true, remaining: 9 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('should apply estimates successfully to multiple issues', async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true }) // PROJ-124
      .mockResolvedValueOnce({ ok: true }) // PROJ-125

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [
          { issueKey: 'PROJ-124', originalEstimateMinutes: 60 },
          { issueKey: 'PROJ-125', originalEstimateMinutes: 120 },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.updated).toEqual(['PROJ-124', 'PROJ-125'])
    expect(data.failed).toEqual([])

    // Verify the fetch calls
    expect(mockFetch).toHaveBeenCalledTimes(2)
    expect(mockFetch).toHaveBeenCalledWith(
      'https://company.atlassian.net/rest/api/3/issue/PROJ-124',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          fields: {
            timetracking: {
              originalEstimate: '1h',
            },
          },
        }),
      })
    )
  })

  it('should handle partial failures', async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true }) // PROJ-124 succeeds
      .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ errorMessages: ['Issue not found'] }) }) // PROJ-125 fails

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [
          { issueKey: 'PROJ-124', originalEstimateMinutes: 60 },
          { issueKey: 'PROJ-125', originalEstimateMinutes: 120 },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.updated).toEqual(['PROJ-124'])
    expect(data.failed).toHaveLength(1)
    expect(data.failed[0]).toEqual({
      issueKey: 'PROJ-125',
      error: 'Issue not found',
    })
  })

  it('should return 400 for missing required fields', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Missing required fields')
  })

  it('should return 400 for invalid Jira URL', async () => {
    mockIsValidJiraUrl.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://invalid.com',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: 60 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid Jira URL. Must be a valid Atlassian URL.')
  })

  it('should return 400 for invalid email format', async () => {
    mockIsValidEmail.mockReturnValue(false)

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'invalid-email',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: 60 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid email format')
  })

  it('should return 400 if updates is not an array', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: 'not-an-array',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Updates must be an array')
  })

  it('should return 400 if updates array is empty', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Updates array cannot be empty')
  })

  it('should return 400 if updates array has more than 50 items', async () => {
    const updates = Array.from({ length: 51 }, (_, i) => ({
      issueKey: `PROJ-${i + 1}`,
      originalEstimateMinutes: 60,
    }))

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates,
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Cannot update more than 50 issues at once')
  })

  it('should return 400 for invalid issue key format', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'invalid-key', originalEstimateMinutes: 60 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toContain('Invalid issue key format')
  })

  it('should return 400 for invalid minutes (negative)', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: -10 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toContain('Invalid minutes')
  })

  it('should return 400 for invalid minutes (not a number)', async () => {
    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: 'not-a-number' }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toContain('Invalid minutes')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimitRedis.mockResolvedValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: 60 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(429)
    expect(data.error).toBe('Too many requests')
  })

  it('should format estimates correctly', async () => {
    mockFetch.mockResolvedValue({ ok: true })

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [
          { issueKey: 'PROJ-124', originalEstimateMinutes: 30 },  // 30m
          { issueKey: 'PROJ-125', originalEstimateMinutes: 60 },  // 1h
          { issueKey: 'PROJ-126', originalEstimateMinutes: 90 },  // 1h 30m
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(request)

    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'https://company.atlassian.net/rest/api/3/issue/PROJ-124',
      expect.objectContaining({
        body: JSON.stringify({
          fields: {
            timetracking: {
              originalEstimate: '30m',
            },
          },
        }),
      })
    )

    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      'https://company.atlassian.net/rest/api/3/issue/PROJ-125',
      expect.objectContaining({
        body: JSON.stringify({
          fields: {
            timetracking: {
              originalEstimate: '1h',
            },
          },
        }),
      })
    )

    expect(mockFetch).toHaveBeenNthCalledWith(
      3,
      'https://company.atlassian.net/rest/api/3/issue/PROJ-126',
      expect.objectContaining({
        body: JSON.stringify({
          fields: {
            timetracking: {
              originalEstimate: '1h 30m',
            },
          },
        }),
      })
    )
  })

  it('should handle network errors', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'))

    const request = new NextRequest('http://localhost/api/jira/bulk-estimate', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        updates: [{ issueKey: 'PROJ-124', originalEstimateMinutes: 60 }],
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200) // Still returns 200 for partial success
    expect(data.updated).toEqual([])
    expect(data.failed).toHaveLength(1)
    expect(data.failed[0]).toEqual({
      issueKey: 'PROJ-124',
      error: 'Network error',
    })
  })
})
