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

describe('POST /api/jira/issue-tree', () => {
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
    mockCheckRateLimitRedis.mockResolvedValue({ allowed: true, remaining: 29 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('should fetch issue tree successfully with subtasks', async () => {
    const mockParentResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Parent story',
        description: {
          content: [{ content: [{ text: 'Parent description' }] }],
        },
        subtasks: [
          { key: 'PROJ-124' },
          { key: 'PROJ-125' },
        ],
      },
    }

    const mockSearchResponse = {
      issues: [
        {
          key: 'PROJ-124',
          fields: {
            summary: 'Subtask 1',
            description: {
              content: [{ content: [{ text: 'Subtask 1 description' }] }],
            },
            timetracking: {
              originalEstimateSeconds: 3600, // 60 minutes
            },
          },
        },
        {
          key: 'PROJ-125',
          fields: {
            summary: 'Subtask 2',
            description: {
              content: [{ content: [{ text: 'Subtask 2 description' }] }],
            },
            timetracking: {
              originalEstimateSeconds: 7200, // 120 minutes
            },
          },
        },
      ],
    }

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockParentResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockSearchResponse,
      })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.parent).toEqual({
      key: 'PROJ-123',
      summary: 'Parent story',
      description: 'Parent description',
    })
    expect(data.subtasks).toHaveLength(2)
    expect(data.subtasks[0]).toEqual({
      key: 'PROJ-124',
      summary: 'Subtask 1',
      description: 'Subtask 1 description',
      currentOriginalEstimateMinutes: 60,
    })
    expect(data.subtasks[1]).toEqual({
      key: 'PROJ-125',
      summary: 'Subtask 2',
      description: 'Subtask 2 description',
      currentOriginalEstimateMinutes: 120,
    })
  })

  it('should fetch issue tree successfully without subtasks', async () => {
    const mockParentResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Parent story',
        subtasks: [],
      },
    }

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockParentResponse,
    })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.subtasks).toHaveLength(0)
  })

  it('should return 400 for missing required fields', async () => {
    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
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

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://invalid.com',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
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

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'invalid-email',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid email format')
  })

  it('should return 400 for invalid issue key format', async () => {
    mockSanitizeInput.mockReturnValue('invalid-key')

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'invalid-key',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid issue key format')
  })

  it('should return 401 for invalid Jira credentials', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
    })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'wrong-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(401)
    expect(data.error).toBe('Invalid Jira credentials')
  })

  it('should return 404 for issue not found', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
    })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-999',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(404)
    expect(data.error).toBe('Issue not found')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimitRedis.mockResolvedValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(429)
    expect(data.error).toBe('Too many requests')
  })

  it('should sanitize all data', async () => {
    const mockParentResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Test summary',
        subtasks: [],
      },
    }

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockParentResponse,
    })

    mockSanitizeInput
      .mockReturnValueOnce('PROJ-123') // issueKey sanitization
      .mockReturnValueOnce('PROJ-123') // key sanitization
      .mockReturnValueOnce('Test summary') // summary sanitization
      .mockReturnValueOnce('') // description sanitization

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(request)

    expect(mockSanitizeInput).toHaveBeenCalledWith('PROJ-123', 20)
    expect(mockSanitizeInput).toHaveBeenCalledWith('Test summary', 500)
  })

  it('should handle subtasks without time tracking', async () => {
    const mockParentResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Parent story',
        subtasks: [{ key: 'PROJ-124' }],
      },
    }

    const mockSearchResponse = {
      issues: [
        {
          key: 'PROJ-124',
          fields: {
            summary: 'Subtask without estimate',
            timetracking: {}, // No originalEstimateSeconds
          },
        },
      ],
    }

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockParentResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockSearchResponse,
      })

    const request = new NextRequest('http://localhost/api/jira/issue-tree', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'test@example.com',
        apiToken: 'test-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    const response = await POST(request)
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.subtasks[0]).not.toHaveProperty('currentOriginalEstimateMinutes')
  })
})
