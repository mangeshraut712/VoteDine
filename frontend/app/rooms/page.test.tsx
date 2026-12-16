// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RoomsPage from "./page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ push: vi.fn() }),
}));

describe("room create and join errors", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
    vi.unstubAllGlobals();
  });

  it("prefills a valid invitation without submitting it", () => {
    window.history.replaceState(null, "", "/rooms/?code=abc12345");
    vi.stubGlobal("fetch", vi.fn());
    render(<RoomsPage />);
    expect(screen.getByDisplayValue("ABC12345")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ignores malformed invitation codes", () => {
    window.history.replaceState(null, "", "/rooms/?code=bad");
    render(<RoomsPage />);
    expect(screen.getByLabelText("Room Name")).toBeTruthy();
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
