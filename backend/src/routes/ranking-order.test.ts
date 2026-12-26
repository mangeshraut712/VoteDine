import Fastify from "fastify";
import type { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { analyticsRoutes } from "./analytics.js";
import { voteRoutes } from "./votes.js";

it("breaks ties in the database before limiting restaurant and cuisine rankings", async () => {
  const app = Fastify({ logger: false });
  const count = async () => 0;
  const groupVotes = vi.fn().mockResolvedValue([]);
  const groupCuisines = vi.fn().mockResolvedValue([]);
  app.decorate("prisma", {
    room: { count },
    user: { count },
    restaurant: { count, findMany: async () => [], groupBy: groupCuisines },
    vote: {
      aggregate: async () => ({ _sum: { voteCount: 0 } }),
      groupBy: groupVotes,
      findMany: async () => [],
    },
  } as unknown as PrismaClient);
  await app.register(analyticsRoutes);
  await app.register(voteRoutes);
  try {
    for (const url of ["/leaderboard?limit=1", "/overview", "/cuisines"]) {
      expect((await app.inject({ method: "GET", url })).statusCode).toBe(200);
    }
    const orderBy = [{ _sum: { voteCount: "desc" } }, { restaurantId: "asc" }];
    expect(groupVotes).toHaveBeenNthCalledWith(1, expect.objectContaining({ orderBy, take: 1 }));
    expect(groupVotes).toHaveBeenNthCalledWith(2, expect.objectContaining({ orderBy, take: 5 }));
    expect(groupCuisines).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ _count: { cuisine: "desc" } }, { cuisine: "asc" }],
      take: 6,
    }));
  } finally {
    await app.close();
  }
});
