// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

describe("optional restaurant details", () => {
  beforeEach(() => {
    search.query = "rice";
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  async function showResult(details: {
    price?: string | null;
    rating?: number | null;
  }) {
    const data = [{ id: "1", name: "Test Kitchen", ...details }];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data })));
    render(<SearchPage />);
    await screen.findByRole("heading", { name: "Test Kitchen" });
  }

  it.each([{}, { price: null, rating: null }, { price: "  " }])(
    "does not invent a price or display an empty star for %o",
    async (details) => {
      await showResult(details);
      expect(screen.queryByText("$$")).toBeNull();
      expect(screen.getByText("Price unavailable")).toBeTruthy();
      expect(screen.getByText("Rating unavailable")).toBeTruthy();
    },
  );

  it.each([0, 4.5])(
    "preserves a supplied rating of %s and the actual price",
    async (rating) => {
      await showResult({ price: "$$$", rating });
      expect(screen.getByText("$$$")).toBeTruthy();
      expect(screen.getByText(String(rating))).toBeTruthy();
      expect(screen.queryByText(/^(Price|Rating) unavailable$/)).toBeNull();
    },
  );
});

describe("restaurant search term limit", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("blocks a long paste before navigation and accepts a corrected Unicode term", () => {
    search.query = "";
    render(<SearchPage />);
    const input = screen.getByRole<HTMLInputElement>("searchbox");
    const form = screen.getByRole("search");
    const pasted = "a".repeat(50000);
    fireEvent.input(input, { target: { value: pasted } });
    expect(fireEvent.submit(form)).toBe(false);
    expect(input.value).toBe(pasted);
    expect(input.validationMessage).toContain("100");
    const valid = "🍜".repeat(100);
    fireEvent.input(input, { target: { value: " ".repeat(50000) + valid } });
    expect(input.validity.valid).toBe(true);
    expect(fireEvent.submit(form)).toBe(true);
    expect(input.value).toBe(valid);
  });

  it.each(["a", "🍜"])("keeps an oversized %s query editable without sending it", async (unit) => {
    search.query = unit.repeat(101);
    const fetch = vi.fn().mockResolvedValue(Response.json({ data: [] }));
    vi.stubGlobal("fetch", fetch);
    const view = render(<SearchPage />);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("100 characters");
    const input = screen.getByRole("searchbox", { name: "Restaurant or cuisine" });
    expect((input as HTMLInputElement).value).toBe(search.query);
    expect(input.hasAttribute("maxlength")).toBe(false);

    search.query = " " + unit.repeat(100) + " ";
    view.rerender(<SearchPage />);
    await screen.findByText(/No restaurants found/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("term=" + encodeURIComponent(unit.repeat(100)) + "&"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("retires a pending request when the next query is too long", async () => {
    search.query = "tacos";
    const fetch = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal("fetch", fetch);
    const view = render(<SearchPage />);
    search.query = "a".repeat(101);
    view.rerender(<SearchPage />);
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ signal: expect.objectContaining({ aborted: true }) }),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Searching...")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("100 characters");
  });
});
