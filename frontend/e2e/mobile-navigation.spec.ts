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

for (const [width, height] of [[844, 360], [390, 640], [320, 360]] as const) {
  test(`the last language and toggle stay reachable at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    if (width === 320) {
      // Model an additional row of controls above the menu.
      await page.addStyleTag({ content: "header > :first-child { padding-bottom: 40px; }" });
    }
    const toggle = page.getByRole("button", { name: "Toggle menu" });
    await toggle.click();
    const last = page.locator("#mobile-navigation").getByRole("button", { name: "FR", exact: true });
    // Scroll only the menu. Focusing the last item can scroll the page too,
    // masking a clipped bottom edge when the preview banner is visible.
    const panel = page.locator("#mobile-navigation");
    await expect(panel).toHaveCSS("overscroll-behavior-y", "contain");
    const pageTop = await page.evaluate(() => window.scrollY);
    await panel.hover();
    // Firefox caps each wheel event relative to the available panel height.
    await expect.poll(async () => {
      await page.mouse.wheel(0, 1600);
      return panel.evaluate(menu => menu.scrollHeight - menu.clientHeight - menu.scrollTop);
    }).toBeLessThanOrEqual(1);
    await expect.poll(() => last.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(
        rect.left + rect.width / 2, rect.top + rect.height / 2,
      ));
    })).toBe(true);
    await expect(last).toBeInViewport({ ratio: 0.99 });
    await expect(toggle).toBeInViewport();
    await page.mouse.wheel(0, 575);
    await last.click();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
}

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
  // Firefox puts the scrollable region itself in the tab order.
  if (await page.locator("#mobile-navigation").evaluate(panel => panel === document.activeElement)) {
    await page.keyboard.press("Tab");
  }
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

test("wheel scrolling reaches the page only when the open menu fits", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 932 });
  await page.getByRole("button", { name: "Toggle menu" }).click();
  const panel = page.locator("#mobile-navigation");
  await expect(panel).toHaveCSS("overscroll-behavior-y", "auto");
  await panel.hover();
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await page.setViewportSize({ width: 390, height: 480 });
  await expect(panel).toHaveCSS("overscroll-behavior-y", "contain");
  await page.setViewportSize({ width: 390, height: 932 });
  await expect(panel).toHaveCSS("overscroll-behavior-y", "auto");
});

test("the account and room controls fit when search is expanded on a laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Search restaurants" }).click();
  await expect(header.getByRole("searchbox")).toBeVisible();
  await expect(header.getByRole("link", { name: "Account" })).toBeInViewport({ ratio: 0.99 });
  await expect(header.getByRole("link", { name: "Create Room" })).toBeInViewport({ ratio: 0.99 });

  await page.setViewportSize({ width: 1100, height: 768 });
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  await toggle.click();
  await expect(page.locator("#mobile-navigation").getByRole("searchbox")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("#mobile-navigation")).toHaveCount(0);
  await expect(header.getByRole("link", { name: "Account" })).toBeInViewport({ ratio: 0.99 });
});
