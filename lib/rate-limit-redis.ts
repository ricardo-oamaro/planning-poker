import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

// Initialize Redis client for rate limiting
let redis: Redis | null = null
let ratelimiters: Map<string, Ratelimit> = new Map()

try {
  // Try to initialize Redis with environment variables
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

  if (url && token) {
    redis = new Redis({ url, token })
  }
} catch (error) {
  console.warn("[RateLimit] Redis not configured, falling back to in-memory rate limiting")
}

/**
 * Check rate limit using distributed Redis-based limiter (recommended for production)
 * Falls back to in-memory rate limiting if Redis is not available (development only)
 * 
 * @param identifier - Unique identifier for the rate limit (e.g., "api:user123" or "api:192.168.1.1")
 * @param maxRequests - Maximum number of requests allowed in the time window
 * @param windowMs - Time window in milliseconds
 * @returns Object with allowed status and remaining requests
 */
export async function checkRateLimitRedis(
  identifier: string,
  maxRequests = 60,
  windowMs = 60000,
): Promise<{ allowed: boolean; remaining: number; limit: number; reset: number }> {
  // If Redis is not available, use in-memory fallback (only for development)
  if (!redis) {
    return checkRateLimitMemory(identifier, maxRequests, windowMs)
  }

  try {
    // Create or get rate limiter for this configuration
    const limiterKey = `${maxRequests}:${windowMs}`
    let limiter = ratelimiters.get(limiterKey)

    if (!limiter) {
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(maxRequests, `${windowMs / 1000} s`),
        analytics: false, // Disable analytics for better performance
      })
      ratelimiters.set(limiterKey, limiter)
    }

    const { success, limit, remaining, reset } = await limiter.limit(identifier)

    return {
      allowed: success,
      remaining,
      limit,
      reset,
    }
  } catch (error) {
    console.error("[RateLimit] Redis error, falling back to in-memory:", error)
    return checkRateLimitMemory(identifier, maxRequests, windowMs)
  }
}

// In-memory fallback for development (NOT suitable for production with multiple instances)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()

function checkRateLimitMemory(
  identifier: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; remaining: number; limit: number; reset: number } {
  const now = Date.now()
  const record = rateLimitMap.get(identifier)

  if (!record || now > record.resetTime) {
    const resetTime = now + windowMs
    rateLimitMap.set(identifier, { count: 1, resetTime })
    return {
      allowed: true,
      remaining: maxRequests - 1,
      limit: maxRequests,
      reset: resetTime,
    }
  }

  if (record.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      limit: maxRequests,
      reset: record.resetTime,
    }
  }

  record.count++
  return {
    allowed: true,
    remaining: maxRequests - record.count,
    limit: maxRequests,
    reset: record.resetTime,
  }
}

// Clean up old entries from in-memory map periodically (only relevant for fallback)
if (typeof setInterval !== "undefined") {
  setInterval(
    () => {
      const now = Date.now()
      for (const [key, value] of rateLimitMap.entries()) {
        if (now > value.resetTime) {
          rateLimitMap.delete(key)
        }
      }
    },
    5 * 60 * 1000,
  ) // Clean up every 5 minutes
}
