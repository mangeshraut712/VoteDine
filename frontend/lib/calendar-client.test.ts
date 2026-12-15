import { describe, expect, it, vi } from "vitest";
import { fetchUpcomingEvents } from "./calendar-client";

describe("fetchUpcomingEvents", () => {
  it("sends the session token the events endpoint requires", async () => {
    const event = { id: "e1", title: "Dinner", startTime: "", endTime: "", location: "Pune" };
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
});
