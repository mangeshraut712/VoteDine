import { expect, test } from '@playwright/test';

for (const votes of [[0, 1, 5, 10, 20, 50, 100], Array<number>(7).fill(0), Array<number>(7).fill(4)]) {
    test(`daily bars share a scale for ${votes.join(', ')}`, async ({ page }) => {
        const votingTrends = votes.map((count, i) => ({ date: `2030-01-0${i + 1}`, votes: count }));
        await page.route('**/api/analytics/overview', route => route.fulfill({
            json: { success: true, data: { votingTrends, topRestaurants: [] } },
        }));
        await page.goto('/analytics/');
        const bars = page.locator('.bg-primary[style*="height:"]');
        await expect(bars).toHaveCount(7);
        const heights = await bars.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
        const max = Math.max(...votes);
        const tallest = Math.max(...heights);
        if (max) expect(tallest).toBeGreaterThan(100);
        votes.forEach((count, i) => {
            expect(heights[i]).toBeCloseTo(max ? tallest * count / max : 0, 0);
        });
    });
}
