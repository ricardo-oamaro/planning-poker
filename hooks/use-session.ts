"use client"

import { useCallback } from "react"
import useSWR from "swr"

interface Session {
  id: string
  name: string
  createdAt: number
  creatorId?: string
  currentIssue: {
    key: string
    summary: string
    description?: string
  } | null
  estimationType: "fibonacci" | "hours"
  votesRevealed: boolean
  jiraContext?: {
    parent: {
      key: string
      summary: string
      description?: string
    }
    subtasks: Array<{
      key: string
      summary: string
      description?: string
      currentOriginalEstimateMinutes?: number
    }>
  }
  activeWorkItemKey?: string
  workItemEstimates?: Record<string, {
    originalEstimateMinutes: number
    computedAt: number
  }>
}

interface Vote {
  participantId: string
  participantName: string
  value: string
  timestamp: number
}

interface SessionData {
  session: Session
  votes: Vote[]
  participants: Record<string, string>
}

const fetcher = async (url: string) => {
  const res = await fetch(url)
  
  // If response is not ok (4xx or 5xx), throw error
  if (!res.ok) {
    const error: any = new Error('An error occurred while fetching the data.')
    // Attach extra info to the error object
    error.info = await res.json().catch(() => ({ error: 'Unknown error' }))
    error.status = res.status
    throw error
  }
  
  return res.json()
}

export function useSession(sessionId: string | null) {
  const { data, error, mutate } = useSWR<SessionData>(sessionId ? `/api/sessions/${sessionId}` : null, fetcher, {
    refreshInterval: 2000, // Poll every 2 seconds for real-time updates
    revalidateOnFocus: true,
    dedupingInterval: 1000, // Allow multiple revalidations within 1 second
    refreshWhenHidden: true, // Continue polling even when tab is not focused
    revalidateOnReconnect: true, // Revalidate when network reconnects
    shouldRetryOnError: false, // Don't retry on error - important for detecting deleted sessions
    onError: (error) => {
      // Log errors for debugging
      console.error("[SWR] Error fetching session:", error)
    },
  })

  const submitVote = useCallback(
    async (participantId: string, participantName: string, value: string) => {
      if (!sessionId) return

      console.log("[v0] Submitting vote:", { participantId, participantName, value })
      await fetch(`/api/sessions/${sessionId}/votes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          participantName,
          value,
          timestamp: Date.now(),
        }),
      })

      mutate()
    },
    [sessionId, mutate],
  )

  const revealVotes = useCallback(async () => {
    if (!sessionId) return

    console.log("[v0] Revealing votes for session:", sessionId)
    await fetch(`/api/sessions/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ votesRevealed: true }),
    })

    mutate()
  }, [sessionId, mutate])

  const resetVotes = useCallback(async () => {
    if (!sessionId) return

    console.log("[v0] Resetting votes for session:", sessionId)
    await Promise.all([
      fetch(`/api/sessions/${sessionId}/votes`, { method: "DELETE" }),
      fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ votesRevealed: false }),
      }),
    ])

    mutate()
  }, [sessionId, mutate])

  const updateSession = useCallback(
    async (updates: Partial<Session> & { participantId?: string }) => {
      if (!sessionId) return

      console.log("[v0] Updating session:", updates)
      await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      })

      mutate()
    },
    [sessionId, mutate],
  )

  const joinSession = useCallback(
    async (participantId: string, name: string, isObserver = false) => {
      if (!sessionId) return

      console.log("[v0] Joining session:", { participantId, name, isObserver })
      await fetch(`/api/sessions/${sessionId}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, name, isObserver }),
      })

      mutate()
    },
    [sessionId, mutate],
  )

  return {
    session: data?.session,
    votes: data?.votes || [],
    participants: data?.participants || {},
    isLoading: !error && !data,
    isError: error,
    submitVote,
    revealVotes,
    resetVotes,
    updateSession,
    joinSession,
    mutate,
  }
}
