// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CalendarCard from "./calendar-card";

vi.mock("@/lib/demo", () => ({ isDemoMode: false }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const events = Array.from({ length: 14 }, (_, i) => ({
  id: String(i),
  title: `Meal ${i + 1}`,
  startTime: "2030-01-10T17:00:00Z",
  endTime: "2030-01-10T18:00:00Z",
  location: "Test venue",
}));

it("shows more than three events and retries a failed page without losing the list", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ events: events.slice(10) }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  await screen.findByText("Meal 1");
  expect(screen.getByText("Meal 4")).toBeTruthy();
  expect(screen.queryByText("Meal 11")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show more events" }));
  await screen.findByRole("alert");
  expect(screen.getByText("Meal 10")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Meal 14");
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    "/api/calendar/events?limit=11&offset=0",
    "/api/calendar/events?limit=11&offset=10",
    "/api/calendar/events?limit=11&offset=10",
  ]);
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(14);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Show more events" })).toBeNull();
});

it("stops at an exact page boundary without a link back to the calendar", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ events: events.slice(0, 10) })));
  render(<CalendarCard />);
  await screen.findByText("Meal 10");
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("distinguishes cancelled, completed and ongoing dinners without guessing missing statuses", async () => {
  const rows = ["cancelled", "completed", "in_progress", "scheduled", undefined].map(
    (status, index) => ({ ...events[index], status }),
  );
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ events: rows })));
  render(<CalendarCard />);

  await screen.findByText("Meal 5");
  for (const name of ["Meal 1 Cancelled", "Meal 2 Completed", "Meal 3 In progress", "Meal 4", "Meal 5"]) {
    expect(screen.getByRole("heading", { level: 4, name })).toBeTruthy();
  }
});

it("updates a dinner's status when the next page repeats its id", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(Response.json({ events: [{ ...events[9], status: "cancelled" }, events[10]] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Show more events" }));
  await screen.findByText("Meal 11");
  expect(screen.getByRole("heading", { name: "Meal 10 Cancelled" })).toBeTruthy();
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(11);
});
