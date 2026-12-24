import { expect, test } from "@playwright/test";

test("a registered user with blocked storage is directed to sign in with the invitation", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() { throw new DOMException("Storage disabled", "SecurityError"); },
    });
  });
  await page.route("**/api/users/register", route => route.fulfill({
    json: { success: true, data: { token: "fixture" } },
  }));
  await page.goto("/register?code=abcd1234");
  await page.getByLabel("Username").fill("fixture-user");
  await page.getByLabel("Password", { exact: true }).fill("fixture-value");
  await page.getByLabel("Confirm password").fill("fixture-value");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Account created");
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login?code=ABCD1234");
  await expect(page.getByRole("button", { name: "Sign Up" })).toHaveCount(0);
});
