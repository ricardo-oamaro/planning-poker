"use client"

import { useState, useEffect } from "react"
import { PlanningPokerRoom } from "@/components/planning-poker-room"
import { SessionSetup } from "@/components/session-setup"

export default function Home() {
  // Initialize state as null to prevent hydration mismatch
  // localStorage will be read in useEffect after hydration
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [participantId, setParticipantId] = useState<string | null>(null)
  const [participantName, setParticipantName] = useState<string | null>(null)
  const [isObserver, setIsObserver] = useState(false)
  const [isCreator, setIsCreator] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)

  // Restore session from localStorage after hydration
  useEffect(() => {
    // Read from localStorage only on client after hydration
    const storedSessionId = localStorage.getItem('poker-session-id')
    const storedParticipantId = localStorage.getItem('poker-participant-id')
    const storedParticipantName = localStorage.getItem('poker-participant-name')
    const storedIsObserver = localStorage.getItem('poker-is-observer') === 'true'
    const storedIsCreator = localStorage.getItem('poker-is-creator') === 'true'

    if (storedSessionId && storedParticipantId && storedParticipantName) {
      console.log("[v0] Restoring session from localStorage:", { 
        storedSessionId, 
        storedParticipantId, 
        storedParticipantName 
      })
      setSessionId(storedSessionId)
      setParticipantId(storedParticipantId)
      setParticipantName(storedParticipantName)
      setIsObserver(storedIsObserver)
      setIsCreator(storedIsCreator)
    }

    // Check for session ID in URL
    const params = new URLSearchParams(window.location.search)
    const sessionParam = params.get("session")
    if (sessionParam) {
      console.log("[v0] Session ID from URL:", sessionParam)
    }

    setIsHydrated(true)
  }, [])

  const handleSessionCreated = (
    newSessionId: string,
    newParticipantId: string,
    newParticipantName: string,
    observer = false,
    creator = false,
  ) => {
    console.log("[v0] Session created/joined:", { newSessionId, newParticipantId, newParticipantName, observer, creator })
    
    // Update state
    setSessionId(newSessionId)
    setParticipantId(newParticipantId)
    setParticipantName(newParticipantName)
    setIsObserver(observer)
    setIsCreator(creator)
    
    // Persist to localStorage to survive page refresh
    localStorage.setItem('poker-session-id', newSessionId)
    localStorage.setItem('poker-participant-id', newParticipantId)
    localStorage.setItem('poker-participant-name', newParticipantName)
    localStorage.setItem('poker-is-observer', observer.toString())
    localStorage.setItem('poker-is-creator', creator.toString())
  }
  
  // Function to clear session (called when leaving)
  const handleLeaveSession = async () => {
    console.log("[v0] handleLeaveSession called")
    console.log("[v0] Current state:", { sessionId, participantId, isCreator })
    
    // If creator, delete entire session (kicks everyone out)
    // If participant, just remove themselves
    if (sessionId && participantId) {
      try {
        if (isCreator) {
          // Creator deletes the entire session
          console.log("[v0] Creator leaving - deleting entire session")
          const response = await fetch(`/api/sessions/${sessionId}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ participantId }),
          })
          
          if (!response.ok) {
            console.error("[v0] Failed to delete session")
          } else {
            console.log("[v0] Session deleted successfully")
          }
        } else {
          // Participant removes only themselves
          console.log("[v0] Participant leaving - removing from session")
          const response = await fetch(`/api/sessions/${sessionId}/participants`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ participantId }),
          })
          
          if (!response.ok) {
            console.error("[v0] Failed to remove participant from backend")
          } else {
            console.log("[v0] Successfully removed from session")
          }
        }
      } catch (error) {
        console.error("[v0] Error leaving session:", error)
      }
    }
    
    // Clear local state
    setSessionId(null)
    setParticipantId(null)
    setParticipantName(null)
    setIsObserver(false)
    setIsCreator(false)
    
    // Clear localStorage
    localStorage.removeItem('poker-session-id')
    localStorage.removeItem('poker-participant-id')
    localStorage.removeItem('poker-participant-name')
    localStorage.removeItem('poker-is-observer')
    localStorage.removeItem('poker-is-creator')
    
    console.log("[v0] Session cleared, should redirect to setup screen now")
  }

  return (
    <main className="min-h-screen bg-background">
      {sessionId && participantId && participantName ? (
        <PlanningPokerRoom
          sessionId={sessionId}
          participantId={participantId}
          participantName={participantName}
          isObserver={isObserver}
          isCreator={isCreator}
          onLeaveSession={handleLeaveSession}
        />
      ) : (
        <SessionSetup onSessionCreated={handleSessionCreated} />
      )}
    </main>
  )
}
