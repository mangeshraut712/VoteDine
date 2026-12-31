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

  it.each([
    ["2027-01-01T00:01:00Z", "2026-12-26"],
    ["2027-01-01T23:30:00Z", "2026-12-26"],
    ["2027-03-01T00:00:00Z", "2027-02-23"],
    ["2028-02-29T23:59:59Z", "2028-02-23"],
    ["2028-03-01T00:00:00Z", "2028-02-24"],
  ])("returns a full UTC week ending on %s without mutating the input", (instant, start) => {
    const now = new Date(instant);
    const { votingTrends } = getDemoAnalytics(now);
    const day = new Date(start + "T00:00:00Z");
    const expected = [42, 55, 61, 48, 73, 80, 91].map((votes) => {
      const date = day.toISOString().slice(0, 10);
      day.setUTCDate(day.getUTCDate() + 1);
      return { date, votes };
    });
    expect(votingTrends).toEqual(expected);
    expect(now.getTime()).toBe(Date.parse(instant));
  });

  it("includes recommendation and analytics samples for demo mode", () => {
    expect(demoRecommendations.length).toBeGreaterThan(0);
    const demoAnalytics = getDemoAnalytics();
    expect(demoAnalytics.totalVotes).toBeGreaterThan(0);
    expect(demoAnalytics.votingTrends.length).toBe(7);
  });
});
