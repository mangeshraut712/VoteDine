// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RoomsPage from "./page";

const push = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push }),
}));

describe("room create and join errors", () => {
  afterEach(() => {
    cleanup();
    push.mockClear();
    sessionStorage.removeItem("votedine.token");
    window.history.replaceState(null, "", "/");
    vi.unstubAllGlobals();
  });

  it.each(["a", "🍜"])("keeps an overlong room name editable and accepts 100 trimmed %s characters", async (character) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, data: { code: "FRIDAY01" } })));
    render(<RoomsPage />);
    const field = screen.getByLabelText<HTMLInputElement>("Room Name");
    const valid = character.repeat(100);
    fireEvent.change(field, { target: { value: valid + "x" } });
    fireEvent.submit(field.closest("form")!);
    expect(fetch).not.toHaveBeenCalled();
    expect(field.value).toBe(valid + "x");
    expect(screen.getByRole("alert").textContent).toContain("100");

    fireEvent.change(field, { target: { value: " " + valid + " " } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.submit(field.closest("form")!);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/FRIDAY01"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(["room12345", "room123", "roo!1234", "ß123456"])(
    "keeps the entire invalid code %s editable and accepts a correction",
    async (value) => {
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true })));
      render(<RoomsPage />);
      fireEvent.click(screen.getByRole("button", { name: "Join Room" }));
      const field = screen.getByLabelText<HTMLInputElement>("Room Code");
      expect(field.hasAttribute("maxlength")).toBe(false);
      fireEvent.change(field, { target: { value } });
      fireEvent.submit(field.closest("form")!);
      expect(fetch).not.toHaveBeenCalled();
      expect(field.value).toBe(value);
      expect(screen.getByRole("alert").textContent).toContain("8");

      fireEvent.change(field, { target: { value: " room1234 " } });
      expect(screen.queryByRole("alert")).toBeNull();
      fireEvent.submit(field.closest("form")!);
      await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/ROOM1234"));
      expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/rooms/ROOM1234");
    },
  );

  it("prefills a valid invitation without submitting it", () => {
    window.history.replaceState(null, "", "/rooms/?code=abc12345");
    vi.stubGlobal("fetch", vi.fn());
    render(<RoomsPage />);
    expect(screen.getByDisplayValue("ABC12345")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("opens a signed-out invitation without creating a saved guest membership", async () => {
    window.history.replaceState(null, "", "/rooms/?code=ABC12345");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true }))));
    render(<RoomsPage />);
    fireEvent.submit(screen.getByLabelText("Room Code").closest("form")!);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/ABC12345"));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/rooms/ABC12345");
  });

  it.each(["create", "lookup", "membership"])("ignores a late %s when a new invitation replaces the form", async (stage) => {
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { finish = resolve; });
    const success = () => new Response(JSON.stringify({ success: true, data: { code: "ABC12345" } }));
    const request = vi.fn().mockResolvedValue(success());
    if (stage === "membership") request.mockResolvedValueOnce(success());
    request.mockReturnValueOnce(pending);
    vi.stubGlobal("fetch", request);
    if (stage !== "create") {
      window.history.replaceState(null, "", "/rooms/?code=ABC12345");
      sessionStorage.setItem("votedine.token", "test-only");
    }
    const { rerender } = render(<RoomsPage />);
    const input = screen.getByLabelText(stage === "create" ? "Room Name" : "Room Code");
    if (stage === "create") fireEvent.change(input, { target: { value: "Friday" } });
    fireEvent.submit(input.closest("form")!);
    const expected = stage === "membership" ? 2 : 1;
    await waitFor(() => expect(request).toHaveBeenCalledTimes(expected));

    window.history.replaceState(null, "", "/rooms/?code=NEW12345");
    rerender(<RoomsPage />);
    await act(async () => { finish(success()); });
    expect(screen.getByDisplayValue("NEW12345")).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(expected);
    expect(push).not.toHaveBeenCalled();
  });

  it.each(["lookup", "membership"])("skips a late %s error after replacing the invitation", async (stage) => {
    let finish!: (body: object) => void;
    const body = new Promise<object>((resolve) => { finish = resolve; });
    const readBody = vi.fn(() => body);
    const request = vi.fn();
    if (stage === "membership") request.mockResolvedValueOnce(new Response(JSON.stringify({ success: true })));
    request.mockResolvedValueOnce({ ok: false, status: 503, json: readBody });
    vi.stubGlobal("fetch", request);
    window.history.replaceState(null, "", "/rooms/?code=ABC12345");
    sessionStorage.setItem("votedine.token", "test-only");
    const { rerender } = render(<RoomsPage />);
    fireEvent.submit(screen.getByLabelText("Room Code").closest("form")!);
    await waitFor(() => expect(readBody).toHaveBeenCalledTimes(1));

    window.history.replaceState(null, "", "/rooms/?code=NEW12345");
    rerender(<RoomsPage />);
    const staleMessage = vi.fn(() => "Previous room error");
    await act(async () => { finish({ get message() { return staleMessage(); } }); });
    expect(staleMessage).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByDisplayValue<HTMLInputElement>("NEW12345").readOnly).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("ignores malformed invitation codes", () => {
    window.history.replaceState(null, "", "/rooms/?code=bad");
    render(<RoomsPage />);
    expect(screen.getByLabelText("Room Name")).toBeTruthy();
  });

  it.each([
    ["Room Name", "Friday", "Join Room"],
    ["Room Code", "ABC12345", "Create Room"],
  ])("keeps the pending %s request with its form and allows a retry", async (label, value, otherTab) => {
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn()
      .mockReturnValueOnce(new Promise<Response>((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { code: "ABC12345" } }))));
    render(<RoomsPage />);
    if (label === "Room Code") fireEvent.click(screen.getByRole("button", { name: "Join Room" }));
    const input = screen.getByLabelText<HTMLInputElement>(label);
    fireEvent.change(input, { target: { value } });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    const switchTab = screen.getByRole<HTMLButtonElement>("button", { name: otherTab });
    fireEvent.click(switchTab);
    expect(screen.queryByLabelText(label)).toBe(input);
    expect(input.readOnly).toBe(true);
    expect(switchTab.disabled).toBe(true);
    fireEvent.submit(form);
    expect(fetch).toHaveBeenCalledTimes(1);

    finish(new Response(JSON.stringify({ message: "Please retry" }), { status: 503 }));
    expect((await screen.findByRole("alert")).textContent).toContain("Please retry");
    expect(input.value).toBe(value);
    expect(input.readOnly).toBe(false);
    expect(switchTab.disabled).toBe(false);
    fireEvent.submit(form);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/rooms/ABC12345"));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("clears a create failure when switching to the join tab", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 500,
        json: async () => ({ message: "Could not create the room" }),
      })),
    );

    render(<RoomsPage />);
    const roomName = screen.getByLabelText("Room Name");
    fireEvent.change(roomName, { target: { value: "Friday" } });
    const form = roomName.closest("form");
    if (!form) throw new Error("Room name field is not in a form");
    fireEvent.submit(form);

    expect((await screen.findByRole("alert")).textContent).toContain("Could not create the room");
    fireEvent.click(screen.getByRole("button", { name: "Join Room" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
