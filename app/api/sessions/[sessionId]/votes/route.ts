import { type NextRequest, NextResponse } from "next/server"
import { submitVote, clearVotes, getVotes, getSession } from "@/lib/redis"
import {
  isValidSessionId,
  isValidVoteValue,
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

    const identifier = getRateLimitIdentifier(request, "vote:")
    const rateLimit = await checkRateLimitRedis(identifier, 60, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const vote = await request.json()

    if (!vote.participantId || !vote.participantName || !vote.value) {
      return NextResponse.json({ error: "Invalid vote data" }, { status: 400 })
    }

    const session = await getSession(sessionId)
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    if (!isValidVoteValue(vote.value, session.estimationType)) {
      return NextResponse.json({ error: "Invalid vote value" }, { status: 400 })
    }

    const sanitizedVote = {
      participantId: sanitizeInput(vote.participantId, 50),
      participantName: sanitizeInput(vote.participantName, 50),
      value: vote.value, // Already validated
      timestamp: Date.now(),
    }

    await submitVote(sessionId, sanitizedVote)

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

    const identifier = getRateLimitIdentifier(request, "clear-votes:")
    const rateLimit = await checkRateLimitRedis(identifier, 20, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    await clearVotes(sessionId)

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

    const votes = await getVotes(sessionId)

    return NextResponse.json({ votes })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
