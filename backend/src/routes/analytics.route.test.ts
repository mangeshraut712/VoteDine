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
