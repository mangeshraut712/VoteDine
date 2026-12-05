import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { socialShareRoutes } from "./social-share.js";

describe("social share links", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["room", { roomCode: "FRIDAY01" }, "rooms/FRIDAY01"],
    ["restaurant", { restaurantName: "Salt & Lime" }, "search?q=Salt%20%26%20Lime"],
    ["vote_result", { roomCode: "FRIDAY01" }, "rooms/FRIDAY01"],
  ])("keeps the configured app path in generated %s links", async (type, data, path) => {
    vi.stubEnv("FRONTEND_URL", "https://votedine.example/VoteDine/");
    const app = Fastify();
    try {
      await app.register(socialShareRoutes, { prefix: "/api/social/share" });
      const response = await app.inject({
        method: "POST",
        url: "/api/social/share",
        payload: { title: "Dinner", description: "Decide together", type, ...data },
      });

      expect(response.statusCode).toBe(200);
      const { content, platforms } = response.json();
      const url = `https://votedine.example/VoteDine/${path}`;
      expect(content.url).toBe(url);
      expect(platforms.copy_link).toBe(url);
      expect(new URL(platforms.facebook).searchParams.get("u")).toBe(url);
    } finally {
      await app.close();
    }
  });
});
