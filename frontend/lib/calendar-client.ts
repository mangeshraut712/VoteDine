import { iso } from "zod/mini";
import { apiUrl } from "./api";

export interface UpcomingEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  location: string;
  status?: "scheduled" | "in_progress" | "completed" | "cancelled";
}

const eventTime = iso.datetime({ offset: true });

export function isEventTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  // Date.parse can roll February 29 into March. Check the written day first,
  // keeping compact offsets such as -0400 compatible with -04:00.
  const normalized = value.toUpperCase().replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  return eventTime.safeParse(normalized).success && Number.isFinite(Date.parse(value));
}

/** GET /api/calendar/events requires a Bearer token; send the session token when there is one. */
export async function fetchUpcomingEvents(
  token: string | null,
  fetchImpl: typeof fetch = fetch,
  page?: { limit: number; offset: number; after?: Pick<UpcomingEvent, "startTime" | "id"> },
): Promise<UpcomingEvent[]> {
  const boundary = page?.after
    ? "&" + new URLSearchParams({ afterStart: page.after.startTime, afterId: page.after.id })
    : "";
  const query = page ? `?limit=${page.limit}&offset=${page.offset}${boundary}` : "";
  const response = await fetchImpl(apiUrl(`/api/calendar/events${query}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) return [];
  if (!response.ok) throw new Error(`Calendar request failed (${response.status})`);
  const data = (await response.json()) as { events?: unknown } | null;
  if (!Array.isArray(data?.events)) throw new Error("Invalid calendar response");
  // Reject the entire page before updating the list. Dropping just one row
  // would change the page length and could hide the next page.
  return data.events.map((value: unknown) => {
    const event = value as Partial<UpcomingEvent> | null;
    if (
      typeof event?.id !== "string" || !event.id.trim() ||
      typeof event.title !== "string" || !event.title.trim() ||
      !isEventTime(event.startTime) ||
      !isEventTime(event.endTime) ||
      (event.location != null && typeof event.location !== "string")
    ) {
      throw new Error("Invalid calendar response");
    }
    return {
      ...event,
      id: event.id,
      title: event.title,
      startTime: event.startTime,
      endTime: event.endTime,
      location: event.location ?? "",
    };
  });
}
