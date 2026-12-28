import { expect, test } from "@playwright/test";

test.use({ locale: "fr-FR", serviceWorkers: "block" });

test("language settings update and persist the app language", async ({ page, baseURL }) => {
  const appOrigin = new URL(baseURL ?? "http://localhost:3000").origin;
  await page.route("**/*", (route) => {
    const request = new URL(route.request().url());
    return request.origin === appOrigin && !request.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
  });

  await page.goto("/languages");
  // The static page starts in English. Wait for the provider before clicking.
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.getByText("Español", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");

  await page.reload();
  await expect(page.getByRole("button", { name: /Español.*Spanish/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: /Deutsch/ })).toBeDisabled();

  await page.getByRole("button", { name: /Français.*French/ }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /On mange où \?/ })).toBeVisible();
});
