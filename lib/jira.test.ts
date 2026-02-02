import { hoursVoteToMinutes, formatJiraOriginalEstimate, computeRecommendedMinutes } from "./jira"
import type { Vote } from "./redis"

describe("hoursVoteToMinutes", () => {
  it("should convert hours to minutes correctly", () => {
    expect(hoursVoteToMinutes("0.5")).toBe(30)
    expect(hoursVoteToMinutes("1")).toBe(60)
    expect(hoursVoteToMinutes("2")).toBe(120)
    expect(hoursVoteToMinutes("8")).toBe(480)
  })

  it("should return null for non-numeric votes", () => {
    expect(hoursVoteToMinutes("?")).toBeNull()
    expect(hoursVoteToMinutes("☕")).toBeNull()
  })

  it("should return null for invalid values", () => {
    expect(hoursVoteToMinutes("invalid")).toBeNull()
    expect(hoursVoteToMinutes("")).toBeNull()
  })

  it("should return null for negative values", () => {
    expect(hoursVoteToMinutes("-1")).toBeNull()
  })

  it("should round minutes correctly", () => {
    expect(hoursVoteToMinutes("0.25")).toBe(15)
    expect(hoursVoteToMinutes("1.5")).toBe(90)
    expect(hoursVoteToMinutes("2.75")).toBe(165)
  })
})

describe("formatJiraOriginalEstimate", () => {
  it("should format minutes only", () => {
    expect(formatJiraOriginalEstimate(30)).toBe("30m")
    expect(formatJiraOriginalEstimate(45)).toBe("45m")
  })

  it("should format hours only", () => {
    expect(formatJiraOriginalEstimate(60)).toBe("1h")
    expect(formatJiraOriginalEstimate(120)).toBe("2h")
    expect(formatJiraOriginalEstimate(480)).toBe("8h")
  })

  it("should format hours and minutes", () => {
    expect(formatJiraOriginalEstimate(90)).toBe("1h 30m")
    expect(formatJiraOriginalEstimate(150)).toBe("2h 30m")
    expect(formatJiraOriginalEstimate(135)).toBe("2h 15m")
  })

  it("should handle zero minutes", () => {
    expect(formatJiraOriginalEstimate(0)).toBe("0m")
  })

  it("should throw error for negative minutes", () => {
    expect(() => formatJiraOriginalEstimate(-1)).toThrow("Minutes cannot be negative")
  })
})

describe("computeRecommendedMinutes", () => {
  const createVote = (value: string, participantId = "user1", participantName = "User"): Vote => ({
    participantId,
    participantName,
    value,
    timestamp: Date.now(),
  })

  it("should compute average and round to nearest 30 minutes", () => {
    const votes = [
      createVote("1", "user1", "Alice"),    // 60 min
      createVote("2", "user2", "Bob"),      // 120 min
      createVote("3", "user3", "Charlie"),  // 180 min
    ]
    // Average: (60 + 120 + 180) / 3 = 120 minutes
    // Rounded to nearest 30: 120
    expect(computeRecommendedMinutes(votes)).toBe(120)
  })

  it("should ignore non-numeric votes", () => {
    const votes = [
      createVote("1", "user1", "Alice"),    // 60 min
      createVote("?", "user2", "Bob"),      // ignored
      createVote("2", "user3", "Charlie"),  // 120 min
      createVote("☕", "user4", "Dave"),     // ignored
    ]
    // Average: (60 + 120) / 2 = 90 minutes
    // Rounded to nearest 30: 90
    expect(computeRecommendedMinutes(votes)).toBe(90)
  })

  it("should return null if no valid numeric votes", () => {
    const votes = [
      createVote("?", "user1", "Alice"),
      createVote("☕", "user2", "Bob"),
    ]
    expect(computeRecommendedMinutes(votes)).toBeNull()
  })

  it("should return null for empty votes array", () => {
    expect(computeRecommendedMinutes([])).toBeNull()
  })

  it("should round up correctly", () => {
    const votes = [
      createVote("1", "user1", "Alice"),    // 60 min
      createVote("1.5", "user2", "Bob"),    // 90 min
    ]
    // Average: (60 + 90) / 2 = 75 minutes
    // Rounded to nearest 30: 90 (rounds up)
    expect(computeRecommendedMinutes(votes)).toBe(90)
  })

  it("should round down correctly", () => {
    const votes = [
      createVote("1", "user1", "Alice"),    // 60 min
      createVote("1.25", "user2", "Bob"),   // 75 min
    ]
    // Average: (60 + 75) / 2 = 67.5 minutes
    // Rounded to nearest 30: 60 (rounds down)
    expect(computeRecommendedMinutes(votes)).toBe(60)
  })

  it("should handle exact 30-minute increments", () => {
    const votes = [
      createVote("0.5", "user1", "Alice"),  // 30 min
      createVote("1", "user2", "Bob"),      // 60 min
      createVote("1.5", "user3", "Charlie"),// 90 min
    ]
    // Average: (30 + 60 + 90) / 3 = 60 minutes
    // Rounded to nearest 30: 60
    expect(computeRecommendedMinutes(votes)).toBe(60)
  })

  it("should handle single vote", () => {
    const votes = [createVote("2", "user1", "Alice")] // 120 min
    expect(computeRecommendedMinutes(votes)).toBe(120)
  })
})
