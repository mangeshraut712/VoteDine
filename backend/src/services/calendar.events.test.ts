import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { CalendarService } from "./calendar.js";
import { CalendarEventStatus, CalendarProvider } from "../types/calendar.js";

const row = {
  id: "evt-1",
  title: "Dinner",
  description: null,
  startTime: new Date("2026-12-20T13:00:00Z"),
  endTime: new Date("2026-12-20T14:00:00Z"),
  location: null,
  roomId: "room-uuid",
  userId: 7,
  status: "SCHEDULED",
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
};

function service(prisma: Record<string, unknown>) {
  Reflect.set(CalendarService, "instance", undefined);
  return CalendarService.getInstance(prisma as unknown as PrismaClient);
}

afterEach(() => {
  Reflect.set(CalendarService, "instance", undefined);
  vi.restoreAllMocks();
});

describe("CalendarService event mapping", () => {
  it("keeps the room link on listed events", async () => {
    const svc = service({ calendarEvent: { findMany: vi.fn().mockResolvedValue([row, { ...row, id: "evt-2", roomId: null }]) } });
    const events = await svc.getCalendarEvents(7, new Date("2026-12-01"), new Date("2026-12-31"));
    expect(events.map((e) => e.roomId)).toEqual(["room-uuid", undefined]);
    expect(events[0]).toMatchObject({ status: CalendarEventStatus.SCHEDULED, description: undefined, location: undefined });
  });

  it("keeps the room link on updated events and maps the stored status", async () => {
    const update = vi.fn().mockResolvedValue({ ...row, status: "cancelled" });
    const svc = service({ calendarEvent: { update } });
    const event = await svc.updateCalendarEvent("evt-1", { status: CalendarEventStatus.CANCELLED });
    expect(event).toMatchObject({ id: "evt-1", roomId: "room-uuid", status: CalendarEventStatus.CANCELLED });
    expect(update.mock.calls[0][0].where).toEqual({ id: "evt-1" });
  });

  it("falls back to scheduled for an unknown stored status", async () => {
    const svc = service({ calendarEvent: { findMany: vi.fn().mockResolvedValue([{ ...row, status: "weird" }]) } });
    const [event] = await svc.getCalendarEvents(7, new Date("2026-12-01"), new Date("2026-12-31"));
    expect(event!.status).toBe(CalendarEventStatus.SCHEDULED);
  });

  it("returns null or false instead of throwing when a write fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn().mockRejectedValue(new Error("db down"));
    const svc = service({ calendarEvent: { create: failing, update: failing, delete: failing } });
    await expect(svc.createCalendarEvent(7, "x", row.startTime, row.endTime, CalendarProvider.GOOGLE)).resolves.toBeNull();
    await expect(svc.updateCalendarEvent("evt-1", { title: "y" })).resolves.toBeNull();
    await expect(svc.deleteCalendarEvent("evt-1")).resolves.toBe(false);
  });
});

describe("CalendarService.createDiningEvent", () => {
  const provider = CalendarProvider.GOOGLE;

  it("stores the room's id, not its shareable code, and books one hour", async () => {
    const findUnique = vi.fn().mockResolvedValue({ id: "room-uuid" });
    const create = vi.fn().mockResolvedValue(row);
    const svc = service({ room: { findUnique }, calendarEvent: { create } });
    const start = new Date("2026-12-20T13:00:00Z");

    const event = await svc.createDiningEvent(7, "friday01", "Taco Place", start, provider);

    expect(findUnique).toHaveBeenCalledWith({ where: { code: "FRIDAY01" }, select: { id: true } });
    const data = create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      userId: 7,
      title: "Dining at Taco Place",
      roomId: "room-uuid",
      description: "VoteDine dining event for room friday01",
    });
    expect(data.endTime.getTime() - data.startTime.getTime()).toBe(3_600_000);
    expect(event?.roomId).toBe("room-uuid");
  });

  it("creates the event without a room link when the code is unknown", async () => {
    const create = vi.fn().mockResolvedValue({ ...row, roomId: null });
    const svc = service({ room: { findUnique: vi.fn().mockResolvedValue(null) }, calendarEvent: { create } });
    await svc.createDiningEvent(7, "GONE0000", "Taco Place", new Date(), provider);
    expect(create.mock.calls[0][0].data.roomId).toBeUndefined();
  });
});
