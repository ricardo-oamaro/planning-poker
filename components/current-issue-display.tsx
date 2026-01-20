"use client"

import { Card } from "@/components/ui/card"
import { FileText } from "lucide-react"

interface CurrentIssueDisplayProps {
  currentIssue: { key: string; summary: string; description?: string } | null
}

export function CurrentIssueDisplay({ currentIssue }: CurrentIssueDisplayProps) {
  if (!currentIssue) {
    return (
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-2">
          <FileText className="h-5 w-5 text-muted-foreground" />
          <h3 className="text-lg font-semibold text-muted-foreground">Current Issue</h3>
        </div>
        <p className="text-muted-foreground italic">No issue selected yet. Waiting for the host to set an issue...</p>
      </Card>
    )
  }

  return (
    <Card className="p-6">
      <div className="flex items-start">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="h-5 w-5 text-primary" />
            <h3 className="text-lg font-semibold text-muted-foreground">{currentIssue.key}</h3>
          </div>
          <p className="text-2xl font-semibold text-balance">{currentIssue.summary}</p>
          {currentIssue.description && (
            <p className="text-muted-foreground mt-2 text-pretty">{currentIssue.description}</p>
          )}
        </div>
      </div>
    </Card>
  )
}
