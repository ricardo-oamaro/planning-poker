import { type NextRequest, NextResponse } from "next/server"
import { createSession } from "@/lib/redis"
import { sanitizeInput, sanitizeErrorForClient } from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"

export async function POST(request: NextRequest) {
  try {
    const identifier = getRateLimitIdentifier(request, "create-session:")
    const rateLimit = await checkRateLimitRedis(identifier, 10, 60000) // 10 sessions per minute

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 })
    }

    const body = await request.json()

    if (!body.name || typeof body.name !== "string") {
      return NextResponse.json({ error: "Session name is required" }, { status: 400 })
    }

    const sanitizedName = sanitizeInput(body.name, 100)
    if (sanitizedName.length < 1) {
      return NextResponse.json({ error: "Invalid session name" }, { status: 400 })
    }

    const creatorId = body.creatorId ? sanitizeInput(body.creatorId, 50) : undefined

    const session = await createSession(sanitizedName, creatorId)

    return NextResponse.json({ session })
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
