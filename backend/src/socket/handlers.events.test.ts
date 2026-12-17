import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Server, Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import { setupSocketHandlers } from "./handlers.js";

vi.mock("../utils/logger.js", () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const ROOM = { id: "room-1", code: "FRIDAY01", isActive: true };
const dup = () => Object.assign(new Error("dup"), { name: "PrismaClientKnownRequestError", code: "P2002" });

function setup(prisma: Record<string, unknown>, userId?: number) {
  const broadcast = vi.fn();
  const io = { use: vi.fn(), on: vi.fn(), to: vi.fn(() => ({ emit: broadcast })) };
  setupSocketHandlers(io as unknown as Server, prisma as unknown as PrismaClient, (token) =>
    token === "good" ? { userId: 7 } : null,
  );
  const socket = {
    id: "s1",
    connected: true,
    data: userId ? { userId } : {},
    on: vi.fn(),
    emit: vi.fn(),
    to: vi.fn(() => ({ emit: vi.fn() })),
  };
  io.on.mock.calls[0]![1](socket as unknown as Socket);
  const handler = (event: string) =>
    socket.on.mock.calls.find(([name]) => name === event)![1] as (data: unknown) => Promise<void>;
  return { io, socket, broadcast, handler, middleware: io.use.mock.calls[0]![0] };
}

describe("socket auth middleware", () => {
  function run(token: unknown) {
    const { middleware } = setup({});
    const socket = { handshake: { auth: { token } }, data: {} as { userId?: number } };
    const next = vi.fn();
    middleware(socket, next);
    return { socket, next };
  }

  it("lets anonymous sockets through", () => {
    for (const token of [undefined, null, ""]) {
      const { next, socket } = run(token);
      expect(next).toHaveBeenCalledWith();
      expect(socket.data.userId).toBeUndefined();
    }
  });

  it("stores the user id for a valid token", () => {
    const { next, socket } = run("good");
    expect(next).toHaveBeenCalledWith();
    expect(socket.data.userId).toBe(7);
  });

  it("rejects invalid and non-string tokens", () => {
    for (const token of ["forged", 42]) {
      const { next } = run(token);
      expect(next.mock.calls[0]![0]).toBeInstanceOf(Error);
      expect((next.mock.calls[0]![0] as Error).message).toBe("Unauthorized");
    }
  });
});

describe("send-message", () => {
  let prisma: { room: { findFirst: ReturnType<typeof vi.fn> }; message: { create: ReturnType<typeof vi.fn> } };
  beforeEach(() => {
    prisma = {
      room: { findFirst: vi.fn().mockResolvedValue(ROOM) },
      message: { create: vi.fn(async ({ data }) => ({ id: 1, ...data })) },
    };
  });

  it("stores a trimmed message with the signed-in user and broadcasts it to the room", async () => {
    const { handler, io, broadcast } = setup(prisma, 7);
    await handler("send-message")({ roomId: "friday01", content: "  pizza?  " });
    expect(prisma.message.create.mock.calls[0]![0].data).toEqual({ roomId: "room-1", content: "pizza?", userId: 7, guestName: undefined });
    expect(io.to).toHaveBeenCalledWith("room-1");
    expect(broadcast).toHaveBeenCalledWith("new-message", expect.objectContaining({ content: "pizza?" }));
  });

  it("rejects invalid payloads and unknown rooms", async () => {
    const { handler, socket } = setup(prisma);
    await handler("send-message")({ roomId: "friday01", content: "   " });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Invalid message" });
    prisma.room.findFirst.mockResolvedValueOnce(null);
    await handler("send-message")({ roomId: "friday01", content: "hi" });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Room not found" });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("reports a storage failure", async () => {
    prisma.message.create.mockRejectedValueOnce(new Error("db"));
    const { handler, socket } = setup(prisma);
    await handler("send-message")({ roomId: "friday01", content: "hi" });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Failed to send message" });
  });
});

describe("vote", () => {
  function votePrisma(existing: { id: number; voteCount: number } | null) {
    return {
      room: { findFirst: vi.fn().mockResolvedValue(ROOM) },
      vote: {
        findFirst: vi.fn().mockResolvedValue(existing),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
        groupBy: vi.fn().mockResolvedValue([
          { restaurantId: 3, _sum: { voteCount: 4 } },
          { restaurantId: 5, _sum: { voteCount: 1 } },
        ]),
      },
    };
  }

  it("requires a signed-in user", async () => {
    const prisma = votePrisma(null);
    const { handler, socket } = setup(prisma);
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3 });
    expect(socket.emit).toHaveBeenCalledWith("error", { message: "Sign in to vote" });
    expect(prisma.room.findFirst).not.toHaveBeenCalled();
  });

  it("creates a first vote and broadcasts the restaurant total", async () => {
    const prisma = votePrisma(null);
    const { handler, broadcast } = setup(prisma, 7);
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3 });
    expect(prisma.vote.create.mock.calls[0]![0].data).toEqual({ userId: 7, restaurantId: 3, roomId: "room-1", voteCount: 1 });
    expect(broadcast).toHaveBeenCalledWith("vote-updated", expect.objectContaining({ restaurantId: 3, votes: 4 }));
  });

  it("updates an existing vote and never goes below zero", async () => {
    const prisma = votePrisma({ id: 9, voteCount: 0 });
    const { handler } = setup(prisma, 7);
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3, increment: -1 });
    expect(prisma.vote.update).toHaveBeenCalledWith({ where: { id: 9 }, data: { voteCount: 0 } });
  });

  it("refuses to remove a vote that does not exist", async () => {
    const prisma = votePrisma(null);
    const { handler, socket } = setup(prisma, 7);
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3, increment: -1 });
    expect(socket.emit).toHaveBeenCalledWith("error", { message: "No vote to remove" });
    expect(prisma.vote.create).not.toHaveBeenCalled();
  });

  it("rejects closed rooms and invalid payloads", async () => {
    const prisma = votePrisma(null);
    prisma.room.findFirst.mockResolvedValueOnce({ ...ROOM, isActive: false });
    const { handler, socket } = setup(prisma, 7);
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3 });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Room not found" });
    await handler("vote")({ roomId: "FRIDAY01", restaurantId: 3, increment: 2 });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Invalid vote" });
  });
});

