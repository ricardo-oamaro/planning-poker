"use client"

import { Check, Clock, Eye } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Participant } from "@/components/planning-poker-room"

interface ParticipantsListProps {
  participants: Participant[]
  votesRevealed: boolean
}

export function ParticipantsList({ participants, votesRevealed }: ParticipantsListProps) {
  return (
    <div className="space-y-2">
      {participants.map((participant) => (
        <div
          key={participant.id}
          className={cn(
            "flex items-center justify-between p-3 rounded-lg border",
            participant.hasVoted ? "bg-secondary border-primary/20" : "bg-card border-border",
          )}
        >
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium",
                participant.hasVoted ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {participant.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-medium">{participant.name}</span>
              {participant.isObserver && (
                <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Eye className="h-3 w-3" />
                  Observer
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!participant.isObserver && (
              <>
                {votesRevealed && participant.vote ? (
                  <div className="bg-primary text-primary-foreground px-3 py-1 rounded-md font-bold">
                    {participant.vote}
                  </div>
                ) : participant.hasVoted ? (
                  <Check className="h-5 w-5 text-primary" />
                ) : (
                  <Clock className="h-5 w-5 text-muted-foreground" />
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
