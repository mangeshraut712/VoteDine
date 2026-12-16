import { expect, it } from "vitest";
import { invitationPath } from "./room-invite";

it("retains the invitation across sign-in and registration without forwarding unrelated parameters", () => {
  let url = new URL("https://example.org/rooms/?code=ab12345c&theme=dark");
  for (const path of ["/login", "/register", "/login", "/rooms"] as const) {
    url = new URL(invitationPath(path, url.searchParams.get("code")), url);
    expect(url.pathname + url.search).toBe(path + "?code=AB12345C");
  }
});

it("returns to the room list when there is no valid invitation", () => {
  for (const value of [null, "BAD", "abcdefgh&extra", "123456ß", "ABCDEFGH9"]) {
    expect(invitationPath("/rooms", value)).toBe("/rooms");
  }
});
