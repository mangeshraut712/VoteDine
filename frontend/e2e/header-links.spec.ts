import { expect, test } from "@playwright/test";

test.use({ locale: "fr-FR", viewport: { width: 1440, height: 840 }, serviceWorkers: "block" });

test("each header destination has one keyboard stop and preserves invitations", async ({ page, browserName }) => {
  await page.goto("/rooms?code=ROOM1234");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  const header = page.getByRole("banner");
  const signIn = header.getByRole("link", { name: "Sign In" });
  const create = header.getByRole("link", { name: "Create Room" });
  const account = header.getByRole("link", { name: "Account" });
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await expect(signIn).toHaveAttribute("href", "/login?code=ROOM1234");
  await expect(account).toHaveAttribute("href", "/login?code=ROOM1234");
  await signIn.focus();
  await page.keyboard.press(tab);
  await expect(create).toBeFocused();
  await page.keyboard.press(tab);
  await expect(account).toBeFocused();
  await expect(header.locator("a button")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 840 });
  await header.getByRole("button", { name: "Toggle menu" }).click();
  await expect(signIn).toHaveAttribute("href", "/login?code=ROOM1234");
  await signIn.focus();
  await page.keyboard.press(tab);
  await expect(create).toBeFocused();
  await expect(header.locator("a button")).toHaveCount(0);
});
