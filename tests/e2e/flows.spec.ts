import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ID = '090405230626180003067844645188';
const RECEIPT_TEXT = `TRANSFER RECEIPT (SAMPLE)
Amount: ₦5,000.00
Transaction No: 260626180003067844645188123456
Date: 26 Jun 2023, 18:00:03
Session ID: ${ID}
Recipient: SAMPLE RECIPIENT`;

// Diagnostics for failures: CI keeps the HTML report as an artifact, but the job log is what is always
// readable, so a failed test prints the requests that never finished, the console and the page state.
const pending = new WeakMap<Page, Map<string, number>>();
const consoleLog = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const open = new Map<string, number>();
  const lines: string[] = [];
  pending.set(page, open);
  consoleLog.set(page, lines);
  const t0 = Date.now();
  page.on('request', (r) => open.set(`${r.method()} ${r.url()} [${r.resourceType()}]`, Date.now() - t0));
  const done = (r: { method(): string; url(): string; resourceType(): string }) => open.delete(`${r.method()} ${r.url()} [${r.resourceType()}]`);
  page.on('requestfinished', done);
  page.on('requestfailed', (r) => {
    done(r);
    lines.push(`requestfailed ${r.url()}: ${r.failure()?.errorText ?? ''}`);
  });
  page.on('console', (m) => lines.push(`console.${m.type()}: ${m.text()}`.slice(0, 300)));
  page.on('crash', () => lines.push('page crashed'));
});
test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const open = [...(pending.get(page) ?? new Map<string, number>())].map(([k, ms]) => `  ${k} (started at +${ms} ms)`);
  const state = await page.evaluate(() => `${document.readyState} ${location.href}`).catch((e: unknown) => `evaluate failed: ${String(e)}`);
  console.log(
    [`[diag] ${testInfo.project.name} › ${testInfo.title}`, `[diag] page: ${state}`, `[diag] unfinished requests (${open.length}):`, ...open, ...(consoleLog.get(page) ?? []).map((l) => `[diag] ${l}`)].join('\n'),
  );
});

/** Collect CSP violations and page errors; every test fails if any appear. */
async function guard(page: Page) {
  const problems: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('dialog', (d) => {
    problems.push('dialog: ' + d.message());
    d.dismiss();
  });
  const external: string[] = [];
  const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost:4174').origin;
  page.on('request', (r) => {
    if (!r.url().startsWith(origin + '/') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url());
  });
  return async () => {
    const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []).catch(() => []);
    expect(csp, 'CSP violations').toEqual([]);
    expect(problems, 'page errors / dialogs').toEqual([]);
    expect(external, 'requests to other origins').toEqual([]);
  };
}

async function pasteText(page: Page, text: string) {
  await page.getByRole('button', { name: 'Paste', exact: true }).click();
  const box = page.getByLabel('Paste the receipt text or just the session ID:');
  await box.fill(text);
  await page.getByRole('button', { name: 'Read it' }).click();
}

