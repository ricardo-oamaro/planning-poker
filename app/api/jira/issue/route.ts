import { type NextRequest, NextResponse } from "next/server"
import { sanitizeInput, isValidJiraUrl, isValidEmail, sanitizeErrorForClient } from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"

export async function POST(request: NextRequest) {
  try {
    const identifier = getRateLimitIdentifier(request, "jira-api:")
    const rateLimit = await checkRateLimitRedis(identifier, 30, 60000)

    if (!rateLimit.allowed) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }

    const { jiraUrl, email, apiToken, issueKey } = await request.json()

    if (!jiraUrl || !email || !apiToken || !issueKey) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (!isValidJiraUrl(jiraUrl)) {
      return NextResponse.json({ error: "Invalid Jira URL. Must be a valid Atlassian URL." }, { status: 400 })
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
    }

    const issueKeyRegex = /^[A-Z][A-Z0-9]+-\d+$/
    const sanitizedIssueKey = sanitizeInput(issueKey, 20).toUpperCase()
    if (!issueKeyRegex.test(sanitizedIssueKey)) {
      return NextResponse.json({ error: "Invalid issue key format" }, { status: 400 })
    }

    // Create Basic Auth token
    const auth = Buffer.from(`${email}:${apiToken}`).toString("base64")

    // Fetch issue from Jira API
    const response = await fetch(`${jiraUrl}/rest/api/3/issue/${sanitizedIssueKey}`, {
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
      },
    })

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Invalid Jira credentials" }, { status: 401 })
      }
      if (response.status === 404) {
        return NextResponse.json({ error: "Issue not found" }, { status: 404 })
      }
      return NextResponse.json({ error: "Failed to fetch issue from Jira" }, { status: 502 })
    }

    const data = await response.json()

    const issue = {
      key: sanitizeInput(data.key || "", 20),
      summary: sanitizeInput(data.fields?.summary || "", 500),
      description: sanitizeInput(data.fields?.description?.content?.[0]?.content?.[0]?.text || "", 2000),
      estimate: data.fields?.customfield_10016 || data.fields?.timeoriginalestimate || undefined,
    }

    return NextResponse.json(issue)
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
