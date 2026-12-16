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
    connected: true, id: "s", data: {}, on: vi.fn(), emit: vi.fn(),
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
  expect(socket.emit).toHaveBeenCalledWith("room-presence", []);
  const peer = { ...socket, id: "peer", on: vi.fn(), emit: vi.fn() };
  io.on.mock.calls[0][1](peer);
  const joinPeer = peer.on.mock.calls.find(([name]) => name === "join-room")![1];
  await joinPeer({ roomId: "ABC12345" });
  expect(peer.emit).toHaveBeenCalledWith("room-presence", [expect.objectContaining({ socketId: "s" })]);
  socket.on.mock.calls.find(([name]) => name === "disconnecting")![1]();
  peer.emit.mockClear();
  await joinPeer({ roomId: "ABC12345" });
  expect(peer.emit).toHaveBeenCalledWith("room-presence", []);
});

it("applies a leave issued during an unfinished join before sending later rosters", async () => {
  const io = { use: vi.fn(), on: vi.fn() };
  const room = { id: "r", isActive: true };
  let finish!: (value: typeof room) => void;
  const slowLookup = new Promise<typeof room>((resolve) => { finish = resolve; });
  const findFirst = vi.fn().mockReturnValueOnce(slowLookup).mockResolvedValue(room);
  setupSocketHandlers(io as unknown as Server, { room: { findFirst } } as unknown as PrismaClient);
  const connect = (id: string) => {
    const socket = {
      id, connected: true, data: {}, on: vi.fn(), emit: vi.fn(),
      join: vi.fn(), leave: vi.fn(), to: () => ({ emit: vi.fn() }),
    };
    io.on.mock.calls[0][1](socket);
    const handler = (event: string) => socket.on.mock.calls.find(([name]) => name === event)![1];
    return { socket, join: handler("join-room"), leave: handler("leave-room") };
  };
  const first = connect("first");
  const joining = first.join({ roomId: "ABC12345" });
  await vi.waitFor(() => expect(findFirst).toHaveBeenCalled());
  const leaving = first.leave("ABC12345");
  await new Promise((resolve) => setImmediate(resolve));
  finish(room);
  await Promise.all([joining, leaving]);
  const next = connect("next");
  await next.join({ roomId: "ABC12345" });
  expect(next.socket.emit).toHaveBeenCalledWith("room-presence", []);
});
