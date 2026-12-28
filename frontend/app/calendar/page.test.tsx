// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CalendarPage from "./page";

vi.mock("@/lib/demo", () => ({ isDemoMode: false }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const dinner = {
  id: "abc",
  title: "Dinner",
  startTime: "2030-01-10T01:30:00+05:30",
  endTime: "2030-01-10T02:30:00+05:30",
  location: "Café, East",
};

it("offers a local calendar file for the selected dinner with UTC times", async () => {
  const request = vi.fn(async () => Response.json({ events: [
    { ...dinner, id: "other", title: "Lunch" }, dinner,
  ] }));
  vi.stubGlobal("fetch", request);
  render(<CalendarPage />);
  await screen.findByText("Dinner");
  const link = screen.getByRole("link", { name: /Download.*Dinner/ }) as HTMLAnchorElement;
  expect(link.download).toBe("votedine-abc.ics");
  const lunch = screen.getByRole("link", { name: /Download.*Lunch/ }) as HTMLAnchorElement;
  expect(lunch.download).toBe("votedine-other.ics");
  expect(link.href).toMatch(/^data:text\/calendar;charset=utf-8,/);
  const file = decodeURIComponent(link.href.slice(link.href.indexOf(",") + 1));
  expect(file).toContain("DTSTART:20300109T200000Z\r\nDTEND:20300109T210000Z");
  expect(file).toContain("SUMMARY:Dinner\r\nLOCATION:Café\\, East");
  expect(file).not.toContain("Lunch");
  expect(request).toHaveBeenCalledTimes(1);
});

it("has no export actions for cancelled, completed or invalid events", async () => {
  const events = [
    { ...dinner, status: "cancelled" },
    { ...dinner, id: "done", title: "Past", status: "completed" },
    { ...dinner, id: "bad", title: "Invalid", endTime: dinner.startTime },
  ];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ events })));
  render(<CalendarPage />);
  await screen.findByText("Past");
  expect(screen.queryAllByRole("button")).toHaveLength(0);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});
