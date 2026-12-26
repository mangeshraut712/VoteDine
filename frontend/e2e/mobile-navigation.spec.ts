import { expect, test } from "@playwright/test";

test.use({ locale: "es-ES", viewport: { width: 844, height: 360 }, serviceWorkers: "block" });

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? "http://localhost:3000").origin;
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await page.goto("/languages/");
  // Wait for the language provider to hydrate the static export.
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("the last mobile language stays reachable without losing the menu toggle", async ({ page }) => {
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  await toggle.click();
  const last = page.locator("#mobile-navigation").getByRole("button", { name: "FR", exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await expect(toggle).toBeInViewport();
  await last.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("mobile navigation closes on Escape and stays closed after desktop layout", async ({ page }) => {
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("#mobile-navigation")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 640 });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("moving focus to the page dismisses the open menu", async ({ page }) => {
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  await toggle.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator("#mobile-navigation input")).toBeFocused();
  const language = page.getByRole("main").getByRole("button", { name: /Español.*Spanish/ });
  await language.focus();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(language).toBeFocused();
});

test("an intermediate body focus does not swallow a language click", async ({ page }) => {
  await page.getByRole("button", { name: "Toggle menu" }).click();
  const menu = page.locator("#mobile-navigation");
  await menu.getByRole("searchbox").focus();
  // Simulate a browser returning focus to the document before the button's click.
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.addEventListener("mousedown", () => document.body.focus({ preventScroll: true }), {
      once: true,
    });
  });
  await menu.getByRole("button", { name: "FR", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(menu).toBeVisible();
});
