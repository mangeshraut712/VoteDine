import { expect, it, vi } from "vitest";
import type { Server, Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import { setupSocketHandlers } from "./handlers.js";

it("signals room readiness only after the adapter finishes joining", async () => {
  const io = { use: vi.fn(), on: vi.fn() };
  const prisma = { room: { findFirst: async () => ({ id: "r", isActive: true }) } };
  setupSocketHandlers(io as unknown as Server, prisma as unknown as PrismaClient);
  let finish!: () => void;
  const joined = new Promise<void>((resolve) => { finish = resolve; });
  const socket = {
    id: "s", data: {}, on: vi.fn(), emit: vi.fn(),
    join: vi.fn(() => joined), to: () => ({ emit: vi.fn() }),
  };
  io.on.mock.calls[0][1](socket as unknown as Socket);
  const join = socket.on.mock.calls.find(([name]) => name === "join-room")![1];
  const pending = join({ roomId: "ABC12345" });
  await vi.waitFor(() => expect(socket.join).toHaveBeenCalledWith("r"));
  expect(socket.emit).not.toHaveBeenCalled();
  finish();
  await pending;
  expect(socket.emit).toHaveBeenCalledWith("room-joined");
});
