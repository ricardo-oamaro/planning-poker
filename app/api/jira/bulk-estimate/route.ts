import { type NextRequest, NextResponse } from "next/server"
import { sanitizeInput, isValidJiraUrl, isValidEmail, sanitizeErrorForClient } from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"
import { formatJiraOriginalEstimate } from "@/lib/jira"

interface EstimateUpdate {
  issueKey: string
  originalEstimateMinutes: number
}

interface BulkEstimateResult {
  updated: string[]
  failed: Array<{ issueKey: string; error: string }>
}

export async function POST(request: NextRequest) {
  try {
    const identifier = getRateLimitIdentifier(request, "jira-bulk-api:")
    const rateLimit = await checkRateLimitRedis(identifier, 10, 60000) // 10 requests per minute (more restrictive)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const { jiraUrl, email, apiToken, updates } = await request.json()

    if (!jiraUrl || !email || !apiToken || !updates) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (!isValidJiraUrl(jiraUrl)) {
      return NextResponse.json({ error: "Invalid Jira URL. Must be a valid Atlassian URL." }, { status: 400 })
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
    }

    if (!Array.isArray(updates)) {
      return NextResponse.json({ error: "Updates must be an array" }, { status: 400 })
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "Updates array cannot be empty" }, { status: 400 })
    }

    if (updates.length > 50) {
      return NextResponse.json({ error: "Cannot update more than 50 issues at once" }, { status: 400 })
    }

    // Validate each update
    const issueKeyRegex = /^[A-Z][A-Z0-9]+-\d+$/
    for (const update of updates) {
      if (!update.issueKey || !issueKeyRegex.test(update.issueKey)) {
        return NextResponse.json(
          { error: `Invalid issue key format: ${update.issueKey}` },
          { status: 400 }
        )
      }

      if (
        typeof update.originalEstimateMinutes !== "number" ||
        update.originalEstimateMinutes <= 0 ||
        !Number.isFinite(update.originalEstimateMinutes)
      ) {
        return NextResponse.json(
          { error: `Invalid minutes for ${update.issueKey}: must be a positive number` },
          { status: 400 }
        )
      }
    }

    // Create Basic Auth token
    const auth = Buffer.from(`${email}:${apiToken}`).toString("base64")

    const result: BulkEstimateResult = {
      updated: [],
      failed: [],
    }

    // Process each update
    for (const update of updates) {
      const sanitizedKey = sanitizeInput(update.issueKey, 20).toUpperCase()
      const estimateString = formatJiraOriginalEstimate(update.originalEstimateMinutes)

      try {
        const response = await fetch(`${jiraUrl}/rest/api/3/issue/${sanitizedKey}`, {
          method: "PUT",
          headers: {
            Authorization: `Basic ${auth}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fields: {
              timetracking: {
                originalEstimate: estimateString,
              },
            },
          }),
        })

        if (response.ok) {
          result.updated.push(sanitizedKey)
        } else {
          let errorMessage = `HTTP ${response.status}`
          try {
            const errorData = await response.json()
            errorMessage = errorData.errorMessages?.[0] || errorData.errors || errorMessage
          } catch {
            // Keep default error message
          }
          result.failed.push({ issueKey: sanitizedKey, error: errorMessage })
        }
      } catch (error) {
        result.failed.push({
          issueKey: sanitizedKey,
          error: error instanceof Error ? error.message : "Unknown error",
        })
      }
    }

    // Return 200 even if some failed (partial success)
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
