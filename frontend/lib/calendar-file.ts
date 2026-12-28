import { isEventTime, type UpcomingEvent } from "./calendar-client";

function escapeText(value: string) {
  return value.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
}

// iCalendar lines use a 75-octet limit, including the continuation space.
function fold(line: string) {
  const encoder = new TextEncoder();
  let size = 0;
  let result = "";
  for (const point of line) {
    const bytes = encoder.encode(point).length;
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += point;
    size += bytes;
  }
  return result;
}

function utc(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function calendarFile(event: UpcomingEvent & { status?: string }, now = new Date()) {
  if (event.status === "cancelled" || event.status === "completed") return null;
  if (!isEventTime(event.startTime) || !isEventTime(event.endTime)) return null;
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  if (!(end > start) || utc(start) === utc(end)) return null;

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VoteDine//Dining Events//EN",
    "BEGIN:VEVENT",
    "UID:" + escapeText(event.id) + "@votedine",
    "DTSTAMP:" + utc(now),
    "DTSTART:" + utc(start),
    "DTEND:" + utc(end),
    "SUMMARY:" + escapeText(event.title),
    ...(event.location ? ["LOCATION:" + escapeText(event.location)] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(fold).join("\r\n");
}