describe("add-restaurant", () => {
  function addPrisma() {
    return {
      room: { findFirst: vi.fn().mockResolvedValue(ROOM) },
      restaurant: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }) => ({ id: 42, ...data })),
      },
      roomRestaurant: {
        create: vi.fn(async ({ data }) => ({ id: 1, ...data, restaurant: { id: data.restaurantId } })),
        findFirst: vi.fn().mockResolvedValue({ id: 1, restaurantId: 42 }),
      },
    };
  }

  it("creates an unknown restaurant by name and adds it to the room", async () => {
    const prisma = addPrisma();
    const { handler, broadcast } = setup(prisma, 7);
    await handler("add-restaurant")({ roomId: "FRIDAY01", name: " Taco Place " });
    expect(prisma.restaurant.findFirst.mock.calls[0]![0]).toEqual({ where: { name: { equals: "Taco Place", mode: "insensitive" } } });
    expect(prisma.restaurant.create).toHaveBeenCalledWith({ data: { name: "Taco Place" } });
    expect(prisma.roomRestaurant.create.mock.calls[0]![0].data).toEqual({ roomId: "room-1", restaurantId: 42, addedBy: 7 });
    expect(broadcast).toHaveBeenCalledWith("restaurant-added", expect.objectContaining({ restaurantId: 42 }));
  });

  it("reuses the restaurant another client created concurrently", async () => {
    const prisma = addPrisma();
    prisma.restaurant.create.mockRejectedValueOnce(dup());
    prisma.restaurant.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 77, name: "Taco Place" });
    const { handler } = setup(prisma);
    await handler("add-restaurant")({ roomId: "FRIDAY01", name: "Taco Place" });
    expect(prisma.roomRestaurant.create.mock.calls[0]![0].data.restaurantId).toBe(77);
  });

  it("re-broadcasts the existing entry when the restaurant is already in the room", async () => {
    const prisma = addPrisma();
    prisma.restaurant.findUnique.mockResolvedValueOnce({ id: 42, name: "Taco Place" });
    prisma.roomRestaurant.create.mockRejectedValueOnce(dup());
    const { handler, broadcast, socket } = setup(prisma);
    await handler("add-restaurant")({ roomId: "FRIDAY01", restaurantId: 42 });
    expect(prisma.roomRestaurant.findFirst).toHaveBeenCalledWith({
      where: { roomId: "room-1", restaurantId: 42 },
      include: { restaurant: true },
    });
    expect(broadcast).toHaveBeenCalledWith("restaurant-added", { id: 1, restaurantId: 42 });
    expect(socket.emit).not.toHaveBeenCalledWith("error", expect.anything());
  });

  it("reports an unknown restaurant id and an empty payload", async () => {
    const prisma = addPrisma();
    const { handler, socket } = setup(prisma);
    await handler("add-restaurant")({ roomId: "FRIDAY01", restaurantId: 999 });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Restaurant not found" });
    await handler("add-restaurant")({ roomId: "FRIDAY01" });
    expect(socket.emit).toHaveBeenLastCalledWith("error", { message: "Invalid restaurant" });
    expect(prisma.roomRestaurant.create).not.toHaveBeenCalled();
  });
});
