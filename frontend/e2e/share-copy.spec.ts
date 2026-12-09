import { expect, test } from '@playwright/test';

for (const clipboard of ['denied', 'unavailable', 'allowed'] as const) {
    test(`share reports the clipboard result when ${clipboard}`, async ({ page }) => {
        await page.addInitScript((mode) => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: mode === 'unavailable' ? undefined : {
                    writeText: async (url: string) => {
                        if (mode === 'denied') {
                            throw new DOMException('Clipboard access denied', 'NotAllowedError');
                        }
                        document.body.dataset.copiedShareUrl = url;
                    },
                },
            });
        }, clipboard);
        const pageErrors: string[] = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));

        await page.goto('/share');
        await page.getByRole('button', { name: 'Copy Link', exact: true }).first().click();

        const status = page.getByRole('status');
        if (clipboard === 'allowed') {
            await expect(status).toHaveText('Link copied');
            await expect(page.locator('body')).toHaveAttribute('data-copied-share-url', page.url());
        } else {
            await expect(status).toContainText('Copy the link manually');
            await expect(page.getByRole('textbox', { name: 'Share URL' })).toHaveValue(page.url());
            await expect(page.getByText('Copied!', { exact: true })).toHaveCount(0);
        }
        expect(pageErrors).toEqual([]);
    });
}
