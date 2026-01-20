import { NextResponse } from "next/server"

export async function GET() {
  // SECURITY: Only available in development for debugging purposes
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }

  // Only show in development or for debugging
  const redisVars = Object.keys(process.env).filter(
    (k) => k.toLowerCase().includes("upstash") || k.toLowerCase().includes("kv") || k.toLowerCase().includes("redis"),
  )

  // Check each potential env var (show if exists, not the value for security)
  const envCheck = {
    KV_REST_API_URL: !!process.env.KV_REST_API_URL,
    KV_REST_API_TOKEN: !!process.env.KV_REST_API_TOKEN,
    UPSTASH_REDIS_REST_URL: !!process.env.KV_REST_API_URL,
    UPSTASH_REDIS_REST_TOKEN: !!process.env.KV_REST_API_TOKEN,
    "UPSTASH-KV_KV_REST_API_URL": !!process.env["UPSTASH-KV_KV_REST_API_URL"],
    "UPSTASH-KV_KV_REST_API_TOKEN": !!process.env["UPSTASH-KV_KV_REST_API_TOKEN"],
    UPSTASH_KV_REST_API_URL: !!process.env.UPSTASH_KV_REST_API_URL,
    UPSTASH_KV_REST_API_TOKEN: !!process.env.UPSTASH_KV_REST_API_TOKEN,
  }

  return NextResponse.json({
    availableRedisVars: redisVars,
    envCheck,
  })
}
