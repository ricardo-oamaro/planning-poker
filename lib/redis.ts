import { generateSecureSessionId } from "./security"

function getEnvVar(names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]
    if (value) {
      console.log(`[Redis] Found env var: ${name}`)
      return value
    }
  }
  return undefined
}

// Try all possible environment variable names
const redisUrl = getEnvVar([
  "KV_REST_API_URL",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH-KV_KV_REST_API_URL",
  "UPSTASH_KV_REST_API_URL",
])

const redisToken = getEnvVar([
  "KV_REST_API_TOKEN",
  "UPSTASH_REDIS_REST_TOKEN",
  "UPSTASH-KV_KV_REST_API_TOKEN",
  "UPSTASH_KV_REST_API_TOKEN",
])

export async function redisCommand(command: string[], args: Record<string, any> = {}): Promise<any> {
  if (!redisUrl || !redisToken) {
    const availableKeys = Object.keys(process.env).filter(
      (k) => k.toLowerCase().includes("upstash") || k.toLowerCase().includes("kv") || k.toLowerCase().includes("redis"),
    )
    console.error("[Redis] Missing environment variables")
    console.error("[Redis] Available Redis/KV env vars:", availableKeys)
    throw new Error("Redis environment variables are not configured")
  }

  // Upstash REST API expects command directly as JSON array
  const url = redisUrl.endsWith('/') ? redisUrl : redisUrl + '/'

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`[Redis] API error: ${response.status} ${errorText}`)
      throw new Error(`Redis API error: ${response.status}`)
    }

    const data = await response.json()
    return data?.result !== undefined ? data.result : data
  } catch (error) {
    console.error("[Redis] Command failed:", error)
    throw error
  }
}

// Session management
export async function createSession(name: string, creatorId?: string): Promise<Session> {
  const sessionId = generateSecureSessionId()
  const session: Session = {
    id: sessionId,
    name,
    createdAt: Date.now(),
    creatorId,
    currentIssue: null,
    estimationType: "fibonacci",
    votesRevealed: false,
  }

  try {
    console.log(`[Redis] Creating session: ${sessionId}`)
    await redisCommand(["SET", sessionId, JSON.stringify(session)])
    await redisCommand(["EXPIRE", sessionId, "86400"])
    console.log(`[Redis] Session created: ${sessionId}`)
    return session
  } catch (error) {
    console.error("[Redis] Session creation failed:", error instanceof Error ? error.message : error)
    throw new Error("Failed to create session")
  }
}

export async function getSession(sessionId: string): Promise<Session | null> {
  try {
    const data = await redisCommand(["GET", sessionId])
    if (!data) return null
    return typeof data === "string" ? JSON.parse(data) : data
  } catch (error) {
    console.error("[Redis] Session fetch failed:", error instanceof Error ? error.message : error)
    throw new Error("Failed to fetch session")
  }
}

export async function updateSession(sessionId: string, updates: Partial<Session>): Promise<void> {
  const session = await getSession(sessionId)
  if (!session) throw new Error("Session not found")

  try {
    const updated = { ...session, ...updates }
    await redisCommand(["SET", sessionId, JSON.stringify(updated)])
    await redisCommand(["EXPIRE", sessionId, "86400"])
  } catch (error) {
    console.error("[Redis] Session update failed:", error instanceof Error ? error.message : error)
    throw error
  }
}

// Vote management
export async function submitVote(sessionId: string, vote: Vote): Promise<void> {
  const key = `${sessionId}:votes`
  try {
    await redisCommand(["HSET", key, vote.participantId, JSON.stringify(vote)])
    await redisCommand(["EXPIRE", key, "86400"])
  } catch (error) {
    console.error("[Redis] Vote submission failed:", error instanceof Error ? error.message : error)
    throw error
  }
}

export async function getVotes(sessionId: string): Promise<Vote[]> {
  const key = `${sessionId}:votes`
  try {
    const votes = await redisCommand(["HGETALL", key])
    if (!votes || votes.length === 0) return []

    const result: Vote[] = []
    for (let i = 0; i < votes.length; i += 2) {
      const voteData = votes[i + 1]
      result.push(typeof voteData === "string" ? JSON.parse(voteData) : voteData)
    }
    return result
  } catch (error) {
    console.error("[Redis] Votes fetch failed:", error instanceof Error ? error.message : error)
    return []
  }
}

export async function clearVotes(sessionId: string): Promise<void> {
  const key = `${sessionId}:votes`
  try {
    await redisCommand(["DEL", key])
  } catch (error) {
    console.error("[Redis] Clear votes failed:", error instanceof Error ? error.message : error)
    throw error
  }
}

// Participant management
export async function addParticipant(
  sessionId: string,
  participantId: string,
  name: string,
  isObserver = false,
): Promise<void> {
  const key = `${sessionId}:participants`
  const participantData = isObserver ? JSON.stringify({ name, isObserver: true }) : name
  try {
    await redisCommand(["HSET", key, participantId, participantData])
    await redisCommand(["EXPIRE", key, "86400"])
  } catch (error) {
    console.error("[Redis] Add participant failed:", error instanceof Error ? error.message : error)
    throw error
  }
}

export async function getParticipants(
  sessionId: string,
): Promise<Record<string, string | { name: string; isObserver: boolean }>> {
  const key = `${sessionId}:participants`
  try {
    const participants = await redisCommand(["HGETALL", key])
    if (!participants || participants.length === 0) return {}

    const result: Record<string, string | { name: string; isObserver: boolean }> = {}
    for (let i = 0; i < participants.length; i += 2) {
      const participantId = participants[i]
      const participantData = participants[i + 1]
      try {
        result[participantId] = typeof participantData === "string" ? JSON.parse(participantData) : participantData
      } catch {
        result[participantId] = participantData
      }
    }
    return result
  } catch (error) {
    console.error("[Redis] Participants fetch failed:", error instanceof Error ? error.message : error)
    return {}
  }
}

export interface Session {
  id: string
  name: string
  createdAt: number
  creatorId?: string
  currentIssue: {
    key: string
    summary: string
    description?: string
  } | null
  estimationType: "fibonacci" | "hours"
  votesRevealed: boolean
  jiraContext?: {
    parent: {
      key: string
      summary: string
      description?: string
    }
    subtasks: Array<{
      key: string
      summary: string
      description?: string
      currentOriginalEstimateMinutes?: number
    }>
  }
  activeWorkItemKey?: string
  workItemEstimates?: Record<string, {
    originalEstimateMinutes: number
    computedAt: number
  }>
}

export interface Vote {
  participantId: string
  participantName: string
  value: string
  timestamp: number
}
