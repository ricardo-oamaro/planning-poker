import type { Vote } from "./redis"

/**
 * Convert hours vote value to minutes
 * @param value - Vote value (e.g., "0.5", "1", "2", etc.)
 * @returns Minutes as number, or null if value is not numeric
 */
export function hoursVoteToMinutes(value: string): number | null {
  // Ignore non-numeric votes
  if (value === "?" || value === "☕") {
    return null
  }

  const parsed = Number.parseFloat(value)
  if (isNaN(parsed) || parsed < 0) {
    return null
  }

  return Math.round(parsed * 60)
}

/**
 * Format minutes to Jira's Original Estimate format
 * @param minutes - Number of minutes
 * @returns Formatted string (e.g., "30m", "2h", "1h 30m")
 */
export function formatJiraOriginalEstimate(minutes: number): string {
  if (minutes < 0) {
    throw new Error("Minutes cannot be negative")
  }

  if (minutes === 0) {
    return "0m"
  }

  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60

  if (hours === 0) {
    return `${remainingMinutes}m`
  }

  if (remainingMinutes === 0) {
    return `${hours}h`
  }

  return `${hours}h ${remainingMinutes}m`
}

/**
 * Compute recommended minutes from votes
 * Takes the average of numeric votes and rounds to nearest 30-minute increment
 * @param votes - Array of votes
 * @returns Recommended minutes, or null if no valid numeric votes
 */
export function computeRecommendedMinutes(votes: Vote[]): number | null {
  if (!votes || votes.length === 0) {
    return null
  }

  // Convert votes to minutes
  const minutes = votes
    .map((vote) => hoursVoteToMinutes(vote.value))
    .filter((m): m is number => m !== null)

  if (minutes.length === 0) {
    return null
  }

  // Calculate average
  const average = minutes.reduce((sum, m) => sum + m, 0) / minutes.length

  // Round to nearest 30-minute increment
  return Math.round(average / 30) * 30
}