test('Case A: pasted receipt to a finished complaint', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, RECEIPT_TEXT);
  await expect(page.getByRole('heading', { name: 'Do these match your receipt?' })).toBeVisible();
  await expect(page.locator('.group-label').first()).toHaveText('Moniepoint Microfinance Bank');
  await expect(page.getByText('Mon 26 Jun 2023, 18:00:03 WAT').first()).toBeVisible();
  await expect(page.getByText('The time in the ID matches the time printed on your receipt.')).toBeVisible();
  // No complaint before confirmation.
  await expect(page.getByRole('heading', { name: /Complaint to/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.locator('.status')).toContainText('Overdue by');
  await expect(page.locator('.stamp')).toHaveText('OVERDUE');
  await expect(page.getByRole('heading', { name: 'Complaint to Moniepoint Microfinance Bank' })).toBeVisible();
  const preview = page.getByLabel('Complaint preview');
  await expect(preview).toContainText('Session ID: 090405 230626180003 067844645188');
  await expect(preview).toContainText('Amount: ₦5,000.00');
  await expect(preview).not.toContainText('10,000');
  await expect(preview).toContainText('lists this as an abuse: "A failed NIP transaction not reversed into customer\'s account within 24 hours"');
  // The status sheet's rule line quotes the original; only the CBN escalation rule (yellow copy) is still secondary.
  await expect(page.locator('.source', { hasText: 's.11, item 1' }).first()).toContainText("A failed NIP transaction not reversed into customer's account within 24 hours");
  await expect(page.locator('.source', { hasText: 's.11, item 1' }).first()).not.toContainText('secondary copy');
  await page.getByLabel('Your account number (optional)').fill('0123456789');
  await expect(preview).toContainText('******6789');
  await expect(preview).not.toContainText('0123456789');
  const href = await page.getByRole('link', { name: 'Open in email' }).getAttribute('href');
  expect(href).toMatch(/^mailto:\?subject=/); // no verified address yet: no guessed recipient
  expect(decodeURIComponent(href ?? '')).toContain('090405 230626180003 067844645188');
  expect((href ?? '').length).toBeLessThanOrEqual(1900);
  await expect(page.getByText(/will not guess one/)).toBeVisible();
  // Yellow copy is visibly locked, with the reason.
  await expect(page.getByText(/CBN expects you to try your bank first/)).toBeVisible();
  // Send, add a tracking number, download the calendar file.
  await page.getByRole('button', { name: 'I sent it', exact: true }).click();
  await page.getByLabel("Bank's tracking number").fill('CMP-1');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Add to calendar' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.ics$/);
  await expect(page.getByText(/Unlocks .* if it still isn't resolved/)).toBeVisible();
  // Undo instead of "are you sure".
  await page.getByRole('button', { name: 'Undo "I sent it"' }).click();
  await expect(page.getByRole('button', { name: 'I sent it', exact: true })).toBeVisible();
  await done();
});

test('Case B: recipient sees the warning and picks their own bank', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, ID);
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I was expecting it/ }).click();
  await expect(page.getByText('This does not prove money was sent.')).toBeVisible();
  await expect(page.getByText(/Do not release goods until your own bank app shows the credit/)).toBeVisible();
  await expect(page.locator('.status')).toContainText('Overdue by');
  await page.getByLabel('Your bank (where the money should land)').selectOption({ label: 'Kuda (Kuda Microfinance Bank)' });
  await expect(page.getByRole('heading', { name: 'Complaint to Kuda Microfinance Bank' })).toBeVisible();
  const preview = page.getByLabel('Complaint preview');
  await expect(preview).toContainText('Confirm whether you received this credit');
  await expect(preview).toContainText('From: Moniepoint Microfinance Bank');
  await done();
});

test('the sample can never send', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByText('SAMPLE').first()).toBeVisible();
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.locator('.status')).toHaveText(/^Overdue by 2 hours\./);
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open in email' }).click();
  await expect(page.getByText(/This is a sample, so nothing opens/)).toBeVisible();
  await expect(page.getByLabel('Complaint preview')).toContainText('SAMPLE. NOT A REAL COMPLAINT. DO NOT SEND.');
  await done();
});

test('?tour=1 walks 5 steps over the SAMPLE case and closes', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/?tour=1');
  const titles: string[] = [];
  for (let i = 0; i < 5; i++) {
    const title = page.locator('.driver-popover-title');
    await expect(title).toHaveText(new RegExp(`^${i + 1} of 5`));
    titles.push(await title.innerText());
    await page.locator('.driver-popover-next-btn').click();
  }
  expect(titles).toHaveLength(5);
  await expect(page.locator('.driver-popover')).toHaveCount(0);
  await expect(page.getByText('SAMPLE').first()).toBeVisible();
  await done();
});

test('unknown code still shows the time and continues to the manual bank pick', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, '080405230626180003067844645188');
  await expect(page.getByText('Code 080405 is not on our list yet.', { exact: false })).toBeVisible();
  await expect(page.locator('.group-label').nth(1)).toHaveText('Mon 26 Jun 2023, 18:00:03 WAT');
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.getByRole('heading', { name: 'Complaint to your bank' })).toBeVisible();
  await done();
});

