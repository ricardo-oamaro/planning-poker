/**
 * @jest-environment node
 */

// Mock nanoid before importing security
let callCount = 0
jest.mock('nanoid', () => ({
  nanoid: jest.fn((size?: number) => {
    callCount++
    return `${callCount}${'a'.repeat((size || 21) - String(callCount).length)}`
  }),
}))

import {
  sanitizeInput,
  isValidSessionId,
  isValidParticipantName,
  isValidVoteValue,
  checkRateLimit,
  isValidJiraUrl,
  generateSecureSessionId,
  generateParticipantId,
  sanitizeErrorForClient,
} from './security'

describe('sanitizeInput', () => {
  it('should trim whitespace', () => {
    expect(sanitizeInput('  hello  ')).toBe('hello')
  })

  it('should limit length to maxLength', () => {
    const longString = 'a'.repeat(1000)
    expect(sanitizeInput(longString, 10)).toBe('a'.repeat(10))
  })

  it('should remove HTML tags (< >)', () => {
    expect(sanitizeInput('<script>alert("xss")</script>')).toBe('scriptalert("xss")/script')
  })

  it('should remove javascript: protocol', () => {
    expect(sanitizeInput('javascript:alert("xss")')).toBe('alert("xss")')
    expect(sanitizeInput('JaVaScRiPt:alert(1)')).toBe('alert(1)')
  })

  it('should remove event handlers', () => {
    expect(sanitizeInput('onclick=malicious()')).toBe('malicious()')
    expect(sanitizeInput('onload=hack()')).toBe('hack()')
    expect(sanitizeInput('ONMOUSEOVER=test()')).toBe('test()')
  })

  it('should return empty string for non-string input', () => {
    expect(sanitizeInput(null as any)).toBe('')
    expect(sanitizeInput(undefined as any)).toBe('')
    expect(sanitizeInput(123 as any)).toBe('')
  })

  it('should use default maxLength of 500', () => {
    const longString = 'a'.repeat(1000)
    expect(sanitizeInput(longString)).toBe('a'.repeat(500))
  })
})

describe('isValidSessionId', () => {
  it('should accept valid session IDs with session: prefix', () => {
    expect(isValidSessionId('session:abc123def456ghi789')).toBe(true)
    expect(isValidSessionId('session:1234567890abcdefghijk')).toBe(true)
  })

  it('should accept session IDs with valid nanoid characters', () => {
    expect(isValidSessionId('session:abcdefghij')).toBe(true)
    expect(isValidSessionId('session:ABC-DEF_123')).toBe(true)
  })

  it('should reject session IDs without session: prefix', () => {
    expect(isValidSessionId('abc123def456')).toBe(false)
  })

  it('should reject session IDs that are too short', () => {
    expect(isValidSessionId('session:abc')).toBe(false)
  })

  it('should reject session IDs that are too long', () => {
    expect(isValidSessionId('session:' + 'a'.repeat(30))).toBe(false)
  })

  it('should reject non-string values', () => {
    expect(isValidSessionId(null as any)).toBe(false)
    expect(isValidSessionId(undefined as any)).toBe(false)
    expect(isValidSessionId(123 as any)).toBe(false)
  })

  it('should reject session IDs with invalid characters', () => {
    expect(isValidSessionId('session:abc@123')).toBe(false)
    expect(isValidSessionId('session:abc 123')).toBe(false)
  })
})

describe('isValidParticipantName', () => {
  it('should accept valid names', () => {
    expect(isValidParticipantName('John')).toBe(true)
    expect(isValidParticipantName('Jane Doe')).toBe(true)
    expect(isValidParticipantName('a')).toBe(true)
  })

  it('should reject empty strings', () => {
    expect(isValidParticipantName('')).toBe(false)
    expect(isValidParticipantName('   ')).toBe(false)
  })

  it('should reject names that are too long', () => {
    expect(isValidParticipantName('a'.repeat(51))).toBe(false)
  })

  it('should accept names at the boundary (50 chars)', () => {
    expect(isValidParticipantName('a'.repeat(50))).toBe(true)
  })

  it('should reject non-string values', () => {
    expect(isValidParticipantName(null as any)).toBe(false)
    expect(isValidParticipantName(undefined as any)).toBe(false)
  })
})

