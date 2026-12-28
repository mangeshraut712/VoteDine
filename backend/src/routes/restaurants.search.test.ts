import axios from "axios";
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

describe("restaurant search addresses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(["database", "yelp"])("only displays supplied address lines from %s", async (source) => {
    const addresses = [null, "  ", "12 Pine", "12 Pine, Philadelphia", "7 Oak, Unit 3, Boston, MA"];
    const rows = addresses.map((address, id) => ({ id, address }));
    vi.stubEnv("YELP_API_KEY", source === "yelp" ? "test-only" : "");
    const get = vi.spyOn(axios, "get").mockResolvedValue({
      data: {
        businesses: rows.map(({ id, address }) => ({
          id: String(id),
          location: address ? { display_address: address.split(", ") } : null,
        })),
        total: rows.length,
      },
    });
    const app = await buildApp({
      findMany: vi.fn().mockResolvedValue(rows),
      count: vi.fn().mockResolvedValue(rows.length),
    });
    try {
      const response = await app.inject({ method: "GET", url: "/search" });
      const body = response.json();
      expect(body.source).toBe(source);
      expect(body.data.map((row: { location: unknown }) => row.location)).toEqual([
        {}, {}, { address1: "12 Pine" },
        { address1: "12 Pine", city: "Philadelphia" },
        { address1: "7 Oak", city: "Unit 3, Boston, MA" },
      ]);
      if (source === "yelp") {
        expect(get).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
          params: expect.objectContaining({ location: "Philadelphia" }),
        }));
      }
    } finally {
      await app.close();
    }
  });
});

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

describe("restaurant search term limit", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["a", "🍜"])("counts trimmed Unicode code points for %s", async (unit) => {
    vi.stubEnv("YELP_API_KEY", "");
    const restaurant = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    const app = await buildApp(restaurant);
    try {
      const request = (term: string) => app.inject({
        method: "GET",
        url: "/search?term=" + encodeURIComponent(term),
      });
      expect((await request(" " + unit.repeat(100) + " ")).statusCode).toBe(200);
      expect((await request(unit.repeat(101))).statusCode).toBe(400);
      expect(restaurant.findMany).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });
});
