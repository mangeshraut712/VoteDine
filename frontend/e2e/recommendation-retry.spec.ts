import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

for (const failure of ["503", "offline", "invalid response"]) {
  test(`keeps the pick after ${failure} and clears it on an empty retry`, async ({ page }) => {
    let calls = 0;
    await page.route("**/api/recommendations", route => {
      calls++;
      if (calls === 2) {
        if (failure === "503") return route.fulfill({ status: 503 });
        if (failure === "offline") return route.abort();
        return route.fulfill({ json: { success: false } });
      }
      const recommendations = calls === 1
        ? [{ id: "1", name: "Cafe A", confidence: 0.8, insights: [] }]
        : [];
      return route.fulfill({ json: { success: true, data: { recommendations } } });
    });

    await page.goto("/ai-recommendations/");
    await page.getByRole("button", { name: "Pick Cafe A" }).click();
    const refresh = page.getByRole("button", { name: "Refresh" });
    await refresh.press("Enter");
    const main = page.getByRole("main");
    await expect(main.getByRole("alert")).toContainText("Refresh");
    await expect(refresh).toBeFocused();
    await expect(main.getByRole("status")).toContainText("Cafe A");
    await expect(main.getByRole("heading", { name: "Cafe A" })).toBeVisible();
    await refresh.press("Enter");
    await expect(main.getByText(/No recommendations yet/)).toBeVisible();
    await expect(main.getByRole("alert")).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Clear" })).toHaveCount(0);
    expect(calls).toBe(3);
  });
}

test("an initial failure offers a retry without claiming there are no picks", async ({ page }) => {
  await page.route("**/api/recommendations", route => route.fulfill({ status: 503 }));
  await page.goto("/ai-recommendations/");
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toContainText("Refresh");
  await expect(main.getByText(/No recommendations yet/)).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Refresh" })).toBeEnabled();
});

test("retrying with the same restaurant keeps the choice selected", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/recommendations", route => {
    if (++calls === 2) return route.fulfill({ status: 503 });
    const recommendations = [{ id: "1", name: "Cafe A", confidence: 0.8, insights: [] }];
    return route.fulfill({ json: { success: true, data: { recommendations } } });
  });
  await page.goto("/ai-recommendations/");
  const main = page.getByRole("main");
  const pick = main.getByRole("button", { name: "Pick Cafe A" });
  await pick.click();
  const refresh = main.getByRole("button", { name: "Refresh" });
  await refresh.press("Enter");
  await expect(main.getByRole("alert")).toBeVisible();
  await refresh.press("Enter");
  await expect(pick).toHaveAttribute("aria-current", "true");
  await expect(main.getByRole("alert")).toHaveCount(0);
  await expect(main.getByRole("status")).toContainText("Cafe A");
  expect(calls).toBe(3);
});
