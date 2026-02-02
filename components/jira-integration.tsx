"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ExternalLink, Search, Settings, ListTree, Clock } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { JiraIssue } from "@/components/planning-poker-room"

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

interface JiraIntegrationProps {
  onIssueSelect: (issue: JiraIssue) => void
  onIssueTreeSelect?: (tree: JiraIssueTree) => void
  onSubtaskSelect?: (subtask: JiraSubtask) => void
  onCredentialsSet?: (credentials: { jiraUrl: string; email: string; apiToken: string }) => void
}

export function JiraIntegration({ onIssueSelect, onIssueTreeSelect, onSubtaskSelect, onCredentialsSet }: JiraIntegrationProps) {
  const [jiraUrl, setJiraUrl] = useState("")
  const [apiToken, setApiToken] = useState("")
  const [email, setEmail] = useState("")
  const [issueKey, setIssueKey] = useState("")
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [recentIssues, setRecentIssues] = useState<JiraIssue[]>([])
  const [currentTree, setCurrentTree] = useState<JiraIssueTree | null>(null)

  const handleConnect = () => {
    // Validate inputs
    if (jiraUrl && apiToken && email) {
      setIsConnected(true)
      if (onCredentialsSet) {
        onCredentialsSet({ jiraUrl, email, apiToken })
      }
    }
  }

  const handleFetchIssue = async () => {
    if (!issueKey) return

    setIsLoading(true)
    try {
      // Call API route to fetch Jira issue
      const response = await fetch("/api/jira/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jiraUrl,
          email,
          apiToken,
          issueKey,
        }),
      })

      if (response.ok) {
        const issue = await response.json()
        onIssueSelect(issue)

        // Add to recent issues
        setRecentIssues((prev) => {
          const filtered = prev.filter((i) => i.key !== issue.key)
          return [issue, ...filtered].slice(0, 5)
        })
      }
    } catch (error) {
      console.error("[v0] Error fetching Jira issue:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleFetchIssueTree = async () => {
    if (!issueKey) return

    setIsLoading(true)
    try {
      const response = await fetch("/api/jira/issue-tree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jiraUrl,
          email,
          apiToken,
          issueKey,
        }),
      })

      if (response.ok) {
        const tree = await response.json()
        setCurrentTree(tree)
        if (onIssueTreeSelect) {
          onIssueTreeSelect(tree)
        }
      } else {
        const error = await response.json()
        console.error("[v0] Error fetching issue tree:", error)
        alert(`Error: ${error.error || "Failed to fetch issue tree"}`)
      }
    } catch (error) {
      console.error("[v0] Error fetching issue tree:", error)
      alert("Failed to fetch issue tree")
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubtaskClick = (subtask: JiraSubtask) => {
    if (onSubtaskSelect) {
      onSubtaskSelect(subtask)
    }
  }

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-semibold">Jira Integration</h3>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon">
              <Settings className="h-5 w-5" />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Configure Jira Integration</DialogTitle>
              <DialogDescription>Connect your Jira account to import issues for estimation</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="jira-url">Jira URL</Label>
                <Input
                  id="jira-url"
                  placeholder="https://your-domain.atlassian.net"
                  value={jiraUrl}
                  onChange={(e) => setJiraUrl(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="your-email@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="api-token">API Token</Label>
                <Input
                  id="api-token"
                  type="password"
                  placeholder="Your Jira API token"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Generate an API token from your{" "}
                  <a
                    href="https://id.atlassian.com/manage-profile/security/api-tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Atlassian account settings
                  </a>
                </p>
              </div>
              <Button onClick={handleConnect} className="w-full">
                Connect to Jira
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {isConnected ? (
        <div className="space-y-4">
          <Tabs defaultValue="tree">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="tree">Issue Tree</TabsTrigger>
              <TabsTrigger value="single">Single Issue</TabsTrigger>
            </TabsList>
            
            <TabsContent value="tree" className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Enter parent issue key (e.g., PROJ-123)"
                  value={issueKey}
                  onChange={(e) => setIssueKey(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && handleFetchIssueTree()}
                />
                <Button onClick={handleFetchIssueTree} disabled={isLoading}>
                  <ListTree className="h-4 w-4" />
                </Button>
              </div>

              {currentTree && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg border bg-muted/50">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium text-muted-foreground">Parent Story</span>
                    </div>
                    <div className="font-medium">{currentTree.parent.key}</div>
                    <div className="text-sm text-muted-foreground">{currentTree.parent.summary}</div>
                  </div>

                  {currentTree.subtasks.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        Subtasks ({currentTree.subtasks.length})
                      </p>
                      {currentTree.subtasks.map((subtask) => (
                        <button
                          key={subtask.key}
                          onClick={() => handleSubtaskClick(subtask)}
                          className="w-full text-left p-3 rounded-lg border border-border hover:bg-secondary transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm">{subtask.key}</div>
                              <div className="text-sm text-muted-foreground line-clamp-2">{subtask.summary}</div>
                            </div>
                            {subtask.currentOriginalEstimateMinutes !== undefined && (
                              <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                                <Clock className="h-3 w-3" />
                                {Math.floor(subtask.currentOriginalEstimateMinutes / 60)}h{" "}
                                {subtask.currentOriginalEstimateMinutes % 60}m
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">No subtasks found</p>
                  )}
                </div>
              )}
            </TabsContent>

            <TabsContent value="single" className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="Enter issue key (e.g., PROJ-123)"
                  value={issueKey}
                  onChange={(e) => setIssueKey(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && handleFetchIssue()}
                />
                <Button onClick={handleFetchIssue} disabled={isLoading}>
                  <Search className="h-4 w-4" />
                </Button>
              </div>

              {recentIssues.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">Recent Issues</p>
                  {recentIssues.map((issue) => (
                    <button
                      key={issue.key}
                      onClick={() => onIssueSelect(issue)}
                      className="w-full text-left p-3 rounded-lg border border-border hover:bg-secondary transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-medium text-sm">{issue.key}</div>
                          <div className="text-sm text-muted-foreground line-clamp-1">{issue.summary}</div>
                        </div>
                        <ExternalLink className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      ) : (
        <div className="text-center py-8">
          <p className="text-sm text-muted-foreground mb-4">Connect your Jira account to import issues</p>
          <Dialog>
            <DialogTrigger asChild>
              <Button>Configure Jira</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Configure Jira Integration</DialogTitle>
                <DialogDescription>Connect your Jira account to import issues for estimation</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="jira-url-2">Jira URL</Label>
                  <Input
                    id="jira-url-2"
                    placeholder="https://your-domain.atlassian.net"
                    value={jiraUrl}
                    onChange={(e) => setJiraUrl(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email-2">Email</Label>
                  <Input
                    id="email-2"
                    type="email"
                    placeholder="your-email@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="api-token-2">API Token</Label>
                  <Input
                    id="api-token-2"
                    type="password"
                    placeholder="Your Jira API token"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Generate an API token from your{" "}
                    <a
                      href="https://id.atlassian.com/manage-profile/security/api-tokens"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      Atlassian account settings
                    </a>
                  </p>
                </div>
                <Button onClick={handleConnect} className="w-full">
                  Connect to Jira
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </Card>
  )
}
