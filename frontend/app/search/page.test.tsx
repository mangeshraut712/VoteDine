// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchPage from "./page";

const search = vi.hoisted(() => ({ query: "tacos" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => ({
    get: (key: string) => (key === "q" ? search.query : null),
  }),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));

const tacos = {
  id: "1",
  name: "Sunset Tacos",
  image_url: "",
  rating: 4.6,
  location: { address1: "12 Market St", city: "Philadelphia" },
  categories: [{ title: "Mexican" }],
  price: "$$",
};

function mockSearchFetch(failPizza: () => Promise<Response> | Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("term=pizza")) return failPizza();
      return {
        ok: true,
        json: async () => ({ data: [tacos] }),
      };
    }),
  );
}

async function showTacosThenSearchPizza() {
  const view = render(<SearchPage />);
  expect(await screen.findByText("Sunset Tacos")).toBeTruthy();
  search.query = "pizza";
  view.rerender(<SearchPage />);
  await waitFor(() => {
    expect(screen.getByRole("heading", { name: /Search results for "pizza"/ })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Could not search restaurants. Try again later.");
    expect(screen.queryByText("Sunset Tacos")).toBeNull();
  });
}

describe("search results after a failed request", () => {
  beforeEach(() => {
    search.query = "tacos";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("drops the previous restaurants when the next search responds with an error", async () => {
    mockSearchFetch(async () => ({
      ok: false,
      status: 500,
      json: async () => ({ message: "Search failed" }),
    }) as Response);

    await showTacosThenSearchPizza();
  });

  it("drops the previous restaurants when the next search rejects", async () => {
    mockSearchFetch(() => {
      throw new Error("network down");
    });

    await showTacosThenSearchPizza();
  });
});