test('editing a digit in place re-decodes and marks the change', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, '080405230626180003067844645188');
  await page.getByRole('button', { name: /Sending institution code/ }).click();
  const input = page.getByLabel('Sending institution code, 6 digits');
  await expect(input).toHaveAttribute('inputmode', 'numeric');
  await input.fill('090405');
  await input.press('Enter');
  await expect(page.locator('.group-label').first()).toHaveText('Moniepoint Microfinance Bank');
  await expect(page.locator('.d.changed')).toHaveCount(1);
  await done();
});

test('not a NIP ID, and too-short input, cannot be confirmed', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, '09040523062618000306784464518');
  await expect(page.getByText('We have 29 digits. A session ID has 30.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'These match' })).toBeDisabled();
  await done();
});

test('manual path without a session ID', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter the details yourself' }).click();
  await page.getByRole('button', { name: /^No, different banks/ }).click();
  await page.getByLabel('Bank it was sent from').selectOption({ label: 'GTBank (Guaranty Trust Bank)' });
  await page.getByLabel('Date').fill('2026-12-01');
  await page.getByLabel('Time (Nigerian time)').fill('10:22:03');
  await page.getByLabel('Reference or transaction number (optional)').fill('FT26120112345');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  const preview = page.getByLabel('Complaint preview');
  await expect(preview).toContainText('Reference: FT26120112345');
  await expect(preview).toContainText('Tue 1 Dec 2026, 10:22:03 WAT');
  await done();
});

test('manual path, same bank or app: explain that the NIP deadlines do not apply, and write no complaint', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Enter the details yourself' }).click();
  await page.getByRole('button', { name: /^Yes, the same bank or app/ }).click();
  await expect(page.getByRole('note')).toContainText('does not go through NIP');
  await expect(page.getByRole('note')).toContainText('in-app support');
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await expect(page.getByLabel('Date')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('button', { name: 'Choose receipt' })).toBeVisible();
  await done();
});

test('verified channels: an email fills the To: line, a form is offered too, each with its source', async ({ page }) => {
  const done = await guard(page);
  await page.clock.install({ time: new Date('2026-12-17T12:00:00Z') });
  await page.goto('/');
  // Test vector, not a real transfer: UBA's institution code, sent 1 Dec 2026 10:22:03 Lagos time.
  await pasteText(page, '000004261201102203000000000001');
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.getByLabel('Complaint preview')).toContainText('To: cfc@ubagroup.com');
  await expect(page.getByText(/Address from/)).toContainText(/checked \d{4}-\d{2}-\d{2}/);
  const form = page.getByRole('link', { name: /^Copy, then open .*form$/ });
  await expect(form).toHaveAttribute('href', 'https://ubagroup.com/help/contact-us/');
  await expect(form).toHaveAttribute('rel', 'noreferrer noopener');

  await page.goto('/');
  await pasteText(page, '090267261201102203000000000001'); // Kuda's code, same time: email only
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.getByLabel('Complaint preview')).toContainText('To: help@kuda.com');
  await expect(page.getByText(/Address from/)).toContainText(/checked \d{4}-\d{2}-\d{2}/);
  await expect(page.getByRole('link', { name: /^Copy, then open/ })).toHaveCount(0);
  await done();
});

test('inside 24 hours: advise waiting, show time left, and never say the time has passed', async ({ page }) => {
  const done = await guard(page);
  await page.clock.install({ time: new Date('2026-12-16T10:00:00Z') }); // 11:00 in Lagos
  await page.goto('/');
  await pasteText(page, '090405261216090000067844645188'); // sent 09:00 Lagos, 2 hours earlier
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await expect(page.locator('.stamp')).toHaveCount(0);
  await expect(page.getByRole('note')).toContainText(/The 24-hour window is still open: (22 hours|21 hours 59 minutes) left, until Thu 17 Dec, 09:00\./);
  await expect(page.getByRole('note')).toContainText("don't send the money again");
  const preview = page.getByLabel('Complaint preview');
  await expect(preview).toContainText('That time ends Thu 17 Dec 2026, 09:00:00 WAT.');
  await expect(preview).not.toContainText('has passed');
  await page.clock.fastForward(22 * 3600 * 1000 + 1000);
  await expect(preview).toContainText('That time has passed.');
  await expect(page.getByRole('note')).toHaveCount(0);
  await done();
});

