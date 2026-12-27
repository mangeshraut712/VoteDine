import { expect, test } from '@playwright/test';

test('long street names stay inside a narrow restaurant card', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const address1 = 'RosenheimerStraßeAmHauptbahnhofWestflügel';
    await page.route('**/api/restaurants/search?*', route => route.fulfill({
        json: { data: [{ id: '1', name: 'Test Cafe', location: { address1, city: 'München' } }] },
    }));

    await page.goto('/search/?q=cafe');
    const address = page.getByText(`${address1}, München`, { exact: true });
    await expect(address).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await address.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});
