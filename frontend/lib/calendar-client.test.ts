import { describe, expect, it, vi } from "vitest";
import { fetchUpcomingEvents } from "./calendar-client";

describe("fetchUpcomingEvents", () => {
  it("sends the session token the events endpoint requires", async () => {
    const event = { id: "e1", title: "Dinner", startTime: "2030-01-10T18:00:00Z", endTime: "2030-01-10T19:00:00Z", location: "Pune" };
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ events: [event] }), { status: 200 }));

    await expect(fetchUpcomingEvents("jwt", fetchImpl)).resolves.toEqual([event]);
    expect(fetchImpl).toHaveBeenCalledWith("/api/calendar/events", { headers: { Authorization: "Bearer jwt" } });
  });

  it("fetches calendar events from the configured API origin", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:3001/");
    const fetchImpl = vi.fn(async () => new Response('{"events":[]}'));

    try {
      await fetchUpcomingEvents("jwt", fetchImpl);
      expect(fetchImpl).toHaveBeenCalledWith("http://127.0.0.1:3001/api/calendar/events", {
        headers: { Authorization: "Bearer jwt" },
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("returns no events when signed out or rejected", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 401 }));
    await expect(fetchUpcomingEvents(null, fetchImpl)).resolves.toEqual([]);
    expect(fetchImpl).toHaveBeenCalledWith("/api/calendar/events", { headers: {} });
  });

  it("keeps a successful empty calendar distinct from backend failure", async () => {
    const empty = vi.fn(async () => Response.json({ events: [] }));
    const failure = vi.fn(async () => Response.json({ error: "Unavailable" }, { status: 500 }));
    await expect(fetchUpcomingEvents("jwt", empty)).resolves.toEqual([]);
    await expect(fetchUpcomingEvents("jwt", failure)).rejects.toThrow();
  });

  it("rejects a successful response without an events array", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ events: {} }));
    await expect(fetchUpcomingEvents("jwt", fetchImpl)).rejects.toThrow();
  });

  const dinner = {
    id: "evt-1", title: "Dinner",
    startTime: "2030-01-10T18:00:00+05:30", endTime: "2030-01-10T19:00:00+05:30",
  };

  it.each([
    null, { ...dinner, id: " " }, { ...dinner, title: {} }, { ...dinner, location: [] },
    { ...dinner, startTime: null }, { ...dinner, endTime: 42 }, { ...dinner, startTime: "invalid" },
  ])("rejects a partial page before the card merges it (%j)", async (bad) => {
    const fetchImpl = async () => Response.json({ events: [dinner, bad] });
    await expect(fetchUpcomingEvents(null, fetchImpl)).rejects.toThrow("Invalid calendar response");
  });

  it("accepts omitted locations and preserves event metadata", async () => {
    const event = { ...dinner, status: "cancelled" };
    const fetchImpl = async () => Response.json({ events: [event] });
    await expect(fetchUpcomingEvents(null, fetchImpl)).resolves.toEqual([{ ...event, location: "" }]);
  });
});
