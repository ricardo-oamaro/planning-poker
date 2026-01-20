"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Copy, Check, Share2, LogOut } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/theme-toggle"

interface SessionHeaderProps {
  sessionId: string
  sessionName: string
  onLeaveSession?: () => void
}

export function SessionHeader({ sessionId, sessionName, onLeaveSession }: SessionHeaderProps) {
  const [copied, setCopied] = useState(false)

  const handleCopySessionId = async () => {
    await navigator.clipboard.writeText(sessionId)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}?session=${sessionId}` : ""

  const handleCopyShareUrl = async () => {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold text-balance mb-2">Planning Poker</h1>
          <p className="text-muted-foreground text-lg">
            Collaborative estimation for agile teams • Session: {sessionName}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {onLeaveSession && (
            <Button 
              variant="outline" 
              className="flex items-center gap-2 bg-transparent"
              onClick={onLeaveSession}
            >
              <LogOut className="h-4 w-4" />
              Leave Session
            </Button>
          )}
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2 bg-transparent">
                <Share2 className="h-4 w-4" />
                Share Session
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Share Session</DialogTitle>
                <DialogDescription>
                  Share this session ID or link with your team members so they can join
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Session ID</Label>
                  <div className="flex gap-2">
                    <Input value={sessionId} readOnly className="font-mono text-sm" />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleCopySessionId}
                      className="shrink-0 bg-transparent"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Share Link</Label>
                  <div className="flex gap-2">
                    <Input value={shareUrl} readOnly className="font-mono text-sm" />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleCopyShareUrl}
                      className="shrink-0 bg-transparent"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  )
}
