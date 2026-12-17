import Fastify, { FastifyInstance, FastifyRequest } from "fastify";
import bcrypt from "bcryptjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { userRoutes } from "./users.js";

type UserRow = { id: number; username: string; password: string; createdAt?: Date };

function prismaMock(existing: UserRow | null = null) {
  return {
    user: {
      findUnique: vi.fn(async (_query: unknown) => existing),
      create: vi.fn(async ({ data }: { data: { username: string; password: string } }) => ({
        id: 11,
        username: data.username,
        createdAt: new Date("2026-12-01T00:00:00Z"),
      })),
    },
  };
}

const apps: FastifyInstance[] = [];

async function buildApp(prisma: unknown, authed = false) {
  const app = Fastify({ logger: false });
  app.decorate("prisma", prisma as PrismaClient);
  app.decorate("jwt", {
    sign: (payload: { userId: number; username: string }) => "signed-" + payload.userId + "-" + payload.username,
  } as unknown as FastifyInstance["jwt"]);
  app.decorateRequest("jwtVerify", async function (this: FastifyRequest) {
    if (!authed) throw Object.assign(new Error("no auth"), { code: "FST_JWT_NO_AUTHORIZATION_HEADER", statusCode: 401 });
    this.user = { id: 7, userId: 7, username: "ada" };
  });
  await app.register(userRoutes);
  apps.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("POST /register", () => {
  it("creates the user with a bcrypt hash and returns a token", async () => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/register", payload: { username: "  ada_l  ", password: "secret1" } });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.user).toMatchObject({ id: 11, username: "ada_l" });
    expect(body.data.token).toBe("signed-11-ada_l");
    expect(JSON.stringify(body)).not.toContain("secret1");

    const stored = prisma.user.create.mock.calls[0]![0].data;
    expect(stored.username).toBe("ada_l");
    expect(stored.password).not.toBe("secret1");
    expect(await bcrypt.compare("secret1", stored.password)).toBe(true);
  });

  it("rejects an existing username without creating a user", async () => {
    const prisma = prismaMock({ id: 1, username: "ada", password: "x" });
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/register", payload: { username: "ada", password: "secret1" } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ success: false, message: "Username already exists" });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("maps a unique-constraint race (P2002) to the same 400", async () => {
    const prisma = prismaMock();
    prisma.user.create.mockRejectedValueOnce(Object.assign(new Error("dup"), { name: "PrismaClientKnownRequestError", code: "P2002" }));
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/register", payload: { username: "ada", password: "secret1" } });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe("Username already exists");
  });

  it.each([
    [{ username: "ab", password: "secret1" }],
    [{ username: "bad name", password: "secret1" }],
    [{ username: "ada", password: "12345" }],
    [{ username: "ada", password: "x".repeat(73) }],
    [{ username: "ada" }],
  ])("rejects invalid input %j with 400", async (payload) => {
    const prisma = prismaMock();
    const app = await buildApp(prisma);
    const res = await app.inject({ method: "POST", url: "/register", payload });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ success: false, message: "Invalid input" });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("POST /login", () => {
  it("returns the user and a token for the right password", async () => {
    const hash = await bcrypt.hash("secret1", 4);
    const app = await buildApp(prismaMock({ id: 5, username: "ada", password: hash }));
    const res = await app.inject({ method: "POST", url: "/login", payload: { username: "ada", password: "secret1" } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true, data: { user: { id: 5, username: "ada" }, token: "signed-5-ada" } });
  });

  it("gives the same 401 for a wrong password and an unknown user", async () => {
    const hash = await bcrypt.hash("secret1", 4);
    const wrong = await (await buildApp(prismaMock({ id: 5, username: "ada", password: hash })))
      .inject({ method: "POST", url: "/login", payload: { username: "ada", password: "nope123" } });
    const unknown = await (await buildApp(prismaMock(null)))
      .inject({ method: "POST", url: "/login", payload: { username: "ghost", password: "nope123" } });
    for (const res of [wrong, unknown]) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ success: false, message: "Invalid credentials" });
    }
  });

  it("rejects a stored password that is not a bcrypt hash", async () => {
    const app = await buildApp(prismaMock({ id: 5, username: "ada", password: "secret1" }));
    const res = await app.inject({ method: "POST", url: "/login", payload: { username: "ada", password: "secret1" } });
    expect(res.statusCode).toBe(401);
  });

  it("rejects malformed login input with 400", async () => {
    const app = await buildApp(prismaMock());
    const res = await app.inject({ method: "POST", url: "/login", payload: { username: "a" } });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe("Invalid input");
  });
});

describe("GET /me", () => {
  it("returns the signed-in user's profile", async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValueOnce({ id: 7, username: "ada", password: "never-selected" } as UserRow);
    const app = await buildApp(prisma, true);
    const res = await app.inject({ method: "GET", url: "/me" });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toMatchObject({ id: 7, username: "ada" });
    const query = prisma.user.findUnique.mock.calls[0]![0] as unknown as { where: unknown; select: Record<string, unknown> };
    expect(query.where).toEqual({ id: 7 });
    expect(query.select.password).toBeUndefined();
  });

  it("returns 404 when the account no longer exists", async () => {
    const app = await buildApp(prismaMock(null), true);
    const res = await app.inject({ method: "GET", url: "/me" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ success: false, message: "User not found" });
  });
});
