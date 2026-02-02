import { type NextRequest, NextResponse } from "next/server"
import { getSession, updateSession, getVotes, getParticipants, redisCommand } from "@/lib/redis"
import { isValidSessionId, sanitizeInput, sanitizeErrorForClient } from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"

export async function GET(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params

    if (!isValidSessionId(sessionId)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 })
    }

    const identifier = getRateLimitIdentifier(request, "get-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 120, 60000) // 120 requests per minute

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const session = await getSession(sessionId)

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    const votes = await getVotes(sessionId)
    const participants = await getParticipants(sessionId)

    return NextResponse.json({ session, votes, participants })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params

    if (!isValidSessionId(sessionId)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 })
    }

    const identifier = getRateLimitIdentifier(request, "update-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 30, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const updates = await request.json()

    // Verificar permissão para atualizar campos protegidos (creator-only)
    const creatorOnlyFields = ['currentIssue', 'jiraContext', 'activeWorkItemKey', 'workItemEstimates']
    const hasCreatorOnlyUpdate = creatorOnlyFields.some(field => updates[field] !== undefined)
    
    if (hasCreatorOnlyUpdate) {
      const session = await getSession(sessionId)
      const requestParticipantId = updates.participantId ? sanitizeInput(updates.participantId, 50) : undefined
      
      if (session?.creatorId && session.creatorId !== requestParticipantId) {
        return NextResponse.json(
          { error: "Only the session creator can update this field" }, 
          { status: 403 }
        )
      }
    }

    const sanitizedUpdates: Record<string, unknown> = {}

    if (updates.currentIssue !== undefined) {
      if (updates.currentIssue === null) {
        sanitizedUpdates.currentIssue = null
      } else if (typeof updates.currentIssue === "object") {
        sanitizedUpdates.currentIssue = {
          key: sanitizeInput(updates.currentIssue.key || "", 50),
          summary: sanitizeInput(updates.currentIssue.summary || "", 500),
          description: sanitizeInput(updates.currentIssue.description || "", 2000),
        }
      }
    }

    if (updates.estimationType !== undefined) {
      if (updates.estimationType === "fibonacci" || updates.estimationType === "hours") {
        sanitizedUpdates.estimationType = updates.estimationType
      }
    }

    if (updates.votesRevealed !== undefined) {
      sanitizedUpdates.votesRevealed = Boolean(updates.votesRevealed)
    }

    if (updates.jiraContext !== undefined) {
      if (updates.jiraContext === null) {
        sanitizedUpdates.jiraContext = null
      } else if (typeof updates.jiraContext === "object") {
        sanitizedUpdates.jiraContext = {
          parent: {
            key: sanitizeInput(updates.jiraContext.parent?.key || "", 50),
            summary: sanitizeInput(updates.jiraContext.parent?.summary || "", 500),
            description: sanitizeInput(updates.jiraContext.parent?.description || "", 2000),
          },
          subtasks: Array.isArray(updates.jiraContext.subtasks)
            ? updates.jiraContext.subtasks.map((st: any) => ({
                key: sanitizeInput(st.key || "", 50),
                summary: sanitizeInput(st.summary || "", 500),
                description: sanitizeInput(st.description || "", 2000),
                currentOriginalEstimateMinutes:
                  typeof st.currentOriginalEstimateMinutes === "number"
                    ? st.currentOriginalEstimateMinutes
                    : undefined,
              }))
            : [],
        }
      }
    }

    if (updates.activeWorkItemKey !== undefined) {
      if (updates.activeWorkItemKey === null) {
        sanitizedUpdates.activeWorkItemKey = null
      } else if (typeof updates.activeWorkItemKey === "string") {
        sanitizedUpdates.activeWorkItemKey = sanitizeInput(updates.activeWorkItemKey, 50)
      }
    }

    if (updates.workItemEstimates !== undefined) {
      if (updates.workItemEstimates === null) {
        sanitizedUpdates.workItemEstimates = null
      } else if (typeof updates.workItemEstimates === "object") {
        const sanitizedEstimates: Record<string, { originalEstimateMinutes: number; computedAt: number }> = {}
        for (const [key, value] of Object.entries(updates.workItemEstimates)) {
          if (
            value &&
            typeof value === "object" &&
            typeof (value as any).originalEstimateMinutes === "number" &&
            typeof (value as any).computedAt === "number"
          ) {
            sanitizedEstimates[sanitizeInput(key, 50)] = {
              originalEstimateMinutes: (value as any).originalEstimateMinutes,
              computedAt: (value as any).computedAt,
            }
          }
        }
        sanitizedUpdates.workItemEstimates = sanitizedEstimates
      }
    }

    await updateSession(sessionId, sanitizedUpdates)

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params
    
    if (!isValidSessionId(sessionId)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 })
    }

    const identifier = getRateLimitIdentifier(request, "delete-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 10, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const { participantId } = await request.json()

    if (!participantId) {
      return NextResponse.json({ error: "Participant ID is required" }, { status: 400 })
    }

    // Verify that only the creator can delete the session
    const session = await getSession(sessionId)
    
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    if (session.creatorId && session.creatorId !== sanitizeInput(participantId, 50)) {
      return NextResponse.json({ error: "Only the session creator can delete the session" }, { status: 403 })
    }

    // Delete all session data from Redis
    await redisCommand(["DEL", sessionId]) // Session data
    await redisCommand(["DEL", `${sessionId}:participants`]) // Participants
    await redisCommand(["DEL", `${sessionId}:votes`]) // Votes

    console.log(`[Sessions] Deleted session: ${sessionId} by creator: ${participantId}`)

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
