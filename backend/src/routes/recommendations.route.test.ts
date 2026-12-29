import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { recommendationRoutes } from "./recommendations.js";

async function recommend(row: Record<string, unknown>, url = "/") {
  const app = Fastify({ logger: false });
  app.decorate("prisma", {
    restaurant: { findMany: vi.fn(async () => [row]) },
  } as unknown as PrismaClient);
  await app.register(recommendationRoutes);
  const response = await app.inject({ method: "GET", url });
  await app.close();
  return response;
}

describe("recommendations from the database", () => {
  it("does not print null for a restaurant with no cuisine or rating", async () => {
    // The add-restaurant socket handler creates rows with only a name.
    const response = await recommend({ id: 1, name: "Joe's Diner", cuisine: null, rating: null, price: null });

    expect(response.statusCode).toBe(200);
    const [pick] = response.json().data.recommendations;
    expect(pick.description).not.toContain("null");
  });

  it("still reports the rating for a rated restaurant", async () => {
    const response = await recommend({ id: 2, name: "Bistro 9", cuisine: "Bistro", rating: 4.6, price: "$$" });

    const [pick] = response.json().data.recommendations;
    expect(pick.description).toBe("A highly rated Bistro restaurant with 4.6 stars.");
  });

  it("does not claim that unfiltered picks are nearby", async () => {
    const row = { id: 4, name: "Cafe", address: "Philadelphia", cuisine: "Thai", rating: 4 };
    const local = (await recommend(row, "/?cuisine=Thai")).json().data;
    const away = (await recommend(row, "/?cuisine=Thai&location=Tokyo")).json().data;
    expect(away.request.location).toBe("Tokyo");
    expect(away.recommendations).toEqual(local.recommendations);
    expect(away.message).toContain("Location was not used");
    expect(away.message).not.toContain("Tokyo");
    expect(local.message).not.toContain("Location");
  });
});
