// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    vi.unstubAllEnvs();
  });

  it("renders a local QR invitation under the configured site path", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/VoteDine");
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      ...roomPayload, data: { ...roomPayload.data, code: "ABC12345" },
    })));
    render(<RoomClient id="internal-room-id" />);
    fireEvent.click(await screen.findByText("Show invitation QR code"));
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      window.location.origin + "/VoteDine/rooms/?code=ABC12345"
    );
    expect(screen.getByTitle("Room invitation")).toBeTruthy();
    fireEvent.click(screen.getByText("Hide QR code"));
    expect(screen.queryByTitle("Room invitation")).toBeNull();
  });

  it("keeps the same guest name when the socket reconnects", async () => {
    socketHarness.socket.emit.mockClear();
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    act(() => {
      socketHarness.emit("connect", {});
      socketHarness.emit("disconnect", {});
      socketHarness.emit("connect", {});
    });
    const joins = socketHarness.socket.emit.mock.calls.filter(([name]) => name === "join-room");
    expect(joins).toHaveLength(2);
    const names = joins.map(([, payload]) => payload.guestName);
    expect(names[0]).toMatch(/^Guest-\d+$/);
    expect(new Set(names).size).toBe(1);
  });

  it("displays the invite code and recovers from denied clipboard access", async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      render(<RoomClient id="internal-id" />);
      expect(await screen.findByText("room-1")).toBeTruthy();
      const copy = screen.getByRole("button", { name: "Copy room code" });
      fireEvent.click(copy);
      expect(await screen.findByText(/copy it manually/)).toBeTruthy();
      expect(writeText).toHaveBeenCalledWith("room-1");
      fireEvent.click(copy);
      expect(await screen.findByText("Copied")).toBeTruthy();
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
    }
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

  it("clears the socket error after a later vote update", async () => {
    render(<RoomClient id="room-1" />);
    expect(await screen.findByRole("heading", { name: "Friday Night" })).toBeTruthy();

    act(() => {
      socketHarness.emit("error", { message: "Failed to vote" });
    });
    expect(screen.getByRole("alert").textContent).toContain("Failed to vote");

    act(() => {
      socketHarness.emit("vote-updated", { restaurantId: 1, votes: 9 });
    });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Friday Night" })).toBeTruthy();
  });

  it("clears the socket error after a restaurant is added", async () => {
    render(<RoomClient id="room-1" />);
    expect(await screen.findByRole("heading", { name: "Friday Night" })).toBeTruthy();

    act(() => {
      socketHarness.emit("error", { message: "Failed to add restaurant" });
    });
    expect(screen.getByRole("alert").textContent).toContain("Failed to add restaurant");

    act(() => {
      socketHarness.emit("restaurant-added", {
        restaurant: { id: 8, name: "Harbor Ramen", cuisine: "Japanese" },
      });
    });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Harbor Ramen")).toBeTruthy();
  });

  it("does not bring back a socket error after leaving the room and returning", async () => {
    const view = render(<RoomClient id="room-1" />);
    expect(await screen.findByRole("heading", { name: "Friday Night" })).toBeTruthy();

    act(() => {
      socketHarness.emit("error", { message: "Failed to vote" });
    });
    expect(screen.getByRole("alert").textContent).toContain("Failed to vote");

    view.rerender(<RoomClient id="room-2" />);
    expect(screen.queryByRole("alert")).toBeNull();

    view.rerender(<RoomClient id="room-1" />);
    expect(await screen.findByRole("heading", { name: "Friday Night" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
