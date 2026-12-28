import { expect, test } from "@playwright/test";

test.use({ locale: "fr-FR", viewport: { width: 1440, height: 840 }, serviceWorkers: "block" });

test("the language menu supports keyboard selection and cancellation", async ({ page }) => {
  await page.goto("/languages");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  const trigger = page.getByRole("button", { name: "Choose language" });
  await trigger.press("Enter");
  await expect(page.getByRole("menuitem", { name: "English" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Español" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");

  await trigger.press("ArrowDown");
  const english = page.getByRole("menuitem", { name: "English" });
  await expect(english).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(trigger).toBeFocused();
});
