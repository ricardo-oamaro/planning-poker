import { type NextRequest, NextResponse } from "next/server"
import { sanitizeInput, isValidJiraUrl, isValidEmail, sanitizeErrorForClient } from "@/lib/security"
import { checkRateLimitRedis } from "@/lib/rate-limit-redis"
import { getRateLimitIdentifier } from "@/lib/get-client-ip"

interface JiraSubtask {
  key: string
  summary: string
  description?: string
  currentOriginalEstimateMinutes?: number
}

interface JiraIssueTree {
  parent: {
    key: string
    summary: string
    description?: string
  }
  subtasks: JiraSubtask[]
}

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

    // Fetch parent issue with subtasks field
    const parentResponse = await fetch(
      `${jiraUrl}/rest/api/3/issue/${sanitizedIssueKey}?fields=summary,description,subtasks`,
      {
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: "application/json",
        },
      }
    )

    if (!parentResponse.ok) {
      if (parentResponse.status === 401) {
        return NextResponse.json({ error: "Invalid Jira credentials" }, { status: 401 })
      }
      if (parentResponse.status === 404) {
        return NextResponse.json({ error: "Issue not found" }, { status: 404 })
      }
      return NextResponse.json({ error: "Failed to fetch issue from Jira" }, { status: 502 })
    }

    const parentData = await parentResponse.json()

    // Extract parent info
    const parent = {
      key: sanitizeInput(parentData.key || "", 20),
      summary: sanitizeInput(parentData.fields?.summary || "", 500),
      description: sanitizeInput(
        parentData.fields?.description?.content?.[0]?.content?.[0]?.text || "",
        2000
      ),
    }

    // Get subtask keys from parent
    const subtaskKeys = parentData.fields?.subtasks || []
    
    let subtasks: JiraSubtask[] = []

    // If there are subtasks, fetch their details including time tracking
    if (subtaskKeys.length > 0) {
      const subtaskKeysStr = subtaskKeys.map((st: any) => st.key).join(",")
      
      // Use JQL search to get subtask details with time tracking
      const searchResponse = await fetch(
        `${jiraUrl}/rest/api/3/search?jql=parent=${sanitizedIssueKey}&fields=summary,description,timetracking`,
        {
          headers: {
            Authorization: `Basic ${auth}`,
            Accept: "application/json",
          },
        }
      )

      if (searchResponse.ok) {
        const searchData = await searchResponse.json()
        subtasks = (searchData.issues || []).map((issue: any) => {
          const subtask: JiraSubtask = {
            key: sanitizeInput(issue.key || "", 20),
            summary: sanitizeInput(issue.fields?.summary || "", 500),
            description: sanitizeInput(
              issue.fields?.description?.content?.[0]?.content?.[0]?.text || "",
              2000
            ),
          }

          // Convert originalEstimateSeconds to minutes
          const originalEstimateSeconds = issue.fields?.timetracking?.originalEstimateSeconds
          if (originalEstimateSeconds && typeof originalEstimateSeconds === "number") {
            subtask.currentOriginalEstimateMinutes = Math.round(originalEstimateSeconds / 60)
          }

          return subtask
        })
      }
    }

    const result: JiraIssueTree = {
      parent,
      subtasks,
    }

    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json({ error: sanitizeErrorForClient(error) }, { status: 500 })
  }
}
