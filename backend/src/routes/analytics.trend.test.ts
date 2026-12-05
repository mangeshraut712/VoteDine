import Fastify from "fastify";
import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { analyticsRoutes } from "./analytics.js";

describe("analytics trend days", () => {
  async function request(query: string) {
    const app = Fastify({ logger: false });
    const findMany = vi.fn().mockResolvedValue([]);
    app.decorate("prisma", { vote: { findMany } } as unknown as PrismaClient);
    try {
      await app.register(analyticsRoutes);
      const response = await app.inject({ method: "GET", url: `/trend${query}` });
      return { response, findMany };
    } finally {
      await app.close();
    }
  }

  it.each(["?days=3.5", "?days=7days", "?days=1e1", "?days=0", "?days=31"])(
    "rejects invalid ranges without querying votes (%s)",
    async (query) => {
      const { response, findMany } = await request(query);
      expect(response.statusCode).toBe(400);
      expect(findMany).not.toHaveBeenCalled();
    },
  );

  it.each([["", 7], ["?days=", 7], ["?days=1", 1], ["?days=30", 30]] as const)(
    "returns %s as a valid day window",
    async (query, days) => {
      const { response } = await request(query);
      expect(response.statusCode).toBe(200);
      expect(response.json().data).toHaveLength(days);
    },
  );
});
