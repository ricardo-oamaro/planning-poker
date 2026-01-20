import { nanoid } from "nanoid"
import validator from "validator"

export function generateSecureSessionId(): string {
  return `session:${nanoid(21)}`
}

export function generateParticipantId(): string {
  return `user:${nanoid(16)}`
}

/**
 * Sanitize user input to prevent XSS and injection attacks
 * @param input - The input string to sanitize
 * @param maxLength - Maximum length of the sanitized string (default: 500)
 * @returns Sanitized string safe for storage and display
 */
export function sanitizeInput(input: string, maxLength = 500): string {
  if (typeof input !== "string") return ""

  // First trim and limit length
  let sanitized = input.trim().slice(0, maxLength)

  // Escape HTML entities to prevent XSS
  sanitized = validator.escape(sanitized)

  // Remove dangerous protocols (javascript:, data:, vbscript:, etc.)
  sanitized = sanitized
    .replace(/javascript:/gi, "")
    .replace(/data:/gi, "")
    .replace(/vbscript:/gi, "")
    .replace(/on\w+=/gi, "") // Remove event handlers like onclick=, onload=

  return sanitized
}

export function isValidSessionId(sessionId: string): boolean {
  if (typeof sessionId !== "string") return false
  // Must start with "session:" and have a valid nanoid (21 chars) or old format (timestamp)
  return /^session:[a-zA-Z0-9_-]{10,25}$/.test(sessionId)
}

export function isValidParticipantName(name: string): boolean {
  if (typeof name !== "string") return false
  const trimmed = name.trim()
  return trimmed.length >= 1 && trimmed.length <= 50
}

export function isValidVoteValue(value: string, estimationType: "fibonacci" | "hours"): boolean {
  const fibonacciValues = ["0", "1", "2", "3", "5", "8", "13", "21", "34", "55", "89", "?", "☕"]
  const hourValues = ["0.5", "1", "2", "3", "4", "5", "6", "8", "12", "16", "24", "32", "40", "?", "☕"]

  const validValues = estimationType === "fibonacci" ? fibonacciValues : hourValues
  return validValues.includes(value)
}

const rateLimitMap = new Map<string, { count: number; resetTime: number }>()

export function checkRateLimit(
  identifier: string,
  maxRequests = 60,
  windowMs = 60000,
): { allowed: boolean; remaining: number } {
  const now = Date.now()
  const record = rateLimitMap.get(identifier)

  if (!record || now > record.resetTime) {
    rateLimitMap.set(identifier, { count: 1, resetTime: now + windowMs })
    return { allowed: true, remaining: maxRequests - 1 }
  }

  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0 }
  }

  record.count++
  return { allowed: true, remaining: maxRequests - record.count }
}

export function sanitizeErrorForClient(error: unknown): string {
  // Don't expose internal error details to clients
  if (error instanceof Error) {
    // Log the full error server-side
    console.error("[Security] Internal error:", error.message)
  }
  return "An error occurred. Please try again."
}

/**
 * Validate if a URL is a valid Jira/Atlassian URL
 * @param url - The URL to validate
 * @returns true if valid Jira URL, false otherwise
 */
export function isValidJiraUrl(url: string): boolean {
  if (typeof url !== "string") return false
  
  // Use validator for URL validation
  if (!validator.isURL(url, { protocols: ["https"], require_protocol: true })) {
    return false
  }
  
  try {
    const parsed = new URL(url)
    return parsed.hostname.endsWith("atlassian.net")
  } catch {
    return false
  }
}

/**
 * Validate if an email is in valid format
 * @param email - The email to validate
 * @returns true if valid email, false otherwise
 */
export function isValidEmail(email: string): boolean {
  if (typeof email !== "string") return false
  return validator.isEmail(email)
}
