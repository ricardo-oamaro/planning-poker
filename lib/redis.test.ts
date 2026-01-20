/**
 * @jest-environment node
 */

// Mock nanoid before any imports
jest.mock('nanoid', () => ({
  nanoid: jest.fn(() => 'mockednanoid123'),
}))

// Mock the security module
jest.mock('./security', () => ({
  generateSecureSessionId: jest.fn(() => 'session:mock123'),
}))

import {
  createSession,
  getSession,
  updateSession,
  submitVote,
  getVotes,
  clearVotes,
  addParticipant,
  getParticipants,
  type Session,
  type Vote,
} from './redis'

describe('Redis functions', () => {
  const mockFetch = jest.fn()
  const originalFetch = global.fetch
  const originalEnv = process.env

  beforeEach(() => {
    mockFetch.mockClear()
    mockFetch.mockReset()
    global.fetch = mockFetch as any
    process.env = {
      ...originalEnv,
      KV_REST_API_URL: 'https://test.upstash.io',
      KV_REST_API_TOKEN: 'test-token',
    }
  })

  afterEach(() => {
    global.fetch = originalFetch
    process.env = originalEnv
  })

  describe('environment variables', () => {
    it('should use KV_REST_API_URL when available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: ['OK'] }),
      })

      await createSession('Test')
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test.upstash.io/exec',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
          }),
        })
      )
    })

    it('should throw error when env vars are missing', async () => {
      delete process.env.KV_REST_API_URL
      delete process.env.KV_REST_API_TOKEN

      await expect(createSession('Test')).rejects.toThrow(
        'Redis environment variables are not configured'
      )
    })
  })

  describe('createSession', () => {
    it('should create session with correct structure', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: ['OK'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      const session = await createSession('My Session')

      expect(session).toMatchObject({
        id: 'session:mock123',
        name: 'My Session',
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      })
      expect(session.createdAt).toBeGreaterThan(0)
    })

    it('should call SET and EXPIRE commands', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: ['OK'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      await createSession('Test Session')

      expect(mockFetch).toHaveBeenCalledTimes(2)
      
      // Check SET command
      const setCall = mockFetch.mock.calls[0]
      const setBody = JSON.parse(setCall[1].body)
      expect(setBody.commands[0][0]).toBe('SET')
      expect(setBody.commands[0][1]).toBe('session:mock123')
      
      // Check EXPIRE command
      const expireCall = mockFetch.mock.calls[1]
      const expireBody = JSON.parse(expireCall[1].body)
      expect(expireBody.commands[0]).toEqual(['EXPIRE', 'session:mock123', '86400'])
    })

    it('should handle API errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Internal error',
      })

      await expect(createSession('Test')).rejects.toThrow('Failed to create session')
    })

    it('should create session with creatorId when provided', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: ['OK'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      const session = await createSession('Session with Creator', 'participant:123')

      expect(session).toMatchObject({
        id: 'session:mock123',
        name: 'Session with Creator',
        creatorId: 'participant:123',
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      })
      expect(session.createdAt).toBeGreaterThan(0)
    })

    it('should create session without creatorId when not provided', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: ['OK'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      const session = await createSession('Session without Creator')

      expect(session).toMatchObject({
        id: 'session:mock123',
        name: 'Session without Creator',
        creatorId: undefined,
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      })
      expect(session.createdAt).toBeGreaterThan(0)
    })
  })

  describe('getSession', () => {
    it('should return null when session does not exist', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [null] }),
      })

      const session = await getSession('session:nonexistent')
      expect(session).toBeNull()
    })

    it('should parse JSON string response', async () => {
      const sessionData: Session = {
        id: 'session:test',
        name: 'Test',
        createdAt: 123456,
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [JSON.stringify(sessionData)] }),
      })

      const session = await getSession('session:test')
      expect(session).toEqual(sessionData)
    })

    it('should return object response as-is', async () => {
      const sessionData: Session = {
        id: 'session:test',
        name: 'Test',
        createdAt: 123456,
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [sessionData] }),
      })

      const session = await getSession('session:test')
      expect(session).toEqual(sessionData)
    })

    it('should handle API errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Error',
      })

      await expect(getSession('session:test')).rejects.toThrow('Failed to fetch session')
    })
  })

  describe('updateSession', () => {
    it('should merge updates with existing session', async () => {
      const existingSession: Session = {
        id: 'session:test',
        name: 'Test',
        createdAt: 123456,
        currentIssue: null,
        estimationType: 'fibonacci',
        votesRevealed: false,
      }

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [JSON.stringify(existingSession)] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: ['OK'] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      await updateSession('session:test', { votesRevealed: true })

      const setCall = mockFetch.mock.calls[1]
      const setBody = JSON.parse(setCall[1].body)
      const updatedSession = JSON.parse(setBody.commands[0][2])
      
      expect(updatedSession.votesRevealed).toBe(true)
      expect(updatedSession.name).toBe('Test')
    })

    it('should throw error when session not found', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [null] }),
      })

      await expect(
        updateSession('session:nonexistent', { votesRevealed: true })
      ).rejects.toThrow('Session not found')
    })
  })

  describe('submitVote', () => {
    it('should submit vote with HSET command', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      const vote: Vote = {
        participantId: 'user:123',
        participantName: 'John',
        value: '5',
        timestamp: Date.now(),
      }

      await submitVote('session:test', vote)

      const hsetCall = mockFetch.mock.calls[0]
      const hsetBody = JSON.parse(hsetCall[1].body)
      expect(hsetBody.commands[0][0]).toBe('HSET')
      expect(hsetBody.commands[0][1]).toBe('session:test:votes')
      expect(hsetBody.commands[0][2]).toBe('user:123')
    })
  })

  describe('getVotes', () => {
    it('should return empty array when no votes', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [[]] }),
      })

      const votes = await getVotes('session:test')
      expect(votes).toEqual([])
    })

    it('should parse votes from HGETALL response', async () => {
      const vote1 = {
        participantId: 'user:1',
        participantName: 'Alice',
        value: '5',
        timestamp: 123,
      }
      const vote2 = {
        participantId: 'user:2',
        participantName: 'Bob',
        value: '8',
        timestamp: 456,
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: [['user:1', JSON.stringify(vote1), 'user:2', JSON.stringify(vote2)]],
        }),
      })

      const votes = await getVotes('session:test')
      expect(votes).toHaveLength(2)
      expect(votes[0]).toEqual(vote1)
      expect(votes[1]).toEqual(vote2)
    })

    it('should handle errors gracefully and return empty array', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Error',
      })

      const votes = await getVotes('session:test')
      expect(votes).toEqual([])
    })
  })

  describe('clearVotes', () => {
    it('should call DEL command', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [1] }),
      })

      await clearVotes('session:test')

      const delCall = mockFetch.mock.calls[0]
      const delBody = JSON.parse(delCall[1].body)
      expect(delBody.commands[0]).toEqual(['DEL', 'session:test:votes'])
    })
  })

  describe('addParticipant', () => {
    it('should add participant with name only', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      await addParticipant('session:test', 'user:123', 'John')

      const hsetCall = mockFetch.mock.calls[0]
      const hsetBody = JSON.parse(hsetCall[1].body)
      expect(hsetBody.commands[0]).toEqual([
        'HSET',
        'session:test:participants',
        'user:123',
        'John',
      ])
    })

    it('should add participant with observer flag', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ result: [1] }),
        })

      await addParticipant('session:test', 'user:123', 'Observer', true)

      const hsetCall = mockFetch.mock.calls[0]
      const hsetBody = JSON.parse(hsetCall[1].body)
      const participantData = JSON.parse(hsetBody.commands[0][3])
      expect(participantData).toEqual({ name: 'Observer', isObserver: true })
    })
  })

  describe('getParticipants', () => {
    it('should return empty object when no participants', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ result: [[]] }),
      })

      const participants = await getParticipants('session:test')
      expect(participants).toEqual({})
    })

    it('should parse participants from HGETALL response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: [[
            'user:1',
            'Alice',
            'user:2',
            JSON.stringify({ name: 'Bob', isObserver: true }),
          ]],
        }),
      })

      const participants = await getParticipants('session:test')
      expect(participants).toEqual({
        'user:1': 'Alice',
        'user:2': { name: 'Bob', isObserver: true },
      })
    })

    it('should return empty object on error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Error',
      })

      const participants = await getParticipants('session:test')
      expect(participants).toEqual({})
    })
  })
})
