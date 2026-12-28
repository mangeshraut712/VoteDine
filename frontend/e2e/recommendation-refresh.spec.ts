import { expect, test } from '@playwright/test';

for (const moveAway of [false, true]) {
    test(`refresh keeps keyboard focus where the user left it (move away: ${moveAway})`, async ({ page }) => {
        let release!: () => void;
        const gate = new Promise<void>(resolve => { release = resolve; });
        let calls = 0;
        await page.route('**/api/recommendations', async route => {
            const n = ++calls;
            if (n > 1) await gate;
            const item = { id: '1', name: n === 1 ? 'Cafe A' : 'Cafe B', confidence: 0.8, insights: [] };
            await route.fulfill({ json: { success: true, data: { recommendations: [item] } } });
        });
        await page.goto('/ai-recommendations/');
        await page.getByRole('button', { name: 'Pick Cafe A' }).click();
        const refresh = page.getByRole('button', { name: 'Refresh' });
        await refresh.press('Enter');
        await expect(refresh).toBeDisabled();
        const clear = page.getByRole('button', { name: 'Clear' });
        if (moveAway) await clear.focus();
        else await page.keyboard.press('Enter');
        release();
        await expect(page.getByRole('heading', { name: 'Cafe B' })).toBeVisible();
        await expect(moveAway ? clear : refresh).toBeFocused();
        expect(calls).toBe(2);
    });
}
