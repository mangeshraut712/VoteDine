"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, Clock, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readAuthToken, sessionTokenStorage } from "@/lib/auth-client";
import { calendarFile } from "@/lib/calendar-file";
import { isDemoMode } from "@/lib/demo";
import { fetchUpcomingEvents, type UpcomingEvent } from "@/lib/calendar-client";

const PAGE_SIZE = 10;

function EventStatus({ status }: { status: UpcomingEvent["status"] }) {
  const badge = "inline-block rounded-full px-2 py-0.5 text-xs font-semibold";
  switch (status) {
    case "cancelled":
      return <span className={`${badge} bg-red-100 text-red-800`}>Cancelled</span>;
    case "completed":
      return <span className={`${badge} bg-gray-200 text-gray-800`}>Completed</span>;
    case "in_progress":
      return <span className={`${badge} bg-blue-100 text-blue-800`}>In progress</span>;
    default:
      return null;
  }
}

export default function CalendarCard() {
  const displayedIds = useRef(new Set<string>());
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [isLoading, setIsLoading] = useState(!isDemoMode);
  const [loadError, setLoadError] = useState(false);

  const [next, setNext] = useState<UpcomingEvent>();
  const [page, setPage] = useState<{ offset: number; after?: UpcomingEvent }>({ offset: 0 });

  const loadButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const calendarTitle = useRef<HTMLHeadingElement>(null);
  const beforeLoad = useRef<Set<string> | null>(null);

  useLayoutEffect(() => {
    const previous = beforeLoad.current;
    if (!previous) return;
    beforeLoad.current = null;
    if (document.activeElement !== document.body && document.activeElement !== loadButton.current) return;
    const index = events.findIndex(event => !previous.has(event.id));
    const heading = list.current?.querySelectorAll("h4")[index];
    (heading ?? loadButton.current ?? calendarTitle.current)?.focus();
  }, [events]);

  useEffect(() => {
    if (isDemoMode) return;
    let active = true;
    const fetchEvents = async () => {
      try {
        // Request one extra event to detect a full final page.
        const rows = await fetchUpcomingEvents(readAuthToken(sessionTokenStorage()), fetch, {
          ...page,
          limit: PAGE_SIZE + 1,
        });
        if (!active) return;
        // A bad update must not replace a dinner and remove its download.
        // Keep first-time rows visible as before, even when they cannot be exported.
        if (rows.some(row => displayedIds.current.has(row.id) &&
          Date.parse(row.endTime) <= Date.parse(row.startTime))) {
          setLoadError(true);
          return;
        }
        for (const row of rows.slice(0, PAGE_SIZE)) displayedIds.current.add(row.id);
        if (document.activeElement !== loadButton.current) beforeLoad.current = null;
        setEvents((previous) => {
          const byId = new Map(previous.map((event) => [event.id, event]));
          // The extra row may be a dinner already on screen that moved later.
          // Apply its new details now, but keep unseen dinners on the next page.
          rows.forEach((event, index) => {
            if (index < PAGE_SIZE || byId.has(event.id)) byId.set(event.id, event);
          });
          // Updating a Map entry keeps its original position even after rescheduling.
          return Array.from(byId.values()).sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
        });
        setNext(rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1] : undefined);
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchEvents();
    return () => { active = false; };
  }, [page]);

  const loadPage = () => {
    if (isLoading) return;
    beforeLoad.current = document.activeElement === loadButton.current
      ? new Set(events.map(event => event.id))
      : null;
    setIsLoading(true);
    setLoadError(false);
    // Retain the offset for servers that do not yet understand the boundary.
    setPage(loadError ? { ...page } : { offset: page.offset + PAGE_SIZE, after: next });
  };

  const formatEventDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";

    return date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  };

  const formatEventTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
            <Calendar className="w-5 h-5 text-blue-500" />
          </div>
          <div>
            <h3 ref={calendarTitle} tabIndex={-1} className="text-lg font-semibold text-gray-900">Calendar</h3>
            <p className="text-sm text-gray-500">Upcoming dining events</p>
          </div>
        </div>
      </div>

      {/* Events List */}
      <div ref={list} className="space-y-3">
        {isDemoMode ? (
          <div className="text-center py-6 text-gray-500 text-sm">
            Calendar events are unavailable in the static demo.
          </div>
        ) : isLoading && !events.length ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 bg-gray-50 rounded-xl" />
            ))}
          </div>
        ) : events.length > 0 ? (
          events.map((event) => (
            <div
              key={event.id}
              className="p-4 bg-gray-50 rounded-xl break-words"
            >
              <h4 tabIndex={-1} className="mb-2 flex flex-wrap items-center gap-2 font-medium text-gray-900">
                <span className="min-w-0">{event.title}</span>{" "}
                <EventStatus status={event.status} />
              </h4>
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500">
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  <span>{formatEventDate(event.startTime)}, {formatEventTime(event.startTime)}</span>
                </div>
                {event.location && (
                  <div className="flex items-center gap-1">
                    <MapPin className="w-4 h-4" />
                    <span>{event.location}</span>
                  </div>
                )}
              </div>
              <CalendarDownload event={event} />
            </div>
          ))
        ) : loadError ? null : (
          <div className="text-center py-6 text-gray-500 text-sm">
            No upcoming events found
          </div>
        )}
      </div>

      {loadError && (
        <p role="alert" className="mt-4 text-center text-sm text-gray-700">
          Could not load calendar events. Try again later.
        </p>
      )}
      <p role="status" className="sr-only">
        {isLoading ? "Loading events" : events.length ? `${events.length} events shown` : ""}
      </p>
      {(next || loadError) && (
        <Button ref={loadButton} variant="ghost" className="mt-4 w-full aria-disabled:opacity-50" aria-disabled={isLoading} onClick={loadPage}>
          {isLoading ? "Loading events…" : loadError ? "Retry" : "Show more events"}
        </Button>
      )}
    </div>
  );
}

function CalendarDownload({ event }: { event: UpcomingEvent }) {
  const file = calendarFile(event);
  if (!file) return null;
  return (
    <a
      className="mt-3 inline-block text-sm font-medium text-blue-700 underline"
      href={"data:text/calendar;charset=utf-8," + encodeURIComponent(file)}
      download={`votedine-${event.id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100)}.ics`}
    >
      Download calendar file (.ics)<span className="sr-only"> for {event.title}</span>
    </a>
  );
}
