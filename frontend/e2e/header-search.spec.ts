import { expect, test } from "@playwright/test";

test.use({ locale: "fr-FR", viewport: { width: 1440, height: 840 }, serviceWorkers: "block" });

test("returning to header search cancels a pending dismissal", async ({ page }) => {
  await page.goto("/languages");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  const header = page.getByRole("banner");
  const toggle = header.getByRole("button", { name: "Search restaurants" });
  await toggle.click();
  const field = header.getByRole("searchbox");
  await field.fill("tacos");
  // Return within the same task so even a slow runner beats the blur timer.
  await field.evaluate((input: HTMLInputElement) => {
    input.blur();
    input.focus();
  });
  await page.waitForTimeout(350);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("tacos");
  await header.getByRole("button", { name: "Choose language" }).focus();
  await expect(toggle).toBeVisible();
});
