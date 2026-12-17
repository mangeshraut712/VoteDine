import Fastify, { FastifyInstance, FastifyRequest } from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { roomRoutes } from "./rooms.js";

const apps: FastifyInstance[] = [];

async function buildApp(prisma: unknown) {
  const app = Fastify({ logger: false });
  app.decorate("prisma", prisma as PrismaClient);
  app.decorateRequest("jwtVerify", async function (this: FastifyRequest) {
    const token = (this.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    if (token === "host") this.user = { id: 7, userId: 7, username: "ada" };
    else if (token === "guest") this.user = { id: 9, userId: 9, username: "sam" };
    else if (token === "no-id") this.user = { username: "nobody" } as never;
    else throw new Error("bad token");
  });
  await app.register(roomRoutes);
  apps.push(app);
  return app;
}

function prismaMock() {
  return {
    room: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "room-1", ...data })),
      findUnique: vi.fn(async (_query: unknown): Promise<Record<string, unknown> | null> => null),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "room-1", code: "FRIDAY01", ...data })),
    },
    roomMember: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 1, ...data })),
      findFirst: vi.fn(async (_query: unknown): Promise<Record<string, unknown> | null> => null),
    },
  };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("POST / (create room)", () => {
  it("creates an anonymous room with a generated 8-character code and no host", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/", payload: { name: "  Friday dinner  ", radius: 2000 } });
    expect(res.statusCode).toBe(201);
    const data = prisma.room.create.mock.calls[0]![0].data;
    expect(data.name).toBe("Friday dinner");
    expect(data.radius).toBe(2000);
    expect(data.code).toMatch(/^[0-9A-F]{8}$/);
    expect(data.members).toBeUndefined();
  });

  it("adds the signed-in creator as host", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    await app.inject({ method: "POST", url: "/", headers: { authorization: "Bearer host" }, payload: { name: "Lunch" } });
    expect(prisma.room.create.mock.calls[0]![0].data.members).toEqual({ create: [{ userId: 7, isHost: true }] });
  });

  it("refuses an invalid token instead of creating an anonymous room", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/", headers: { authorization: "Bearer forged" }, payload: { name: "Lunch" } });
    expect(res.statusCode).toBe(401);
    expect(prisma.room.create).not.toHaveBeenCalled();
  });

  it("retries the room code after a unique-constraint collision", async () => {
    const prisma = prismaMock();
    prisma.room.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { name: "PrismaClientKnownRequestError", code: "P2002" }));
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/", payload: { name: "Lunch" } });
    expect(res.statusCode).toBe(201);
    expect(prisma.room.create).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ name: "" }],
    [{ name: "x".repeat(101) }],
    [{ name: "Lunch", latitude: 91 }],
    [{ name: "Lunch", longitude: -181 }],
    [{ name: "Lunch", radius: 50 }],
    [{ name: "Lunch", radius: 1500.5 }],
  ])("rejects invalid room input %j", async (payload) => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/", payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe("Invalid input");
    expect(prisma.room.create).not.toHaveBeenCalled();
  });
});

describe("GET /:code", () => {
  it("rejects malformed codes before querying", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    for (const code of ["ABC", "FRIDAY0!", "FRIDAY012"]) {
      expect((await app.inject({ method: "GET", url: "/" + code })).statusCode).toBe(400);
    }
    expect(prisma.room.findUnique).not.toHaveBeenCalled();
  });

  it("looks the code up case-insensitively and returns 404 when missing", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "GET", url: "/friday01" });
    expect(res.statusCode).toBe(404);
    expect((prisma.room.findUnique.mock.calls[0]![0] as { where: unknown }).where).toEqual({ code: "FRIDAY01" });
  });

  it("only counts votes cast in this room", async () => {
    const prisma = prismaMock();
    prisma.room.findUnique.mockResolvedValueOnce({
      id: "room-1",
      code: "FRIDAY01",
      members: [],
      messages: [],
      roomRestaurants: [
        {
          id: 1,
          restaurant: {
            id: 3,
            name: "Taco Place",
            votes: [
              { roomId: "room-1", voteCount: 2 },
              { roomId: "room-2", voteCount: 5 },
              { roomId: "room-1", voteCount: 1 },
            ],
          },
        },
      ],
    });
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "GET", url: "/FRIDAY01" });
    expect(res.statusCode).toBe(200);
    const restaurant = res.json().data.roomRestaurants[0].restaurant;
    expect(restaurant.voteCount).toBe(3);
    expect(restaurant.votes).toEqual([
      { roomId: "room-1", voteCount: 2 },
      { roomId: "room-1", voteCount: 1 },
    ]);
  });
});

