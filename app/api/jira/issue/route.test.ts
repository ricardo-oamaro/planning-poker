/**
 * @jest-environment node
 */

jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mockednanoid'),
}))

jest.mock('@/lib/security')

import { POST } from './route'
import { NextRequest } from 'next/server'
import * as security from '@/lib/security'

describe('POST /api/jira/issue', () => {
  const mockFetch = jest.fn()
  const originalFetch = global.fetch

  const mockSanitizeInput = security.sanitizeInput as jest.MockedFunction<typeof security.sanitizeInput>
  const mockIsValidJiraUrl = security.isValidJiraUrl as jest.MockedFunction<typeof security.isValidJiraUrl>
  const mockCheckRateLimit = security.checkRateLimit as jest.MockedFunction<typeof security.checkRateLimit>
  const mockSanitizeErrorForClient = security.sanitizeErrorForClient as jest.MockedFunction<
    typeof security.sanitizeErrorForClient
  >

  beforeEach(() => {
    global.fetch = mockFetch as any
    jest.clearAllMocks()
    mockIsValidJiraUrl.mockReturnValue(true)
    mockCheckRateLimit.mockReturnValue({ allowed: true, remaining: 29 })
    mockSanitizeInput.mockImplementation((input: string) => input)
    mockSanitizeErrorForClient.mockReturnValue('An error occurred. Please try again.')
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('should fetch Jira issue successfully', async () => {
    const mockJiraResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Test issue',
        description: {
          content: [
            {
              content: [{ text: 'Issue description' }],
            },
          ],
        },
      },
    }

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockJiraResponse,
    })

    const request = new NextRequest('http://localhost/api/jira/issue', {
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
    expect(data.key).toBe('PROJ-123')
    expect(data.summary).toBe('Test issue')
    expect(data.description).toBe('Issue description')
  })

  it('should return 400 for missing required fields', async () => {
    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    const request = new NextRequest('http://localhost/api/jira/issue', {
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
    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

  it('should return 502 for other Jira API errors', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
    })

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    expect(response.status).toBe(502)
    expect(data.error).toBe('Failed to fetch issue from Jira')
  })

  it('should return 429 when rate limit exceeded', async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, remaining: 0 })

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

  it('should sanitize issue data', async () => {
    const mockJiraResponse = {
      key: 'PROJ-123',
      fields: {
        summary: 'Test summary',
        description: {
          content: [
            {
              content: [{ text: 'Test description' }],
            },
          ],
        },
      },
    }

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockJiraResponse,
    })

    mockSanitizeInput
      .mockReturnValueOnce('PROJ-123') // issueKey sanitization
      .mockReturnValueOnce('PROJ-123') // key sanitization
      .mockReturnValueOnce('Test summary') // summary sanitization
      .mockReturnValueOnce('Test description') // description sanitization

    const request = new NextRequest('http://localhost/api/jira/issue', {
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
    expect(mockSanitizeInput).toHaveBeenCalledWith('Test description', 2000)
  })

  it('should create Basic Auth header correctly', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        key: 'PROJ-123',
        fields: { summary: 'Test' },
      }),
    })

    const request = new NextRequest('http://localhost/api/jira/issue', {
      method: 'POST',
      body: JSON.stringify({
        jiraUrl: 'https://company.atlassian.net',
        email: 'user@example.com',
        apiToken: 'my-token',
        issueKey: 'PROJ-123',
      }),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(request)

    const expectedAuth = Buffer.from('user@example.com:my-token').toString('base64')
    expect(mockFetch).toHaveBeenCalledWith(
      'https://company.atlassian.net/rest/api/3/issue/PROJ-123',
      {
        headers: {
          Authorization: `Basic ${expectedAuth}`,
          Accept: 'application/json',
        },
      }
    )
  })

  it('should handle Jira response without description', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        key: 'PROJ-123',
        fields: {
          summary: 'Test',
        },
      }),
    })

    const request = new NextRequest('http://localhost/api/jira/issue', {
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
    expect(data.description).toBe('')
  })

  it('should return 500 on internal error', async () => {
    mockFetch.mockRejectedValue(new Error('Network error'))

    const request = new NextRequest('http://localhost/api/jira/issue', {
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

    expect(response.status).toBe(500)
    expect(data.error).toBe('An error occurred. Please try again.')
  })
})
