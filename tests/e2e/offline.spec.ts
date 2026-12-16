import { test, expect } from '@playwright/test';
import { join } from 'node:path';

// A synthetic, unbranded SAMPLE receipt committed for this test (see scripts/gen-receipts.mjs).
const RECEIPT = join(import.meta.dirname, '..', 'fixtures', 'receipt-sample.png');
const EXPECTED = '100033240728163152092190300698';

test.describe('privacy and offline (Chromium: service worker + OCR)', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'service-worker request accounting is Chromium-only in Playwright');

  test('offline straight after the first visit still opens the app', async ({ context, page }) => {
    // The host answers /index.html with a 308 to /. The shell must be cached in a form a navigation can use.
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Try a sample' })).toBeVisible();
    await page.goto('/proof');
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test('after assets are cached, image to complaint makes zero network requests, and works offline', async ({ context, page }) => {
    test.setTimeout(180_000);
    // 1. First visit: install the service worker, then warm the OCR files with one read.
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.locator('input[type=file]').setInputFiles(RECEIPT);
    await expect(page.getByRole('heading', { name: 'Do these match your receipt?' })).toBeVisible({ timeout: 120_000 });

    // 2. Now count every response that did not come from the service worker's cache.
    const network: string[] = [];
    context.on('response', (r) => {
      if (!r.fromServiceWorker() && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) network.push(r.url());
    });
    await context.setOffline(true);

    await page.goto('/');
    await page.locator('input[type=file]').setInputFiles(RECEIPT);
    await expect(page.getByRole('heading', { name: 'Do these match your receipt?' })).toBeVisible({ timeout: 60_000 });
    const digits = (await page.$$eval('.group-digits', (els) => els.map((e) => e.textContent ?? '').join(''))).replace(/\D/g, '');
    expect(digits).toBe(EXPECTED);
    await page.getByRole('button', { name: 'These match' }).click();
    await page.getByRole('button', { name: /^I sent it/ }).click();
    await expect(page.getByLabel('Complaint preview')).toContainText('Session ID: 100033 240728163152 092190300698');

    // Requests the service worker itself made to the network would also show here.
    expect(network, 'requests that reached the network').toEqual([]);
  });
});
