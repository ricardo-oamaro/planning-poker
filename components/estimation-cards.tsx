"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const FIBONACCI_VALUES = ["0", "1", "2", "3", "5", "8", "13", "21", "34", "55", "89", "?"]
const HOUR_VALUES = ["0", "0.5", "1", "2", "3", "4", "6", "8", "12", "16", "24", "?"]

interface EstimationCardsProps {
  type: "fibonacci" | "hours"
  selectedCard: string | null
  onCardSelect: (value: string) => void
  disabled?: boolean
}

export function EstimationCards({ type, selectedCard, onCardSelect, disabled = false }: EstimationCardsProps) {
  const values = type === "fibonacci" ? FIBONACCI_VALUES : HOUR_VALUES

  return (
    <div className="space-y-4">
      <div className="text-sm text-muted-foreground">
        {type === "fibonacci"
          ? "Select a Fibonacci number to estimate story points"
          : "Select hours to estimate time required"}
      </div>
      <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
        {values.map((value) => (
          <Button
            key={value}
            variant={selectedCard === value ? "default" : "outline"}
            className={cn(
              "h-20 text-2xl font-bold transition-all hover:scale-105",
              selectedCard === value && "ring-2 ring-primary ring-offset-2",
              disabled && "opacity-50 cursor-not-allowed",
            )}
            onClick={() => !disabled && onCardSelect(value)}
            disabled={disabled}
          >
            {value}
          </Button>
        ))}
      </div>
    </div>
  )
}
