import { type NextRequest, NextResponse } from "next/server"
import { addParticipant, getParticipants, redisCommand } from "@/lib/redis"
import {
  isValidSessionId,
  isValidParticipantName,
  sanitizeInput,
  sanitizeErrorForClient,
} from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"

export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params

    if (!isValidSessionId(sessionId)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 })
    }

    const identifier = getRateLimitIdentifier(request, "join-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 10, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const { participantId, name, isObserver } = await request.json()

    if (!participantId || !name) {
      return NextResponse.json({ error: "Invalid participant data" }, { status: 400 })
    }

    const sanitizedName = sanitizeInput(name, 50)
    if (!isValidParticipantName(sanitizedName)) {
      return NextResponse.json({ error: "Invalid participant name" }, { status: 400 })
    }

    const sanitizedParticipantId = sanitizeInput(participantId, 50)

    // Remove duplicate participants with the same name before adding
    const participants = await getParticipants(sessionId)
    
    for (const [oldId, data] of Object.entries(participants)) {
      const oldName = typeof data === 'string' ? data : data.name
      if (oldName === sanitizedName && oldId !== sanitizedParticipantId) {
        // Remove duplicate participant (same name, different ID)
        await redisCommand(["HDEL", `${sessionId}:participants`, oldId])
        // Also remove their vote if any
        await redisCommand(["HDEL", `${sessionId}:votes`, oldId])
        console.log(`[Participants] Removed duplicate: ${oldId} (${oldName})`)
      }
    }

    await addParticipant(sessionId, sanitizedParticipantId, sanitizedName, Boolean(isObserver))

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params

    if (!isValidSessionId(sessionId)) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 })
    }

    const participants = await getParticipants(sessionId)

    return NextResponse.json({ participants })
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

    const identifier = getRateLimitIdentifier(request, "leave-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 20, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const { participantId } = await request.json()

    if (!participantId) {
      return NextResponse.json({ error: "Participant ID is required" }, { status: 400 })
    }

    const sanitizedParticipantId = sanitizeInput(participantId, 50)

    // Remove participant from Redis
    await redisCommand(["HDEL", `${sessionId}:participants`, sanitizedParticipantId])
    
    // Also remove their votes
    await redisCommand(["HDEL", `${sessionId}:votes`, sanitizedParticipantId])

    console.log(`[Participants] Removed participant: ${sanitizedParticipantId} from session: ${sessionId}`)

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
