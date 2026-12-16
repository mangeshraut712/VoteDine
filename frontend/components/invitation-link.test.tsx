// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InvitationLink } from "./invitation-link";

vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

it.each([
  ["/rooms/abc12345", "/login?code=ABC12345"],
  ["/rooms/abc12345/?code=OTHER999", "/login?code=ABC12345"],
  ["/rooms/?code=abc12345", "/login?code=ABC12345"],
  ["/login?code=abc12345", "/login?code=ABC12345"],
  ["/rooms/bad/", "/login"],
  ["/search?code=abc12345", "/login"],
])("carries only room invitations from %s", (path, expected) => {
  window.history.replaceState(null, "", path);
  render(<InvitationLink href="/login">Sign in</InvitationLink>);
  expect(screen.getByRole("link").getAttribute("href")).toBe(expected);
});
