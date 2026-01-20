"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { FileText, X } from "lucide-react"

interface CurrentIssueInputProps {
  currentIssue: { key: string; summary: string; description?: string } | null
  onIssueUpdate: (issue: { key: string; summary: string; description?: string } | null) => void
}

export function CurrentIssueInput({ currentIssue, onIssueUpdate }: CurrentIssueInputProps) {
  const [isEditing, setIsEditing] = useState(!currentIssue)
  const [issueTitle, setIssueTitle] = useState(currentIssue?.summary || "")
  const [issueKey, setIssueKey] = useState(currentIssue?.key || "")

  const handleSave = () => {
    if (issueTitle.trim()) {
      onIssueUpdate({
        key: issueKey.trim() || "MANUAL",
        summary: issueTitle.trim(),
      })
      setIsEditing(false)
    }
  }

  const handleClear = () => {
    setIssueTitle("")
    setIssueKey("")
    onIssueUpdate(null)
    setIsEditing(true)
  }

  const handleEdit = () => {
    setIsEditing(true)
  }

  if (!isEditing && currentIssue) {
    return (
      <Card className="p-6">
        <div className="flex items-start justify-between">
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
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={handleEdit}>
              Edit
            </Button>
            <Button variant="ghost" size="sm" onClick={handleClear}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-6">
      <div className="flex items-center gap-2 mb-4">
        <FileText className="h-5 w-5 text-primary" />
        <h3 className="text-lg font-semibold">What are we estimating?</h3>
      </div>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="issue-key">Issue Key (optional)</Label>
          <Input
            id="issue-key"
            placeholder="e.g., PROJ-123"
            value={issueKey}
            onChange={(e) => setIssueKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSave()
              }
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="issue-title">Issue Title *</Label>
          <Input
            id="issue-title"
            placeholder="Enter the story or task to estimate"
            value={issueTitle}
            onChange={(e) => setIssueTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSave()
              }
            }}
            autoFocus
          />
        </div>
        <Button onClick={handleSave} disabled={!issueTitle.trim()} className="w-full">
          Set Issue
        </Button>
      </div>
    </Card>
  )
}
