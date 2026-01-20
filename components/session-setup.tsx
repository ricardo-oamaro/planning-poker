"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
import { Users, LogIn, Plus, Eye } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"

interface SessionSetupProps {
  onSessionCreated: (sessionId: string, participantId: string, participantName: string, isObserver?: boolean, isCreator?: boolean) => void
}

export function SessionSetup({ onSessionCreated }: SessionSetupProps) {
  const [sessionName, setSessionName] = useState("")
  const [participantName, setParticipantName] = useState("")
  const [joinSessionId, setJoinSessionId] = useState("")
  const [joinParticipantName, setJoinParticipantName] = useState("")
  const [isObserver, setIsObserver] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [isJoining, setIsJoining] = useState(false)
  const [error, setError] = useState("")

  const handleCreateSession = async () => {
    if (!sessionName.trim() || !participantName.trim()) return

    setIsCreating(true)
    setError("")
    try {
      console.log("[v0] Creating session:", sessionName)
      const participantId = `participant:${Date.now()}`
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          name: sessionName,
          creatorId: participantId 
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to create session")
      }

      const { session } = await response.json()
      console.log("[v0] Session created:", session.id)

      onSessionCreated(session.id, participantId, participantName, isObserver, true)
    } catch (error) {
      console.error("[v0] Error creating session:", error)
      setError("Failed to create session. Please try again.")
    } finally {
      setIsCreating(false)
    }
  }

  const handleJoinSession = async () => {
    if (!joinSessionId.trim() || !joinParticipantName.trim()) return

    setIsJoining(true)
    setError("")
    try {
      console.log("[v0] Joining session:", joinSessionId)
      // Verify session exists
      const response = await fetch(`/api/sessions/${joinSessionId}`)

      if (!response.ok) {
        throw new Error("Session not found")
      }

      const participantId = `participant:${Date.now()}`
      console.log("[v0] Session found, joining as:", isObserver ? "observer" : "participant")
      onSessionCreated(joinSessionId, participantId, joinParticipantName, isObserver, false)
    } catch (error) {
      console.error("[v0] Error joining session:", error)
      setError("Session not found. Please check the session ID.")
    } finally {
      setIsJoining(false)
    }
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-md">
      <div className="flex justify-end mb-4">
        <ThemeToggle />
      </div>

      <Card className="p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="bg-primary/10 p-3 rounded-lg">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Planning Poker</h1>
            <p className="text-sm text-muted-foreground">Collaborative estimation for agile teams</p>
          </div>
        </div>

        <Tabs defaultValue="create" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="create" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Create
            </TabsTrigger>
            <TabsTrigger value="join" className="flex items-center gap-2">
              <LogIn className="h-4 w-4" />
              Join
            </TabsTrigger>
          </TabsList>

          <TabsContent value="create" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sessionName">Session Name</Label>
              <Input
                id="sessionName"
                placeholder="Sprint 24 Planning"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateSession()}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="participantName">Your Name</Label>
              <Input
                id="participantName"
                placeholder="John Doe"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateSession()}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="observer-create"
                checked={isObserver}
                onCheckedChange={(checked) => setIsObserver(checked as boolean)}
              />
              <Label htmlFor="observer-create" className="text-sm font-normal cursor-pointer flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Join as observer (view only, cannot vote)
              </Label>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button
              className="w-full"
              onClick={handleCreateSession}
              disabled={!sessionName.trim() || !participantName.trim() || isCreating}
            >
              {isCreating ? "Creating..." : "Create Session"}
            </Button>
          </TabsContent>

          <TabsContent value="join" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="joinSessionId">Session ID</Label>
              <Input
                id="joinSessionId"
                placeholder="session:1234567890"
                value={joinSessionId}
                onChange={(e) => setJoinSessionId(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleJoinSession()}
              />
              <p className="text-xs text-muted-foreground">Ask the session creator for the session ID</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="joinParticipantName">Your Name</Label>
              <Input
                id="joinParticipantName"
                placeholder="John Doe"
                value={joinParticipantName}
                onChange={(e) => setJoinParticipantName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleJoinSession()}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="observer-join"
                checked={isObserver}
                onCheckedChange={(checked) => setIsObserver(checked as boolean)}
              />
              <Label htmlFor="observer-join" className="text-sm font-normal cursor-pointer flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Join as observer (view only, cannot vote)
              </Label>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button
              className="w-full"
              onClick={handleJoinSession}
              disabled={!joinSessionId.trim() || !joinParticipantName.trim() || isJoining}
            >
              {isJoining ? "Joining..." : "Join Session"}
            </Button>
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  )
}
