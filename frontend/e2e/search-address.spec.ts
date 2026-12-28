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

test('a long paste stays editable and a corrected search reaches the URL', async ({ page }) => {
    await page.route('**/api/restaurants/search?*', route => route.fulfill({ json: { data: [] } }));
    await page.goto('/search/');
    const start = page.url();
    const term = page.getByRole('searchbox', { name: 'Restaurant or cuisine' });
    await term.fill('x'.repeat(50000));
    await term.press('Enter');
    await expect(term).toHaveJSProperty('validationMessage', 'Shorten your search to 100 Unicode code points or fewer.');
    expect(page.url()).toBe(start);
    await term.fill('  ' + '🍜'.repeat(100) + '  ');
    await term.press('Enter');
    await expect(page).toHaveURL(url => url.searchParams.get('q') === '🍜'.repeat(100));
});