test('escalation: locked, then unlocked after 3 days without a tracking number', async ({ page }) => {
  const done = await guard(page);
  await page.clock.install({ time: new Date('2026-12-16T10:00:00Z') });
  await page.goto('/');
  await pasteText(page, ID);
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await page.getByRole('button', { name: 'I sent it', exact: true }).click();
  await expect(page.getByText('Unlocks Sat 19 Dec, 11:00 if your bank hasn\'t given you a tracking number by then.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Letter to the CBN' })).toBeVisible();
  await expect(page.getByLabel('CBN letter preview')).toHaveCount(0);
  await page.clock.fastForward(72 * 3600 * 1000 + 30_000);
  await expect(page.getByText(/no tracking number within 3 days/)).toBeVisible();
  await expect(page.getByLabel('CBN letter preview')).toContainText('I am escalating a complaint against Moniepoint Microfinance Bank');
  await done();
});

test('hostile text is shown as text, and PINs are dropped', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  await pasteText(page, `<img src=x onerror=alert(1)><script>alert(2)</script>\nPIN: 1234\nSession ID: ${ID}`);
  await expect(page.getByText(/We removed a PIN from what you gave us/)).toBeVisible();
  await page.getByRole('button', { name: 'These match' }).click();
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await page.getByLabel('Who you sent it to').fill('<b>x</b>\r\nBcc: thief@example.com');
  const href = (await page.getByRole('link', { name: 'Open in email' }).getAttribute('href')) ?? '';
  expect(href).not.toMatch(/[\r\n]/);
  expect(href.split('?')[0]).toBe('mailto:');
  expect(href).not.toMatch(/&bcc=/i);
  await expect(page.getByLabel('Complaint preview')).toContainText('<b>x</b> Bcc: thief@example.com');
  await done();
});

test('files: wrong type, oversize and malformed are refused politely', async ({ page }) => {
  const done = await guard(page);
  await page.goto('/');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff, 0xfe]) });
  await expect(page.getByText(/This file is none of those/)).toBeVisible();
  await input.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1, 0x89) });
  await expect(page.getByText(/over 10 MB/)).toBeVisible();
  await input.setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nnot really a pdf') });
  await expect(page.getByText(/couldn't read that PDF/)).toBeVisible({ timeout: 30_000 });
  // A text file named .png is read as text, by its content.
  await input.setInputFiles({ name: 'actually-text.png', mimeType: 'image/png', buffer: Buffer.from(`Session ID: ${ID}`) });
  await expect(page.getByRole('heading', { name: 'Do these match your receipt?' })).toBeVisible();
  await done();
});

test('accessibility: no serious or critical axe issues on each stage', async ({ page }) => {
  const done = await guard(page);
  const scan = async (label: string) => {
    const r = await new AxeBuilder({ page }).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length})`)).toEqual([]);
  };
  await page.goto('/');
  await scan('drop');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await page.waitForTimeout(1200);
  await scan('check');
  await page.getByRole('button', { name: 'These match' }).click();
  await scan('side');
  await page.getByRole('button', { name: /^I sent it/ }).click();
  await scan('status + complaint');
  await page.goto('/privacy');
  await scan('privacy');
  await page.goto('/proof');
  await scan('proof');
  await done();
});

test('keyboard only: sample to complaint', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit does not tab to buttons by default');
  const done = await guard(page);
  await page.goto('/');
  const press = async (name: RegExp) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const label = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText ?? '');
      if (name.test(label)) return page.keyboard.press('Enter');
    }
    throw new Error('could not tab to ' + name);
  };
  await press(/^Try a sample$/);
  await expect(page.getByRole('button', { name: 'These match' })).toBeVisible();
  await press(/^These match$/);
  await press(/^I sent it/);
  await expect(page.getByLabel('Complaint preview')).toBeVisible();
  await done();
});
