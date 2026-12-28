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
    "/api/calendar/events?limit=11&offset=10&afterStart=2030-01-10T17%3A00%3A00Z&afterId=9",
    "/api/calendar/events?limit=11&offset=10&afterStart=2030-01-10T17%3A00%3A00Z&afterId=9",
  ]);
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(14);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("button", { name: "Show more events" })).toBeNull();
});

it("keeps the previous page until a rolled-over calendar date is corrected", async () => {
  const bad = { ...events[10], startTime: "2030-02-29T17:00:00Z", endTime: "2030-03-01T18:00:00Z" };
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(Response.json({ events: [bad] }))
    .mockResolvedValueOnce(Response.json({ events: [events[10]] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Show more events" }));
  await screen.findByRole("alert");
  expect(screen.getByText("Meal 10")).toBeTruthy();
  expect(screen.queryByText("Meal 11")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("Meal 11");
  expect(request.mock.calls.slice(1).map(([url]) => url)).toEqual([
    "/api/calendar/events?limit=11&offset=10&afterStart=2030-01-10T17%3A00%3A00Z&afterId=9",
    "/api/calendar/events?limit=11&offset=10&afterStart=2030-01-10T17%3A00%3A00Z&afterId=9",
  ]);
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(11);
});

it.each(["2030-01-10T18:00:00+02:00", "2030-01-10T18:00:00+01:00"])(
  "preserves downloads and retries when an update ends at or before its start (%s)",
  async (endTime) => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
      .mockResolvedValueOnce(Response.json({ events: [events[10], { ...events[0], endTime }] }))
      .mockResolvedValueOnce(Response.json({ events: [events[10], {
        ...events[0], title: "Corrected", endTime: "2030-01-10T16:00:00-02:00",
      }] }));
    vi.stubGlobal("fetch", request);
    render(<CalendarCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Show more events" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("link", { name: /for Meal 1$/ })).toBeTruthy();
    expect(screen.queryByText("Meal 11")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("link", { name: /for Corrected$/ });
    expect(screen.getByText("Meal 11")).toBeTruthy();
    expect(request.mock.calls[2]).toEqual(request.mock.calls[1]);
  },
);

it("moves a repeated dinner to its new start time without duplicating it", async () => {
  const moved = { ...events[0], title: "Late dinner", startTime: "2030-01-10T15:00:00-05:00", endTime: "2030-01-10T21:00:00Z" };
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(Response.json({ events: [...events.slice(11), moved] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Show more events" }));
  await screen.findByText("Late dinner");
  const headings = screen.getAllByRole("heading", { level: 4 });
  expect(headings.at(-1)?.textContent?.trim()).toBe("Late dinner");
  expect(screen.queryByText("Meal 1")).toBeNull();
  expect(headings).toHaveLength(13);
});

it("applies corrections to a visible dinner in the lookahead without revealing new rows early", async () => {
  const later = Array.from({ length: 10 }, (_, i) => ({ ...events[0], id: 'later-' + i, title: 'Later ' + i }));
  const updated = { ...events[1], title: "Moved dinner", startTime: "2030-01-10T20:00:00Z", endTime: "2030-01-10T21:00:00Z" };
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(Response.json({ events: [...later, updated] }))
    .mockResolvedValueOnce(Response.json({ events: [updated, events[13]] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  const more = () => screen.getByRole("button", { name: "Show more events" });
  await screen.findByText("Meal 10");
  expect(screen.queryByText("Meal 11")).toBeNull();
  fireEvent.click(more());
  await screen.findByText("Later 9");
  expect(screen.queryByText("Meal 2")).toBeNull();
  expect(screen.getByText("Moved dinner")).toBeTruthy();
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(20);
  fireEvent.click(more());
  await screen.findByText("Meal 14");
  expect(screen.getAllByText("Moved dinner")).toHaveLength(1);
  expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(21);
});

it.each([false, true])("moves to the first new dinner unless focus left the calendar (away=%s)", async (away) => {
  let release!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { release = resolve; });
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockReturnValueOnce(pending);
  vi.stubGlobal("fetch", request);
  render(<><CalendarCard /><button>Other</button></>);
  const more = await screen.findByRole("button", { name: "Show more events" });
  more.focus();
  fireEvent.click(more);
  fireEvent.click(more);
  const other = screen.getByRole("button", { name: "Other" });
  if (away) other.focus();
  release(Response.json({ events: [events[9], ...events.slice(10)] }));
  const first = await screen.findByRole("heading", { name: "Meal 11" });
  expect(document.activeElement).toBe(away ? other : first);
  expect(request).toHaveBeenCalledTimes(2);
});

it("keeps Retry focused after failure and returns to the calendar if no new rows remain", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ events: events.slice(0, 11) }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ events: [] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  const more = await screen.findByRole("button", { name: "Show more events" });
  more.focus();
  fireEvent.click(more);
  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(document.activeElement).toBe(retry);
  fireEvent.click(retry);
  await screen.findByText("10 events shown");
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Calendar" }));
});

it("stops at an exact page boundary without a link back to the calendar", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ events: events.slice(0, 10) })));
  render(<CalendarCard />);
  await screen.findByText("Meal 10");
  expect(screen.getAllByRole("link")).toHaveLength(10);
  expect(document.querySelector('a[href="/calendar"]')).toBeNull();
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

it.each([1, 2, 10])("keeps the next dinner when %i earlier dinners end", async (expired) => {
  const rows = events.map((event, i) => ({ ...event, id: String(i).padStart(2, "0") }));
  const request = vi.fn().mockResolvedValueOnce(Response.json({ events: rows.slice(0, 11) }))
    .mockImplementation(async (url: string) => {
      const query = new URL(url, "https://example.test").searchParams;
      const remaining = rows.slice(expired);
      const after = query.get("afterId");
      const page = after ? remaining.filter(row => row.id > after) : remaining.slice(Number(query.get("offset")));
      return Response.json({ events: page });
    });
  vi.stubGlobal("fetch", request);
  render(<CalendarCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Show more events" }));
  await screen.findByText("Meal 11");
  expect(screen.getByText("Meal 14")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});
