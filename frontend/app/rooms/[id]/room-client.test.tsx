// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RoomClient from "./room-client";

const socketHarness = vi.hoisted(() => {
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  const socket = {
    on(event: string, handler: (payload: unknown) => void) {
      const current = listeners.get(event) ?? new Set<(payload: unknown) => void>();
      current.add(handler);
      listeners.set(event, current);
      return socket;
    },
    emit: vi.fn(),
    disconnect() {
      listeners.clear();
    },
  };

  return {
    socket,
    emit(event: string, payload: unknown) {
      for (const handler of listeners.get(event) ?? []) {
        handler(payload);
      }
    },
  };
});

vi.mock("socket.io-client", () => ({
  io: () => socketHarness.socket,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const roomPayload = {
  success: true,
  data: {
    name: "Friday Night",
    code: "room-1",
    members: [{ guestName: "Alex", isHost: true }],
    roomRestaurants: [
      {
        restaurant: {
          id: 1,
          name: "Sunset Tacos",
          cuisine: "Mexican",
          voteCount: 4,
        },
      },
    ],
  },
};

describe("room socket errors", () => {
  beforeEach(() => {
    socketHarness.socket.disconnect();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => roomPayload,
      })),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows a socket error inline and keeps the room on the page", async () => {
    render(<RoomClient id="room-1" />);

    expect(await screen.findByRole("heading", { name: "Friday Night" })).toBeTruthy();
    expect(screen.getByText("Sunset Tacos")).toBeTruthy();

    act(() => {
      socketHarness.emit("error", { message: "Failed to vote" });
    });

    expect(screen.getByRole("heading", { name: "Friday Night" })).toBeTruthy();
    expect(screen.getByText("Sunset Tacos")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Failed to vote");
    expect(screen.queryByRole("heading", { name: "Error" })).toBeNull();
  });
});