describe('isValidVoteValue', () => {
  describe('fibonacci type', () => {
    it('should accept valid fibonacci values', () => {
      const validValues = ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕']
      validValues.forEach(value => {
        expect(isValidVoteValue(value, 'fibonacci')).toBe(true)
      })
    })

    it('should reject invalid fibonacci values', () => {
      expect(isValidVoteValue('4', 'fibonacci')).toBe(false)
      expect(isValidVoteValue('10', 'fibonacci')).toBe(false)
      expect(isValidVoteValue('0.5', 'fibonacci')).toBe(false)
    })
  })

  describe('hours type', () => {
    it('should accept valid hour values', () => {
      const validValues = ['0.5', '1', '2', '3', '4', '5', '6', '8', '12', '16', '24', '32', '40', '?', '☕']
      validValues.forEach(value => {
        expect(isValidVoteValue(value, 'hours')).toBe(true)
      })
    })

    it('should reject invalid hour values', () => {
      expect(isValidVoteValue('7', 'hours')).toBe(false)
      expect(isValidVoteValue('0', 'hours')).toBe(false)
      expect(isValidVoteValue('13', 'hours')).toBe(false)
    })
  })
})

describe('checkRateLimit', () => {
  beforeEach(() => {
    // Clear rate limit map between tests
    jest.clearAllMocks()
  })

  it('should allow first request', () => {
    const result = checkRateLimit('test-key', 10, 60000)
    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(9)
  })

  it('should track multiple requests', () => {
    checkRateLimit('test-key-2', 3, 60000)
    const result2 = checkRateLimit('test-key-2', 3, 60000)
    expect(result2.allowed).toBe(true)
    expect(result2.remaining).toBe(1)
  })

  it('should block requests when limit is reached', () => {
    checkRateLimit('test-key-3', 2, 60000)
    checkRateLimit('test-key-3', 2, 60000)
    const result = checkRateLimit('test-key-3', 2, 60000)
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
  })

  it('should reset after time window expires', () => {
    jest.useFakeTimers()
    const now = Date.now()
    jest.setSystemTime(now)

    checkRateLimit('test-key-4', 1, 1000)
    let result = checkRateLimit('test-key-4', 1, 1000)
    expect(result.allowed).toBe(false)

    // Advance time past the window
    jest.setSystemTime(now + 1001)
    result = checkRateLimit('test-key-4', 1, 1000)
    expect(result.allowed).toBe(true)

    jest.useRealTimers()
  })

  it('should use default values', () => {
    const result = checkRateLimit('test-key-5')
    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(59) // default is 60 requests
  })
})

describe('isValidJiraUrl', () => {
  it('should accept valid Jira URLs', () => {
    expect(isValidJiraUrl('https://company.atlassian.net')).toBe(true)
    expect(isValidJiraUrl('https://myorg.atlassian.net/browse')).toBe(true)
  })

  it('should reject non-https URLs', () => {
    expect(isValidJiraUrl('http://company.atlassian.net')).toBe(false)
  })

  it('should reject URLs without atlassian.net', () => {
    expect(isValidJiraUrl('https://jira.example.com')).toBe(false)
    expect(isValidJiraUrl('https://google.com')).toBe(false)
  })

  it('should reject invalid URLs', () => {
    expect(isValidJiraUrl('not a url')).toBe(false)
    expect(isValidJiraUrl('')).toBe(false)
  })

  it('should reject non-string values', () => {
    expect(isValidJiraUrl(null as any)).toBe(false)
    expect(isValidJiraUrl(undefined as any)).toBe(false)
  })
})

describe('generateSecureSessionId', () => {
  it('should generate ID with session: prefix', () => {
    const id = generateSecureSessionId()
    expect(id).toMatch(/^session:/)
  })

  it('should generate unique IDs', () => {
    const id1 = generateSecureSessionId()
    const id2 = generateSecureSessionId()
    expect(id1).not.toBe(id2)
  })

  it('should generate valid session IDs', () => {
    const id = generateSecureSessionId()
    expect(isValidSessionId(id)).toBe(true)
  })
})

describe('generateParticipantId', () => {
  it('should generate ID with user: prefix', () => {
    const id = generateParticipantId()
    expect(id).toMatch(/^user:/)
  })

  it('should generate unique IDs', () => {
    const id1 = generateParticipantId()
    const id2 = generateParticipantId()
    expect(id1).not.toBe(id2)
  })
})

describe('sanitizeErrorForClient', () => {
  const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()

  afterEach(() => {
    consoleErrorSpy.mockClear()
  })

  afterAll(() => {
    consoleErrorSpy.mockRestore()
  })

  it('should return generic error message', () => {
    const result = sanitizeErrorForClient(new Error('Internal database error'))
    expect(result).toBe('An error occurred. Please try again.')
  })

  it('should log error server-side', () => {
    const error = new Error('Test error')
    sanitizeErrorForClient(error)
    expect(consoleErrorSpy).toHaveBeenCalledWith('[Security] Internal error:', 'Test error')
  })

  it('should handle non-Error objects', () => {
    const result = sanitizeErrorForClient('string error')
    expect(result).toBe('An error occurred. Please try again.')
  })
})
