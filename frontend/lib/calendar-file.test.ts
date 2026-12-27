import { expect, it } from "vitest";
import { calendarFile } from "./calendar-file";

const event = {
  id: "a1",
  title: "Café; Dinner, Tea\\Coffee\r\n" + "🍜 रात ".repeat(20),
  location: "",
  startTime: "2030-01-10T20:00:00Z",
  endTime: "2030-01-10T21:00:00Z",
};

it("round trips folded multilingual text and keeps a stable event identifier", () => {
  const file = calendarFile(event, new Date("2030-01-01T10:00:00Z"))!;
  for (const line of file.split("\r\n")) {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  }
  expect(file.replace(/\r\n /g, "")).toContain(
    "SUMMARY:Café\\; Dinner\\, Tea\\\\Coffee\\n" + "🍜 रात ".repeat(20) + "\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
  );
  expect(file).toContain("UID:a1@votedine\r\nDTSTAMP:20300101T100000Z");
  expect(calendarFile({ ...event, status: "in_progress" })).toContain("UID:a1@votedine");
});

it("skips invalid intervals, including times identical at second precision", () => {
  for (const endTime of ["invalid", event.startTime, "2030-01-10T19:00:00Z", "2030-01-10T20:00:00.500Z"]) {
    expect(calendarFile({ ...event, endTime })).toBeNull();
  }
});

it("never shifts a nonexistent day into the following month in a download", () => {
  const invalid = { ...event, startTime: "2030-02-29T18:00:00Z", endTime: "2030-03-01T19:00:00Z" };
  expect(calendarFile(invalid)).toBeNull();
  expect(calendarFile({ ...event, endTime: "2030-04-31T00:30:00Z" })).toBeNull();
  expect(calendarFile({
    ...event, startTime: "2032-02-29T23:30:00-0400", endTime: "2032-03-01T00:30:00-04:00",
  })).toContain("DTSTART:20320301T033000Z\r\nDTEND:20320301T043000Z");
});
