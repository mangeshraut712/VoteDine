// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AIRecommendationsPage from "./page";

describe("AI recommendation choices", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const restaurant = (id: string, name: string) => ({
    id,
    name,
    description: "Lunch",
    confidence: 0.84,
    score: 0.8,
    insights: ["Fast seating"],
  });
  const ramen = restaurant("4", "Harbor Ramen");
  const tacos = restaurant("9", "Sunset Tacos");
  const results = (...recommendations: (typeof ramen)[]) => ({
    ok: true,
    json: async () => ({ success: true, data: { recommendations } }),
  });

  it("drops the previous picks when a refresh responds with an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(results(ramen))
        .mockResolvedValueOnce({ ok: false, status: 500 }),
    );

    render(<AIRecommendationsPage />);
    expect(await screen.findByText("Harbor Ramen")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => {
      expect(screen.queryByText("Harbor Ramen")).toBeNull();
      expect(
        screen.getByText(
          "No recommendations yet. Click refresh to get AI picks!",
        ),
      ).toBeTruthy();
    });
  });

  it.each([
    ["failed", { ok: false }],
    ["changed", results(tacos)],
  ] as const)(
    "does not revive a removed choice after a %s refresh",
    async (_, response) => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValueOnce(results(ramen))
          .mockResolvedValueOnce(response)
          .mockResolvedValueOnce(results(ramen)),
      );
      render(<AIRecommendationsPage />);
      await screen.findByRole("heading", { name: ramen.name });
      fireEvent.click(screen.getByRole("button", { name: /^Pick/ }));
      expect(screen.getByText(/Your pick/)).toBeTruthy();
      const refresh = screen.getByRole("button", { name: "Refresh" });
      fireEvent.click(refresh);
      await waitFor(() => expect(screen.queryByText(/Your pick/)).toBeNull());
      fireEvent.click(refresh);
      await screen.findByRole("heading", { name: ramen.name });
      expect(screen.queryByText(/Your pick/)).toBeNull();
    },
  );

  it("keeps a pick across reordering and returns focus to it on Clear", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(results(ramen, tacos))
        .mockResolvedValueOnce(results(tacos, ramen)),
    );
    render(<AIRecommendationsPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Pick Sunset Tacos" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    const pick = await screen.findByRole("button", {
      name: "Pick Sunset Tacos",
    });
    expect(pick.getAttribute("aria-current")).toBe("true");
    const clear = screen.getByRole("button", { name: "Clear" });
    clear.focus();
    fireEvent.click(clear);
    expect(document.activeElement).toBe(pick);
    expect(screen.queryByText(/Your pick/)).toBeNull();
  });

  it("keeps Clear effective while a refresh is pending", async () => {
    let finish!: (response: ReturnType<typeof results>) => void;
    const delayed = new Promise<ReturnType<typeof results>>((resolve) => {
      finish = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(results(ramen))
        .mockReturnValueOnce(delayed),
    );
    render(<AIRecommendationsPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Pick Harbor Ramen" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(
      screen.queryByRole("button", { name: "Pick Harbor Ramen" }),
    ).toBeNull();
    const clear = screen.getByRole("button", { name: "Clear" });
    clear.focus();
    fireEvent.click(clear);
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { level: 1 }),
    );
    finish(results(ramen));
    const pick = await screen.findByRole("button", {
      name: "Pick Harbor Ramen",
    });
    expect(pick.hasAttribute("aria-current")).toBe(false);
    expect(screen.queryByText(/Your pick/)).toBeNull();
  });
});
