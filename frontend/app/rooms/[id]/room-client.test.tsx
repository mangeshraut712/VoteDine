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
    removeAllListeners() {
      listeners.clear();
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

  it.each(["a", "🍜"])("keeps an oversized suggestion editable until corrected (%s)", async (character) => {
    render(<RoomClient id="room-1" />);
    const input = await screen.findByLabelText<HTMLInputElement>("Restaurant name");
    act(() => socketHarness.emit("connect", {}));
    await act(async () => { socketHarness.emit("room-joined", {}); });
    const add = screen.getByLabelText("Add restaurant");
    const valid = character.repeat(100);
    const draft = `  ${valid}x  `;
    socketHarness.socket.emit.mockClear();
    fireEvent.change(input, { target: { value: draft } });
    fireEvent.click(add);
    expect(socketHarness.socket.emit).not.toHaveBeenCalled();
    expect(input.value).toBe(draft);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("100");

    fireEvent.change(input, { target: { value: `  ${valid}  ` } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(add);
    expect(socketHarness.socket.emit).toHaveBeenCalledWith("add-restaurant", {
      roomId: "room-1", name: valid,
    });
    expect(input.value).toBe("");
  });

  it("keeps closed results readable without live actions or a misleading join error", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      ...roomPayload, data: { ...roomPayload.data, isActive: false },
    })));
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    act(() => socketHarness.emit("error", { message: "Room not found" }));

    expect(screen.getByText("Voting closed")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.queryByText("Room not found")).toBeNull();
    expect(screen.queryByText("Show invitation QR code")).toBeNull();
    expect(screen.queryByLabelText("Restaurant name")).toBeNull();
    expect(screen.queryByLabelText("Add restaurant")).toBeNull();
    expect(screen.queryByLabelText("Upvote Sunset Tacos")).toBeNull();
    expect(screen.queryByLabelText("Downvote Sunset Tacos")).toBeNull();
  });

  it("checks the room after a rejected rejoin and shows the final snapshot", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByLabelText("Upvote Sunset Tacos");
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      ...roomPayload, data: { ...roomPayload.data, isActive: false, roomRestaurants: [] },
    })));
    act(() => socketHarness.emit("error", { message: "Room not found" }));

    expect(await screen.findByText("Voting closed")).toBeTruthy();
    expect(screen.getByText("No restaurants were added.")).toBeTruthy();
    expect(screen.queryByText("Room not found")).toBeNull();
    expect(screen.queryByLabelText("Add restaurant")).toBeNull();
  });

  it.each(["initial load", "refresh"])("rechecks a rejected join during %s", async (phase) => {
    if (phase === "refresh") {
      render(<RoomClient id="room-1" />);
      await screen.findByText("Sunset Tacos");
    }
    let finish!: (value: Response) => void;
    vi.mocked(fetch)
      .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        success: true, data: { ...roomPayload.data, isActive: false },
      })));
    if (phase === "initial load") render(<RoomClient id="room-1" />);
    else act(() => socketHarness.emit("room-joined", {}));

    await act(async () => {
      socketHarness.emit("error", { message: "Room not found" });
      finish(new Response(JSON.stringify(roomPayload)));
    });
    expect(screen.getByText("Voting closed")).toBeTruthy();
    expect(screen.queryByLabelText("Upvote Sunset Tacos")).toBeNull();
    expect(screen.queryByText("Room not found")).toBeNull();
  });

  it("replays buffered totals and keeps late writes visible without reopening voting", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    await act(async () => {
      socketHarness.emit("room-joined", {});
      socketHarness.emit("vote-updated", { restaurantId: 1, votes: 9 });
      socketHarness.emit("restaurant-added", { restaurant: { id: 2, name: "Pasta" } });
      finish(new Response(JSON.stringify({
        success: true, data: { ...roomPayload.data, isActive: false },
      })));
    });
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByText("Pasta")).toBeTruthy();
    act(() => {
      socketHarness.emit("vote-updated", { restaurantId: 2, votes: 11 });
      socketHarness.emit("restaurant-added", { restaurant: { id: 3, name: "Noodles" } });
      socketHarness.emit("user-joined", { guestName: "Late", socketId: "new" });
    });
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.getByText("Noodles")).toBeTruthy();
    expect(screen.queryByText("Late")).toBeNull();
    expect(screen.getByText("Voting closed")).toBeTruthy();
    expect(screen.queryByLabelText("Upvote Pasta")).toBeNull();
  });

  it.each([false, true])("refreshes closed totals on reconnect without rejoining (retry: %s)", async (retry) => {
    const snapshot = (voteCount: number, isActive: boolean) => new Response(JSON.stringify({
      success: true,
      data: {
        ...roomPayload.data, isActive,
        roomRestaurants: [{ restaurant: { id: 1, name: "Sunset Tacos", voteCount } }],
      },
    }));
    vi.mocked(fetch).mockResolvedValueOnce(snapshot(4, false));
    render(<RoomClient id="room-1" />);
    await screen.findByText("Voting closed");
    socketHarness.socket.emit.mockClear();
    act(() => socketHarness.emit("disconnect", {}));
    if (retry) vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    // Even a stale active flag must not restore live actions after closure.
    vi.mocked(fetch).mockResolvedValueOnce(snapshot(9, retry));
    act(() => socketHarness.emit("connect", {}));
    expect(fetch).toHaveBeenCalledTimes(2);
    if (retry) {
      fireEvent.click(await screen.findByRole("button", { name: "Retry refresh" }));
    }
    expect(await screen.findByText("9")).toBeTruthy();
    expect(socketHarness.socket.emit).not.toHaveBeenCalled();
    expect(screen.getByText("Voting closed")).toBeTruthy();
    expect(screen.queryByLabelText("Upvote Sunset Tacos")).toBeNull();
    expect(screen.queryByLabelText("Add restaurant")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["room-joined", "error"])("updates closed totals after a delayed %s", async (event) => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({
        success: true, data: { ...roomPayload.data, isActive: false },
      })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        success: true, data: { ...roomPayload.data, isActive: false, roomRestaurants: [
          { restaurant: { id: 2, name: "Late addition", voteCount: 9 } },
        ] },
      })));
    render(<RoomClient id="room-1" />);
    await screen.findByText("Voting closed");
    await act(async () => socketHarness.emit(event, { message: "Room not found" }));
    expect(screen.getByText("Late addition")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Upvote Late addition")).toBeNull();
  });

  it.each(["initial load", "refresh"])("keeps pending closed results when rechecking fails during %s", async (phase) => {
    if (phase === "refresh") {
      render(<RoomClient id="room-1" />);
      await screen.findByText("Sunset Tacos");
    }
    let finish!: (value: Response) => void;
    vi.mocked(fetch)
      .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("offline"));
    if (phase === "initial load") render(<RoomClient id="room-1" />);
    else act(() => socketHarness.emit("room-joined", {}));
    await act(async () => {
      socketHarness.emit("error", { message: "Room not found" });
      finish(new Response(JSON.stringify({
        success: true, data: { ...roomPayload.data, isActive: false },
      })));
    });
    expect(screen.getByText("Voting closed")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("refresh");
    expect(screen.queryByLabelText("Upvote Sunset Tacos")).toBeNull();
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

  it("keeps socket guests across a refresh and reconciles arrivals and departures", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    const sam = { guestName: "Sam", socketId: "s" };
    act(() => socketHarness.emit("user-joined", sam));
    expect(screen.getByText("Sam")).toBeTruthy();
    await act(async () => socketHarness.emit("room-joined", {}));
    expect(screen.getByText("Sam")).toBeTruthy();
    act(() => {
      socketHarness.emit("room-presence", [sam, { guestName: "Jo", socketId: "j" }]);
      socketHarness.emit("user-joined", sam);
    });
    expect(screen.getAllByText("Sam")).toHaveLength(1);
    expect(screen.getByText("Jo")).toBeTruthy();
    act(() => socketHarness.emit("user-left", { socketId: "s" }));
    expect(screen.queryByText("Sam")).toBeNull();
    act(() => socketHarness.emit("room-presence", []));
    expect(screen.queryByText("Jo")).toBeNull();
    expect(screen.getByText("Alex")).toBeTruthy();
  });

  it("counts a member only once when they join during the refresh", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      success: true,
      data: {
        ...roomPayload.data,
        members: [
          { guestName: "Alex" },
          { user: { id: 7, username: "Taylor" }, isHost: true },
        ],
      },
    })));
    await act(async () => {
      socketHarness.emit("room-joined", {});
      socketHarness.emit("user-joined", { socketId: "s", guestName: "Alex" });
      socketHarness.emit("user-joined", { socketId: "t", guestName: "Guest-7", userId: 7 });
    });
    expect(screen.getAllByText("Alex")).toHaveLength(1);
    expect(screen.getAllByText("Taylor")).toHaveLength(1);
    expect(screen.queryByText("Guest-7")).toBeNull();
    expect(screen.getByText("(2)")).toBeTruthy();
  });

  it("refreshes missed votes after rejoining and keeps newer socket updates", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    const snapshot = (voteCount: number) => new Response(JSON.stringify({
      success: true,
      data: {
        ...roomPayload.data,
        roomRestaurants: [
          { restaurant: { id: 1, name: "Sunset Tacos", voteCount } },
          { restaurant: { id: 2, name: "Pasta", voteCount: 13 } },
        ],
      },
    }));
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    act(() => {
      socketHarness.emit("disconnect", {});
      socketHarness.emit("connect", {});
      socketHarness.emit("room-joined", {});
      socketHarness.emit("vote-updated", { restaurantId: 1, votes: 17 });
      socketHarness.emit("restaurant-added", { restaurant: { id: 3, name: "Noodles" } });
    });
    await act(async () => { finish(snapshot(9)); });
    await screen.findByText("Pasta");
    expect(screen.getByText("13")).toBeTruthy();
    expect(screen.getByText("17")).toBeTruthy();
    expect(screen.getByText("Noodles")).toBeTruthy();
    expect(screen.queryByText("9")).toBeNull();
  });

  it("ignores a late room response from before the reconnect", async () => {
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    render(<RoomClient id="room-1" />);
    act(() => socketHarness.emit("room-joined", {}));
    await screen.findByText("Friday Night");
    await act(async () => { finish(new Response("missing", { status: 404 })); });
    expect(screen.getByText("Friday Night")).toBeTruthy();
  });

  it("keeps the current room and warns when a reconnect refresh fails", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    act(() => socketHarness.emit("room-joined", {}));
    expect((await screen.findByRole("alert")).textContent).toContain("refresh");
    expect(screen.getByText("Sunset Tacos")).toBeTruthy();
    act(() => socketHarness.emit("vote-updated", { restaurantId: 1, votes: 11 }));
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("refresh");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry refresh" }));
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each(["Upvote", "Downvote"])("keeps the room live when a guest tries to %s", async (direction) => {
    render(<RoomClient id="room-1" />);
    const input = await screen.findByLabelText<HTMLInputElement>("Restaurant name");
    act(() => socketHarness.emit("connect", {}));
    await act(async () => { socketHarness.emit("room-joined", {}); });
    fireEvent.change(input, { target: { value: "Draft cafe" } });
    socketHarness.socket.emit.mockClear();
    fireEvent.click(screen.getByLabelText(`${direction} Sunset Tacos`));

    expect(socketHarness.socket.emit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("Sign in to vote");
    expect(screen.getByLabelText("Restaurant name")).toBe(input);
    expect(input.value).toBe("Draft cafe");
    act(() => socketHarness.emit("vote-updated", { restaurantId: 1, votes: 17 }));
    expect(screen.getByText("17")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps room actions disabled until membership is confirmed after each connection", async () => {
    render(<RoomClient id="room-1" />);
    const input = await screen.findByLabelText<HTMLInputElement>("Restaurant name");
    fireEvent.change(input, { target: { value: "Garden Café" } });
    const add = screen.getByLabelText<HTMLButtonElement>("Add restaurant");
    const up = screen.getByLabelText<HTMLButtonElement>("Upvote Sunset Tacos");
    const down = screen.getByLabelText<HTMLButtonElement>("Downvote Sunset Tacos");
    const expectDisabled = (disabled: boolean) => {
      for (const button of [add, up, down]) expect(button.disabled).toBe(disabled);
    };

    expectDisabled(true);
    for (let attempt = 0; attempt < 2; attempt++) {
      act(() => socketHarness.emit("connect", {}));
      expectDisabled(true);
      expect(screen.queryByText("Live")).toBeNull();
      fireEvent.click(add);
      expect(input.value).toBe("Garden Café");
      await act(async () => { socketHarness.emit("room-joined", {}); });
      expect(screen.getByText("Live")).toBeTruthy();
      expectDisabled(false);
      if (!attempt) {
        act(() => socketHarness.emit("disconnect", {}));
        expectDisabled(true);
        expect(screen.getByText("4")).toBeTruthy();
      }
    }

    fireEvent.click(add);
    expect(socketHarness.socket.emit).toHaveBeenCalledWith("add-restaurant", {
      roomId: "room-1", name: "Garden Café",
    });
    expect(input.value).toBe("");
  });

  it("does not announce Live or submit a suggestion after a rejected join", async () => {
    render(<RoomClient id="room-1" />);
    const input = await screen.findByLabelText<HTMLInputElement>("Restaurant name");
    fireEvent.change(input, { target: { value: "Soup House" } });
    act(() => {
      socketHarness.emit("connect", {});
      socketHarness.emit("error", { message: "Failed to join room" });
    });
    fireEvent.click(screen.getByLabelText("Add restaurant"));
    expect(input.value).toBe("Soup House");
    expect(screen.queryByText("Live")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Failed to join room");
    expect(screen.getByText("Not connected")).toBeTruthy();
    await act(async () => {
      socketHarness.emit("connect", {});
      socketHarness.emit("room-joined", {});
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Live")).toBeTruthy();
    expect(input.value).toBe("Soup House");
  });

  it("retries a failed join on the same connection without submitting the draft", async () => {
    socketHarness.socket.emit.mockClear();
    render(<RoomClient id="room-1" />);
    const input = await screen.findByLabelText<HTMLInputElement>("Restaurant name");
    fireEvent.change(input, { target: { value: "Garden Café" } });
    act(() => socketHarness.emit("connect", {}));
    const firstJoin = socketHarness.socket.emit.mock.calls[0];
    expect(firstJoin?.[0]).toBe("join-room");

    for (const count of [2, 3]) {
      act(() => socketHarness.emit("error", { message: "Failed to join room" }));
      fireEvent.click(screen.getByRole("button", { name: "Retry join" }));
      expect(socketHarness.socket.emit).toHaveBeenCalledTimes(count);
      expect(socketHarness.socket.emit.mock.calls[count - 1]).toEqual(firstJoin);
      expect(screen.queryByRole("button", { name: "Retry join" })).toBeNull();
      expect(screen.getByLabelText<HTMLButtonElement>("Add restaurant").disabled).toBe(true);
    }

    await act(async () => { socketHarness.emit("room-joined", {}); });
    expect(screen.getByText("Live")).toBeTruthy();
    expect(input.value).toBe("Garden Café");
    expect(screen.getByLabelText<HTMLButtonElement>("Add restaurant").disabled).toBe(false);
  });

  it.each(["before", "after"])("can retry when the join fails %s a failed initial read", async (order) => {
    let finish!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    render(<RoomClient id="room-1" />);
    const failJoin = () => act(() => {
      socketHarness.emit("connect", {});
      socketHarness.emit("error", { message: "Failed to join room" });
    });
    if (order === "before") failJoin();
    await act(async () => { finish(new Response(null, { status: 503 })); });
    if (order === "after") failJoin();
    fireEvent.click(screen.getByRole("button", { name: "Retry join" }));
    await act(async () => { socketHarness.emit("room-joined", {}); });
    expect(screen.getByText("Live")).toBeTruthy();
    expect(screen.getByText("Sunset Tacos")).toBeTruthy();
  });

  it.each([true, false])("retries the room read after a successful join retry (active: %s)", async (isActive) => {
    socketHarness.socket.emit.mockClear();
    vi.mocked(fetch)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    render(<RoomClient id="room-1" />);
    await screen.findByText("Failed to load room");
    act(() => {
      socketHarness.emit("connect", {});
      socketHarness.emit("error", { message: "Failed to join room" });
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry join" }));
    await act(async () => { socketHarness.emit("room-joined", {}); });
    expect(screen.queryByRole("button", { name: "Retry join" })).toBeNull();

    let finish!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Retry loading room" }));
    expect(screen.getByText("Loading room...")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry loading room" })).toBeNull();
    act(() => socketHarness.emit("vote-updated", { restaurantId: 1, votes: 19 }));
    await act(async () => {
      finish(new Response(JSON.stringify({ ...roomPayload, data: { ...roomPayload.data, isActive } })));
    });
    expect(screen.getByText(isActive ? "Live" : "Voting closed")).toBeTruthy();
    expect(screen.getByText("19")).toBeTruthy();
    expect(Boolean(screen.queryByLabelText("Add restaurant"))).toBe(isActive);
    expect(socketHarness.socket.emit).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("withdraws manual join retry while disconnected", async () => {
    render(<RoomClient id="room-1" />);
    await screen.findByText("Sunset Tacos");
    act(() => {
      socketHarness.emit("connect", {});
      socketHarness.emit("error", { message: "Failed to join room" });
    });
    expect(screen.getByRole("button", { name: "Retry join" })).toBeTruthy();
    act(() => socketHarness.emit("disconnect", {}));
    expect(screen.queryByRole("button", { name: "Retry join" })).toBeNull();
    expect(screen.getByText("Connecting...")).toBeTruthy();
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

  it.each([true, false])("allows one pending room code copy and a retry (success=%s)", async (success) => {
    let settle!: () => void;
    const pending = new Promise<void>((resolve, reject) => {
      settle = success ? resolve : () => reject(new Error("Unavailable"));
    });
    const writeText = vi.fn().mockReturnValueOnce(pending).mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      render(<RoomClient id="room-1" />);
      const button = await screen.findByRole("button", { name: "Copy room code" });
      button.focus();
      fireEvent.click(button);
      fireEvent.click(button);
      expect(writeText).toHaveBeenCalledExactlyOnceWith("room-1");
      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(document.activeElement).toBe(button);
      await act(async () => { settle(); });
      expect(screen.getByText(success ? "Copied" : "Select the code to copy it manually.")).toBeTruthy();
      fireEvent.click(button);
      expect(await screen.findByText("Copied")).toBeTruthy();
      expect(writeText).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
    }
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