describe("POST /:code/join", () => {
  it("joins a signed-in user without a guest name", async () => {
    const prisma = prismaMock();
    prisma.room.findUnique.mockResolvedValueOnce({ id: "room-1", isActive: true });
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/FRIDAY01/join", headers: { authorization: "Bearer guest" } });
    expect(res.statusCode).toBe(200);
    expect(prisma.roomMember.create.mock.calls[0]![0].data).toEqual({ roomId: "room-1", userId: 9, guestName: undefined });
  });

  it("returns 404 for an unknown room and 400 for a closed one", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const missing = await app.inject({ method: "POST", url: "/FRIDAY01/join", payload: { guestName: "Sam" } });
    expect(missing.statusCode).toBe(404);

    prisma.room.findUnique.mockResolvedValueOnce({ id: "room-1", isActive: false });
    const closed = await app.inject({ method: "POST", url: "/FRIDAY01/join", payload: { guestName: "Sam" } });
    expect(closed.statusCode).toBe(400);
    expect(closed.json().message).toBe("Room is no longer active");
    expect(prisma.roomMember.create).not.toHaveBeenCalled();
  });

  it("maps a duplicate membership to 409", async () => {
    const prisma = prismaMock();
    prisma.room.findUnique.mockResolvedValueOnce({ id: "room-1", isActive: true });
    prisma.roomMember.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { name: "PrismaClientKnownRequestError", code: "P2002" }));
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/FRIDAY01/join", headers: { authorization: "Bearer guest" } });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe("Already joined this room");
  });

  it("rejects a token without a user id and an over-long guest name", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const noId = await app.inject({ method: "POST", url: "/FRIDAY01/join", headers: { authorization: "Bearer no-id" } });
    expect(noId.statusCode).toBe(401);
    const longName = await app.inject({ method: "POST", url: "/FRIDAY01/join", payload: { guestName: "x".repeat(51) } });
    expect(longName.statusCode).toBe(400);
    expect(prisma.room.findUnique).not.toHaveBeenCalled();
  });
});

describe("PATCH /:code/close", () => {
  it("lets the host close the room", async () => {
    const prisma = prismaMock();
    prisma.room.findUnique.mockResolvedValueOnce({ id: "room-1", isActive: true });
    prisma.roomMember.findFirst.mockResolvedValueOnce({ id: 1, isHost: true });
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "PATCH", url: "/FRIDAY01/close", headers: { authorization: "Bearer host" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.isActive).toBe(false);
    expect((prisma.roomMember.findFirst.mock.calls[0]![0] as { where: unknown }).where).toEqual({ roomId: "room-1", userId: 7, isHost: true });
  });

  it("forbids a non-host member and 404s an unknown room", async () => {
    const prisma = prismaMock();
    prisma.room.findUnique.mockResolvedValueOnce({ id: "room-1", isActive: true });
    const app = await buildApp(prisma);
    const forbidden = await app.inject({ method: "PATCH", url: "/FRIDAY01/close", headers: { authorization: "Bearer guest" } });
    expect(forbidden.statusCode).toBe(403);
    const missing = await app.inject({ method: "PATCH", url: "/FRIDAY01/close", headers: { authorization: "Bearer guest" } });
    expect(missing.statusCode).toBe(404);
    expect(prisma.room.update).not.toHaveBeenCalled();
  });
});
