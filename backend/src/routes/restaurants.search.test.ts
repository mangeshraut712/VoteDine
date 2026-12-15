import Fastify, { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { restaurantRoutes } from "./restaurants.js";

async function buildApp(restaurant: unknown) {
  const app = Fastify({ logger: false });
  app.decorate("prisma", { restaurant } as unknown as PrismaClient);
  await restaurantRoutes(app, {});
  return app;
}

describe("restaurant search database fallback", () => {
  const apps: FastifyInstance[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("applies offset and limit and reports the total number of matches", async () => {
    const restaurant = {
      findMany: vi.fn().mockResolvedValue([{ id: 21, name: "Pizza 21" }]),
      count: vi.fn().mockResolvedValue(57),
    };
    const app = await buildApp(restaurant);
    apps.push(app);

    const response = await app.inject({ method: "GET", url: "/search?term=pizza&limit=20&offset=20" });
    const body = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(restaurant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 20, take: 20, orderBy: { id: "asc" } }),
    );
    // count() must filter exactly like the page query, or the total will not match the pages
    const { where } = restaurant.findMany.mock.calls[0][0];
    expect(restaurant.count).toHaveBeenCalledWith({ where });
    expect(body.source).toBe("database");
    expect(body.total).toBe(57);
  });
});

describe("restaurant search database fallback defaults", () => {
  it("pages with the default limit when the client sends none", async () => {
    const restaurant = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    const app = await buildApp(restaurant);

    try {
      await app.inject({ method: "GET", url: "/search?term=pizza" });

      expect(restaurant.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 0, take: 20 }));
    } finally {
      await app.close();
    }
  });
});
