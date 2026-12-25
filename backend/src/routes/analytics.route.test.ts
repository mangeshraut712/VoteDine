import Fastify, { FastifyInstance } from "fastify";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { analyticsRoutes } from "./analytics.js";

describe("analytics overview", () => {
  it("reports the cuisine with the most votes, not the largest catalog", async () => {
    const restaurant = {
      count: vi.fn(async () => 4),
      findMany: vi.fn(async () => []),
      groupBy: vi.fn(async () => [{ cuisine: "Italian", _count: { cuisine: 3 } }]),
    };
    const vote = {
      aggregate: vi.fn(async () => ({ _sum: { voteCount: 7 } })),
      groupBy: vi.fn(async () => []),
      findMany: vi.fn(async (args: { select?: { restaurant?: unknown } }) => {
        if (args.select?.restaurant) {
          return [
            { voteCount: 1, restaurant: { cuisine: "Italian" } },
            { voteCount: 1, restaurant: { cuisine: "Italian" } },
            { voteCount: 1, restaurant: { cuisine: "Italian" } },
            { voteCount: 4, restaurant: { cuisine: "Mexican" } },
          ];
        }
        return [];
      }),
    };
    const app: FastifyInstance = Fastify({ logger: false });
    app.decorate("prisma", {
      room: {
        count: vi.fn()
          .mockResolvedValueOnce(2)
          .mockResolvedValueOnce(1),
      },
      user: { count: vi.fn(async () => 1) },
      restaurant,
      vote,
    } as unknown as PrismaClient);
    await app.register(analyticsRoutes);

    const response = await app.inject({ method: "GET", url: "/overview" });

    expect(response.statusCode).toBe(200);
    expect(response.json().data.topCuisine).toBe("Mexican");
    expect(restaurant.groupBy).not.toHaveBeenCalled();
    await app.close();
  });
  it("returns the same top cuisine when tied vote rows arrive in a different order", async () => {
    const thai = { voteCount: 1, restaurant: { cuisine: "Thai" } };
    const italian = { voteCount: 2, restaurant: { cuisine: "Italian" } };
    let cuisineRows = [thai, italian, thai];
    const app: FastifyInstance = Fastify({ logger: false });
    app.decorate("prisma", {
      room: { count: vi.fn(async () => 1) },
      user: { count: vi.fn(async () => 1) },
      restaurant: { count: vi.fn(async () => 3), findMany: vi.fn(async () => []) },
      vote: {
        aggregate: vi.fn(async () => ({ _sum: { voteCount: 4 } })),
        groupBy: vi.fn(async () => []),
        findMany: vi.fn(async (args: { select?: { restaurant?: unknown } }) =>
          args.select?.restaurant ? cuisineRows : []),
      },
    } as unknown as PrismaClient);
    await app.register(analyticsRoutes);

    try {
      const first = await app.inject({ method: "GET", url: "/overview" });
      cuisineRows = [italian, thai, thai];
      const second = await app.inject({ method: "GET", url: "/overview" });
      expect(first.statusCode).toBe(200);
      expect(second.statusCode).toBe(200);
      expect([first.json().data.topCuisine, second.json().data.topCuisine])
        .toEqual(["Italian", "Italian"]);
    } finally {
      await app.close();
    }
  });

  it("omits restaurants whose votes were all retracted from topRestaurants", async () => {
    const app: FastifyInstance = Fastify({ logger: false });
    app.decorate("prisma", {
      room: { count: vi.fn(async () => 1) },
      user: { count: vi.fn(async () => 1) },
      restaurant: {
        count: vi.fn(async () => 2),
        findMany: vi.fn(async () => [
          { id: 1, name: "A", cuisine: "Italian" },
          { id: 2, name: "B", cuisine: "Mexican" },
        ]),
        groupBy: vi.fn(async () => []),
      },
      vote: {
        aggregate: vi.fn(async () => ({ _sum: { voteCount: 3 } })),
        groupBy: vi.fn(async () => [
          { restaurantId: 1, _sum: { voteCount: 3 } },
          { restaurantId: 2, _sum: { voteCount: 0 } },
        ]),
        findMany: vi.fn(async () => []),
      },
    } as unknown as PrismaClient);
    await app.register(analyticsRoutes);

    const response = await app.inject({ method: "GET", url: "/overview" });

    expect(response.statusCode).toBe(200);
    expect(response.json().data.topRestaurants.map((r: { name: string }) => r.name)).toEqual(["A"]);
    await app.close();
  });
});
