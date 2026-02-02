"use client"

import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { EstimationCards } from "@/components/estimation-cards"
import { ParticipantsList } from "@/components/participants-list"
import { JiraIntegration } from "@/components/jira-integration"
import { SessionControls } from "@/components/session-controls"
import { SessionHeader } from "@/components/session-header"
import { CurrentIssueInput } from "@/components/current-issue-input"
import { CurrentIssueDisplay } from "@/components/current-issue-display"
import { Users, BarChart3, Upload, Save } from "lucide-react"
import { useSession } from "@/hooks/use-session"
import { computeRecommendedMinutes, formatJiraOriginalEstimate } from "@/lib/jira"

export type EstimationType = "fibonacci" | "hours"

export interface Participant {
  id: string
  name: string
  vote: string | null
  hasVoted: boolean
  isObserver?: boolean
}

export interface JiraIssue {
  key: string
  summary: string
  description?: string
  estimate?: string
}

export interface JiraSubtask {
  key: string
  summary: string
  description?: string
  currentOriginalEstimateMinutes?: number
}

export interface JiraIssueTree {
  parent: {
    key: string
    summary: string
    description?: string
  }
  subtasks: JiraSubtask[]
}

interface PlanningPokerRoomProps {
  sessionId: string
  participantId: string
  participantName: string
  isObserver?: boolean
  isCreator?: boolean
  onLeaveSession?: () => void
}

