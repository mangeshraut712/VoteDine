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
        await page.getByRole('button', { name: 'Copy Link', exact: true }).click();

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

for (const first of ['Copy Link', 'Copy link']) {
    test(`both copy controls share one pending write starting from ${first}`, async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {
                    writeText: (url: string) => {
                        const body = document.body;
                        if (body.dataset.firstUrl) {
                            body.dataset.retryUrl = url;
                            return Promise.resolve();
                        }
                        body.dataset.firstUrl = url;
                        return new Promise<void>((_, reject) => {
                            window.addEventListener('deny-copy', () => reject(new Error('Denied')), { once: true });
                        });
                    },
                },
            });
        });
        await page.goto('/share');
        const primary = page.getByRole('button', { name: 'Copy Link', exact: true });
        const quick = page.getByRole('button', { name: 'Copy link', exact: true });
        const status = page.getByRole('status');
        const trigger = first === 'Copy Link' ? primary : quick;
        await trigger.focus();
        await trigger.press('Enter');
        await expect(page.locator('body')).toHaveAttribute('data-first-url', page.url());
        const other = first === 'Copy Link' ? quick : primary;
        await expect(trigger).toBeFocused();
        await other.focus();
        await other.press('Enter');
        expect(await page.locator('body').getAttribute('data-retry-url')).toBeNull();
        await expect(primary).toBeDisabled();
        await expect(quick).toBeDisabled();
        await expect(status).toHaveText('Copying link…');
        await page.evaluate(() => window.dispatchEvent(new Event('deny-copy')));
        await expect(status).toContainText('Copy the link manually');
        await expect(page.getByRole('textbox', { name: 'Share URL' })).toHaveValue(page.url());
        await expect(primary).toBeEnabled();
        await expect(quick).toBeEnabled();
        await expect(other).toBeFocused();
        await other.press('Enter');
        await expect(page.locator('body')).toHaveAttribute('data-retry-url', page.url());
        await expect(status).toHaveText('Link copied');
    });
}

test('two activations in one task start only one clipboard write', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
                writeText: () => {
                    const body = document.body;
                    body.dataset.writes = String(Number(body.dataset.writes || 0) + 1);
                    return new Promise<void>(() => {});
                },
            },
        });
    });
    await page.goto('/share');
    await page.getByRole('button', { name: 'Copy Link', exact: true }).evaluate(button => {
        (button as HTMLButtonElement).click();
        (button as HTMLButtonElement).click();
    });
    await expect(page.getByRole('status')).toHaveText('Copying link…');
    expect(await page.locator('body').getAttribute('data-writes')).toBe('1');
});
