// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTH_TOKEN_KEY, authenticateRequest, readAuthToken, saveAuthToken, sessionTokenStorage } from "./auth-client";

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("authenticateRequest", () => {
  it("returns the API error message and stores a successful token", async () => {
    const denied = await authenticateRequest("/api/users/login", { username: "ada", password: "nope" }, vi.fn(async () => new Response(JSON.stringify({ success: false, message: "Invalid credentials" }), { status: 401 })));
    expect(denied).toEqual({ ok: false, message: "Invalid credentials" });

    const accepted = await authenticateRequest("/api/users/login", { username: "ada", password: "secret" }, vi.fn(async () => new Response(JSON.stringify({ success: true, data: { token: "jwt" } }), { status: 200 })));
    expect(accepted).toEqual({ ok: true, token: "jwt" });

    const storage = { getItem: vi.fn(() => "jwt"), setItem: vi.fn(), removeItem: vi.fn() };
    if (accepted.ok) saveAuthToken(storage, accepted.token);
    expect(storage.setItem).toHaveBeenCalledWith(AUTH_TOKEN_KEY, "jwt");
    expect(readAuthToken(storage)).toBe("jwt");
  });
});

describe("blocked or full storage", () => {
  const blocked = () => {
    throw new DOMException("The operation is insecure.", "SecurityError");
  };

  it("sessionTokenStorage returns the tab's storage, or null when reading it throws", () => {
    expect(sessionTokenStorage()).toBe(window.sessionStorage);
    vi.spyOn(window, "sessionStorage", "get").mockImplementation(blocked);
    expect(sessionTokenStorage()).toBeNull();
    expect(readAuthToken(sessionTokenStorage())).toBeNull();
  });

  it("saveAuthToken reports whether the token was stored", () => {
    expect(saveAuthToken(sessionTokenStorage(), "jwt")).toBe(true);
    expect(window.sessionStorage.getItem(AUTH_TOKEN_KEY)).toBe("jwt");
    expect(saveAuthToken(null, "jwt")).toBe(false);

    const full = {
      getItem: vi.fn(),
      removeItem: vi.fn(),
      setItem: vi.fn(() => {
        throw new DOMException("full", "QuotaExceededError");
      }),
    };
    expect(saveAuthToken(full, "jwt")).toBe(false);
  });
});
