import { type NextRequest } from "next/server"

/**
 * Safely extract client IP address from request
 * 
 * SECURITY NOTE: x-forwarded-for header can be spoofed by clients.
 * This implementation trusts x-forwarded-for only when running on Vercel
 * (where it's set by their edge network and not by the client).
 * 
 * For other platforms, you should:
 * 1. Configure your reverse proxy/load balancer to set x-forwarded-for
 * 2. Validate that the request comes through your trusted proxy
 * 3. Consider using other headers like CF-Connecting-IP (Cloudflare) or X-Real-IP
 * 
 * @param request - Next.js request object
 * @returns Client IP address or "unknown" if cannot be determined safely
 */
export function getClientIp(request: NextRequest): string {
  // On Vercel, x-forwarded-for is set by their edge network and can be trusted
  const isVercel = process.env.VERCEL === "1" || process.env.VERCEL_ENV !== undefined

  if (isVercel) {
    // On Vercel, get the first IP from x-forwarded-for (the client's actual IP)
    const forwardedFor = request.headers.get("x-forwarded-for")
    if (forwardedFor) {
      // x-forwarded-for can contain multiple IPs: "client, proxy1, proxy2"
      // The first one is the original client IP
      const ips = forwardedFor.split(",").map((ip) => ip.trim())
      if (ips[0]) {
        return ips[0]
      }
    }
  }

  // Fallback: try other common headers (be cautious, these can also be spoofed)
  // Only use if you trust your infrastructure to set these correctly
  const realIp = request.headers.get("x-real-ip")
  if (realIp) {
    return realIp
  }

  // Cloudflare sets CF-Connecting-IP
  const cfConnectingIp = request.headers.get("cf-connecting-ip")
  if (cfConnectingIp) {
    return cfConnectingIp
  }

  // If request.ip is available (some platforms provide it)
  // @ts-ignore - ip might not be in types but exists in some runtimes
  if (request.ip) {
    // @ts-ignore
    return request.ip
  }

  // Could not determine IP safely
  // For development, you might want to return localhost, but for production
  // it's better to return "unknown" and handle rate limiting by other means
  return "unknown"
}

/**
 * Get a rate limit identifier that's more resilient to IP spoofing
 * Combines IP with user agent for better tracking
 * 
 * @param request - Next.js request object
 * @param prefix - Optional prefix for the identifier (e.g., "api:endpoint:")
 * @returns Rate limit identifier string
 */
export function getRateLimitIdentifier(request: NextRequest, prefix = ""): string {
  const ip = getClientIp(request)
  const userAgent = request.headers.get("user-agent") || "unknown"
  
  // Simple hash of user agent to avoid extremely long identifiers
  const userAgentHash = simpleHash(userAgent)
  
  return `${prefix}${ip}:${userAgentHash}`
}

/**
 * Simple string hash function for creating shorter identifiers
 * Not cryptographically secure, just for creating shorter keys
 */
function simpleHash(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36)
}
