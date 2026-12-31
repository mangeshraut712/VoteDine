import { describe, expect, it } from "vitest";
import {
  DEMO_ROOM_ID,
  getDemoAnalytics,
  demoRecommendations,
  demoRestaurants,
  demoRoom,
} from "./demo";

describe("demo catalog", () => {
  it("exposes a stable demo room id for static Pages export", () => {
    expect(DEMO_ROOM_ID).toBe("demo");
    expect(demoRoom.code).toBe(DEMO_ROOM_ID);
    expect(demoRoom.restaurants.length).toBeGreaterThan(0);
  });

  it.each(demoRoom.restaurants)("indexes $name under its room cuisine", ({ id, cuisine }) => {
    const match = demoRestaurants.find((restaurant) => restaurant.id === String(id));
    expect(match?.categories.map(({ title }) => title)).toContain(cuisine);
  });

  it("ends the demo week on the current UTC day across New Year", () => {
    const now = new Date("2027-01-01T00:01:00Z");
    const { votingTrends } = getDemoAnalytics(now);
    expect(votingTrends[0]).toEqual({ date: "2026-12-26", votes: 42 });
    expect(votingTrends[6]).toEqual({ date: "2027-01-01", votes: 91 });
    expect(now.toISOString()).toBe("2027-01-01T00:01:00.000Z");
  });

  it("includes recommendation and analytics samples for demo mode", () => {
    expect(demoRecommendations.length).toBeGreaterThan(0);
    const demoAnalytics = getDemoAnalytics();
    expect(demoAnalytics.totalVotes).toBeGreaterThan(0);
    expect(demoAnalytics.votingTrends.length).toBe(7);
  });
});
