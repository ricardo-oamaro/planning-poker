"use client"

import { Button } from "@/components/ui/button"
import { Eye, RotateCcw } from "lucide-react"

interface SessionControlsProps {
  votesRevealed: boolean
  onReveal: () => void
  onReset: () => void
  hasVotes: boolean
}

export function SessionControls({ votesRevealed, onReveal, onReset, hasVotes }: SessionControlsProps) {
  return (
    <div className="flex gap-3">
      {!votesRevealed ? (
        <Button onClick={onReveal} disabled={!hasVotes} className="flex-1" size="lg">
          <Eye className="mr-2 h-5 w-5" />
          Reveal Votes
        </Button>
      ) : (
        <Button onClick={onReset} className="flex-1 bg-transparent" size="lg" variant="outline">
          <RotateCcw className="mr-2 h-5 w-5" />
          New Round
        </Button>
      )}
    </div>
  )
}
