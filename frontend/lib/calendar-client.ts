import { apiUrl } from "./api";

export interface UpcomingEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  location: string;
  status?: "scheduled" | "in_progress" | "completed" | "cancelled";
}

/** GET /api/calendar/events requires a Bearer token; send the session token when there is one. */
export async function fetchUpcomingEvents(
  token: string | null,
  fetchImpl: typeof fetch = fetch,
  page?: { limit: number; offset: number },
): Promise<UpcomingEvent[]> {
  const query = page ? `?limit=${page.limit}&offset=${page.offset}` : "";
  const response = await fetchImpl(apiUrl(`/api/calendar/events${query}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) return [];
  if (!response.ok) throw new Error(`Calendar request failed (${response.status})`);
  const data = (await response.json()) as { events?: UpcomingEvent[] } | null;
  if (!Array.isArray(data?.events)) throw new Error("Invalid calendar response");
  return data.events;
}