export function PlanningPokerRoom({
  sessionId,
  participantId,
  participantName,
  isObserver = false,
  isCreator = false,
  onLeaveSession,
}: PlanningPokerRoomProps) {
  const {
    session,
    votes,
    participants: participantsMap,
    isError,
    submitVote,
    revealVotes,
    resetVotes,
    updateSession,
    joinSession,
  } = useSession(sessionId)

  const [selectedCard, setSelectedCard] = useState<string | null>(null)
  const [jiraCredentials, setJiraCredentials] = useState<{
    jiraUrl: string
    email: string
    apiToken: string
  } | null>(null)
  const [isApplyingEstimates, setIsApplyingEstimates] = useState(false)

  useEffect(() => {
    console.log("[v0] Joining session as:", { participantId, participantName, isObserver })
    joinSession(participantId, participantName, isObserver)
  }, [joinSession, participantId, participantName, isObserver])

  const participants = Object.entries(participantsMap).map(([id, data]) => {
    const vote = votes.find((v) => v.participantId === id)
    const name = typeof data === "string" ? data : (data as { name: string; isObserver: boolean }).name
    const observer = typeof data === "object" && data !== null && (data as { name: string; isObserver: boolean }).isObserver
    return {
      id,
      name,
      vote: vote?.value || null,
      hasVoted: !!vote,
      isObserver: observer,
    }
  })

  useEffect(() => {
    const myVote = votes.find((v) => v.participantId === participantId)
    setSelectedCard(myVote?.value || null)
  }, [votes, participantId])

  useEffect(() => {
    // If session is deleted (404 error), automatically leave
    if (isError) {
      console.log("[v0] Session error detected - likely deleted by creator")
      console.log("[v0] Error details:", isError)
      console.log("[v0] Auto-leaving session...")
      console.log("[v0] onLeaveSession available?", !!onLeaveSession)
      
      // Trigger leave session callback
      if (onLeaveSession) {
        console.log("[v0] Calling onLeaveSession()...")
        onLeaveSession()
        console.log("[v0] onLeaveSession() called successfully")
      } else {
        console.error("[v0] onLeaveSession is not defined!")
      }
    }
  }, [isError, onLeaveSession])

  const handleCardSelect = async (value: string) => {
    if (isObserver) {
      console.log("[v0] Observer cannot vote")
      return
    }
    console.log("[v0] Card selected:", value)
    setSelectedCard(value)
    await submitVote(participantId, participantName, value)
  }

  const handleRevealVotes = async () => {
    console.log("[v0] Revealing votes")
    await revealVotes()
  }

  const handleReset = async () => {
    console.log("[v0] Resetting votes and issue")
    
    // First clear votes and issue from backend
    await resetVotes()
    await handleIssueUpdate(null)
    
    // Then clear local state (to avoid useEffect race condition)
    setSelectedCard(null)
  }

  const handleIssueSelect = async (issue: JiraIssue) => {
    console.log("[v0] Issue selected from Jira:", issue)
    await updateSession({ currentIssue: issue, participantId })
    await resetVotes()
  }

  const handleIssueTreeSelect = async (tree: JiraIssueTree) => {
    console.log("[v0] Issue tree selected:", tree)
    await updateSession({
      jiraContext: tree,
      participantId,
    })
  }

  const handleSubtaskSelect = async (subtask: JiraSubtask) => {
    console.log("[v0] Subtask selected:", subtask)
    await updateSession({
      currentIssue: {
        key: subtask.key,
        summary: subtask.summary,
        description: subtask.description,
      },
      activeWorkItemKey: subtask.key,
      participantId,
    })
    await resetVotes()
  }

  const handleSaveEstimate = async () => {
    if (!session || !session.activeWorkItemKey) return

    const recommendedMinutes = computeRecommendedMinutes(votes)
    if (recommendedMinutes === null) {
      alert("No valid numeric votes to compute estimate")
      return
    }

    const updatedEstimates = {
      ...session.workItemEstimates,
      [session.activeWorkItemKey]: {
        originalEstimateMinutes: recommendedMinutes,
        computedAt: Date.now(),
      },
    }

    await updateSession({
      workItemEstimates: updatedEstimates,
      participantId,
    })

    console.log("[v0] Saved estimate:", {
      key: session.activeWorkItemKey,
      minutes: recommendedMinutes,
    })
  }

  const handleApplyToJira = async () => {
    if (!session || !session.workItemEstimates || Object.keys(session.workItemEstimates).length === 0) {
      alert("No estimates to apply")
      return
    }

    if (!jiraCredentials) {
      alert("Jira credentials are required. Please configure Jira integration first.")
      return
    }

    const updates = Object.entries(session.workItemEstimates).map(([issueKey, estimate]) => ({
      issueKey,
      originalEstimateMinutes: estimate.originalEstimateMinutes,
    }))

    setIsApplyingEstimates(true)
    try {
      const response = await fetch("/api/jira/bulk-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...jiraCredentials,
          updates,
        }),
      })

      if (response.ok) {
        const result = await response.json()
        const message = `Applied ${result.updated.length} estimates to Jira.${
          result.failed.length > 0 ? `\n\nFailed: ${result.failed.map((f: any) => f.issueKey).join(", ")}` : ""
        }`
        alert(message)
      } else {
        const error = await response.json()
        alert(`Error: ${error.error || "Failed to apply estimates"}`)
      }
    } catch (error) {
      console.error("[v0] Error applying estimates:", error)
      alert("Failed to apply estimates to Jira")
    } finally {
      setIsApplyingEstimates(false)
    }
  }

  const handleIssueUpdate = async (issue: { key: string; summary: string; description?: string } | null) => {
    console.log("[v0] Issue updated:", issue)
    await updateSession({ currentIssue: issue, participantId })
    if (issue) {
      await resetVotes()
    }
  }

  const handleEstimationTypeChange = async (type: "fibonacci" | "hours") => {
    console.log("[v0] Estimation type changed to:", type)
    await updateSession({ estimationType: type })
  }

  if (!session) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        <div className="text-center">
          <p className="text-muted-foreground">Loading session...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
          <SessionHeader sessionId={sessionId} sessionName={session.name} onLeaveSession={onLeaveSession} />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Current Issue */}
          {isCreator ? (
            <CurrentIssueInput currentIssue={session.currentIssue} onIssueUpdate={handleIssueUpdate} />
          ) : (
            <CurrentIssueDisplay currentIssue={session.currentIssue} />
          )}

          {/* Estimation Type Selector */}
          {!isObserver && (
            <Card className="p-6">
              {!session.currentIssue && (
                <div className="mb-4 p-3 bg-muted rounded-lg text-sm text-muted-foreground text-center">
                  ℹ️ Define an issue first before voting
                </div>
              )}
              <Tabs
                value={session.estimationType}
                onValueChange={(value) => handleEstimationTypeChange(value as "fibonacci" | "hours")}
              >
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="fibonacci">Fibonacci</TabsTrigger>
                  <TabsTrigger value="hours">Hours</TabsTrigger>
                </TabsList>

                <TabsContent value="fibonacci" className="mt-0">
                  <EstimationCards
                    type="fibonacci"
                    selectedCard={selectedCard}
                    onCardSelect={handleCardSelect}
                    disabled={session.votesRevealed || !session.currentIssue}
                  />
                </TabsContent>

                <TabsContent value="hours" className="mt-0">
                  <EstimationCards
                    type="hours"
                    selectedCard={selectedCard}
                    onCardSelect={handleCardSelect}
                    disabled={session.votesRevealed || !session.currentIssue}
                  />
                </TabsContent>
              </Tabs>
            </Card>
          )}

          {/* Observer-only message */}
          {isObserver && (
            <Card className="p-6 border-dashed">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-muted mb-2">
                  <Users className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="font-semibold">Observer Mode</h3>
                <p className="text-muted-foreground text-sm">
                  You are observing this session. You can see votes and results but cannot participate in voting or
                  control the session.
                </p>
              </div>
            </Card>
          )}

          {/* Session Controls */}
          {!isObserver && (
            <SessionControls
              votesRevealed={session.votesRevealed}
              onReveal={handleRevealVotes}
              onReset={handleReset}
              hasVotes={votes.length > 0}
            />
          )}

          {/* Results */}
          {session.votesRevealed && votes.length > 0 && (
            <Card className="p-6">
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h3 className="text-xl font-semibold">Results</h3>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {votes
                  .slice()
                  .sort((a, b) => a.participantName.localeCompare(b.participantName))
                  .map((vote) => (
                    <div key={vote.participantId} className="bg-secondary p-4 rounded-lg text-center">
                      <div className="text-3xl font-bold text-primary mb-1">{vote.value}</div>
                      <div className="text-sm text-muted-foreground">{vote.participantName}</div>
                    </div>
                  ))}
              </div>
              <div className="mt-4 pt-4 border-t">
                <div className="text-center space-y-3">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Average</p>
                    <p className="text-2xl font-bold text-primary">
                      {(() => {
                        const numericVotes = votes.map((v) => Number.parseFloat(v.value)).filter((v) => !isNaN(v))
                        if (numericVotes.length === 0) return "N/A"
                        const avg = numericVotes.reduce((a, b) => a + b, 0) / numericVotes.length
                        return avg.toFixed(1)
                      })()}
                    </p>
                  </div>

                  {session.estimationType === "hours" && (() => {
                    const recommendedMinutes = computeRecommendedMinutes(votes)
                    if (recommendedMinutes !== null) {
                      return (
                        <div className="space-y-2">
                          <div className="p-3 bg-muted rounded-lg">
                            <p className="text-sm text-muted-foreground mb-1">Recommended Estimate</p>
                            <p className="text-xl font-bold text-primary">
                              {formatJiraOriginalEstimate(recommendedMinutes)}
                            </p>
                          </div>
                          {isCreator && session.activeWorkItemKey && (
                            <Button onClick={handleSaveEstimate} variant="outline" size="sm" className="w-full">
                              <Save className="h-4 w-4 mr-2" />
                              Save Estimate for {session.activeWorkItemKey}
                            </Button>
                          )}
                        </div>
                      )
                    }
                    return null
                  })()}
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Participants */}
          <Card className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <Users className="h-5 w-5 text-primary" />
              <h3 className="text-xl font-semibold">Participants</h3>
            </div>
            <ParticipantsList participants={participants} votesRevealed={session.votesRevealed} />
          </Card>

          {/* Saved Estimates */}
          {isCreator && session.workItemEstimates && Object.keys(session.workItemEstimates).length > 0 && (
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Saved Estimates</h3>
              <div className="space-y-2 mb-4">
                {Object.entries(session.workItemEstimates).map(([key, estimate]) => (
                  <div key={key} className="flex items-center justify-between p-2 bg-muted rounded">
                    <span className="text-sm font-medium">{key}</span>
                    <span className="text-sm text-muted-foreground">
                      {formatJiraOriginalEstimate(estimate.originalEstimateMinutes)}
                    </span>
                  </div>
                ))}
              </div>
              <Button
                onClick={handleApplyToJira}
                disabled={isApplyingEstimates}
                className="w-full"
                size="sm"
              >
                <Upload className="h-4 w-4 mr-2" />
                {isApplyingEstimates ? "Applying..." : "Apply to Jira"}
              </Button>
            </Card>
          )}

          {/* Jira Integration */}
          {isCreator && (
            <JiraIntegration
              onIssueSelect={handleIssueSelect}
              onIssueTreeSelect={handleIssueTreeSelect}
              onSubtaskSelect={handleSubtaskSelect}
              onCredentialsSet={setJiraCredentials}
            />
          )}
        </div>
      </div>
    </div>
  )
}
