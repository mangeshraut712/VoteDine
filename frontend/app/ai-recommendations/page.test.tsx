// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AIRecommendationsPage from "./page";

describe("AI recommendations after a failed request", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("drops the previous picks when a refresh responds with an error", async () => {
    let fail = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (fail) {
          return {
            ok: false,
            status: 500,
            json: async () => ({ success: false, message: "unavailable" }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            success: true,
            data: {
              recommendations: [
                {
                  id: "4",
                  name: "Harbor Ramen",
                  description: "Quick savory bowls",
                  confidence: 0.84,
                  score: 0.8,
                  insights: ["Fast seating"],
                },
              ],
            },
          }),
        };
      }),
    );

    render(<AIRecommendationsPage />);
    expect(await screen.findByText("Harbor Ramen")).toBeTruthy();

    fail = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => {
      expect(screen.queryByText("Harbor Ramen")).toBeNull();
      expect(
        screen.getByText("No recommendations yet. Click refresh to get AI picks!"),
      ).toBeTruthy();
    });
  });
});
