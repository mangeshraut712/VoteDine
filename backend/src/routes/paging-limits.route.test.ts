import Fastify, { FastifyInstance, FastifyRequest } from "fastify";
import { PrismaClient } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calendarRoutes } from "./calendar.js";
import { socialShareRoutes } from "./social-share.js";
import { CalendarService } from "../services/calendar.js";

async function buildApp(register: (app: FastifyInstance) => Promise<unknown>, prisma: unknown) {
  const app = Fastify({ logger: false });
  app.decorate("prisma", prisma as PrismaClient);
  app.decorate("jwt", {
    sign: () => "signed",
    options: {},
    verify: () => ({ userId: 7 }),
    decode: () => ({ userId: 7 }),
    lookupToken: () => "valid",
  } as unknown as FastifyInstance["jwt"]);
  app.decorateRequest("jwtVerify", async function (this: FastifyRequest) {
    this.user = { id: 7, userId: 7, username: "ada" };
  });
  await register(app);
  return app;
}

describe("route paging limits", () => {
  const apps: FastifyInstance[] = [];

  beforeEach(() => {
    Reflect.set(CalendarService, "instance", undefined);
  });

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("rejects a negative share analytics limit instead of dropping the last row", async () => {
    const app = await buildApp(async (instance) => {
      await instance.register(socialShareRoutes, { prefix: "/api/share" });
    }, {});
    apps.push(app);

    const negative = await app.inject({ method: "GET", url: "/api/share/analytics?limit=-1" });
    expect(negative.statusCode).toBe(400);

    const one = await app.inject({ method: "GET", url: "/api/share/analytics?limit=1" });
    expect(one.statusCode).toBe(200);
    expect(one.json().analytics).toHaveLength(1);
  });

  it("applies limit and offset to the upcoming calendar events", async () => {
    const day = 24 * 3600000;
    const events = Array.from({ length: 12 }, (_, index) => index + 1).map((n) => ({
      id: `e${n}`,
      title: `Dinner ${n}`,
      description: null,
      startTime: new Date(Date.now() + n * day),
      endTime: new Date(Date.now() + n * day + 3600000),
      location: null,
      status: "SCHEDULED",
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const calendarEvent = { findMany: vi.fn(async () => events) };
    const app = await buildApp((instance) => calendarRoutes(instance), { calendarEvent });
    apps.push(app);

    const defaults = await app.inject({
      method: "GET",
      url: "/events",
      headers: { authorization: "Bearer valid" },
    });
    expect(defaults.statusCode).toBe(200);
    expect(defaults.json().events).toHaveLength(10);
    expect(defaults.json().events[0].id).toBe("e1");

    const page = await app.inject({
      method: "GET",
      url: "/events?limit=1&offset=2",
      headers: { authorization: "Bearer valid" },
    });

    expect(page.statusCode).toBe(200);
    expect(page.json().events.map((event: { id: string }) => event.id)).toEqual(["e3"]);

    const bad = await app.inject({
      method: "GET",
      url: "/events?limit=0",
      headers: { authorization: "Bearer valid" },
    });
    expect(bad.statusCode).toBe(400);
  });
});
