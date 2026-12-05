import Fastify from "fastify";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { voteRoutes } from "./votes.js";

describe("votes leaderboard", () => {
  it.each([
    { groups: [{ restaurantId: 1, _sum: { voteCount: 2 } }], expected: [{ restaurant: { id: 1 }, votes: 2 }] },
    { groups: [], expected: [] },
  ])("omits restaurants whose votes were retracted ($expected)", async ({ groups, expected }) => {
    const app = Fastify({ logger: false });
    const roomId = "123e4567-e89b-42d3-a456-426614174000";
    const groupBy = vi.fn().mockResolvedValue([...groups, { restaurantId: 2, _sum: { voteCount: 0 } }]);
    const findMany = vi.fn().mockResolvedValue([{ id: 1 }]);
    app.decorate("prisma", { vote: { groupBy }, restaurant: { findMany } } as unknown as PrismaClient);

    try {
      await voteRoutes(app, {});
      const response = await app.inject({ method: "GET", url: `/leaderboard?roomId=${roomId}&limit=5` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ success: true, data: expected });
      expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { roomId }, take: 5 }));
      if (groups.length) {
        expect(findMany).toHaveBeenCalledExactlyOnceWith({ where: { id: { in: [1] } } });
      } else {
        expect(findMany).not.toHaveBeenCalled();
      }
    } finally {
      await app.close();
    }
  });
});
