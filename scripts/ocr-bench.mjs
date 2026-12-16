// OCR benchmark through the real UI: built site, real CSP, real file input.
//
//   node scripts/ocr-bench.mjs <receiptsDir> <baseUrl> [reportJson]
//
// receiptsDir/manifest.json lists { name, id } (synthetic) — real receipts use the same format with
// "real": true. Reports exact-match rate and silent-wrong rate (30 digits, wrong) separately, and
// whether the confirm step and a doubt mark stood in front of each silent-wrong case.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'tests/fixtures/synthetic';
const base = process.argv[3] ?? 'http://localhost:4173';
const out = process.argv[4];
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
const page = await ctx.newPage();
const external = [];
page.on('request', (r) => {
  if (!r.url().startsWith(base)) external.push(r.url());
});
await page.goto(base);

const rows = [];
for (const item of manifest) {
  await page.goto(base);
  const t0 = Date.now();
  await page.setInputFiles('input[type=file]', join(dir, item.name));
  let got = '';
  let checkSheet = false;
  let doubt = 0;
  let unconfirmed = false;
  let confirmEnabled = false;
  let refused = '';
  try {
    // Either the check sheet, or the app's own "couldn't find it" message (an honest answer, not a hang).
    await page.waitForSelector('h2#check-title, [role=alert]', { timeout: 60_000 });
    if ((await page.locator('h2#check-title').count()) === 0) {
      refused = (await page.locator('[role=alert]').first().innerText()).slice(0, 160);
      throw new Error('refused');
    }
    checkSheet = true;
    got = (await page.$$eval('.group-digits', (els) => els.map((e) => e.textContent ?? '').join(''))).replace(/[^0-9]/g, '');
    doubt = await page.locator('.d.doubt').count();
    unconfirmed = (await page.getByText('could not confirm these digits').count()) > 0;
    confirmEnabled = await page.getByRole('button', { name: 'These match' }).isEnabled();
  } catch {
    /* no check sheet: nothing read */
  }
  const ms = Date.now() - t0;
  const exact = got === item.id;
  const silentWrong = !exact && got.length === 30;
  rows.push({ name: item.name, real: !!item.real, expected: item.id, got, exact, silentWrong, checkSheet, refused, doubt, unconfirmed, confirmEnabled, ms, ...(item.dark !== undefined ? { dark: item.dark, wrap: item.wrap, spaced: item.spaced, jpeg: item.jpeg, decoy: item.decoy } : {}) });
  process.stdout.write(exact ? '.' : silentWrong ? 'W' : got ? 'x' : '0');
}
await browser.close();

function summary(list) {
  const n = list.length;
  const exact = list.filter((r) => r.exact).length;
  const sw = list.filter((r) => r.silentWrong);
  const times = list.map((r) => r.ms).sort((a, b) => a - b);
  return {
    n,
    exact,
    exactRate: n ? +(exact / n).toFixed(4) : null,
    silentWrong: sw.length,
    silentWrongRate: n ? +(sw.length / n).toFixed(4) : null,
    silentWrongFlagged: sw.filter((r) => r.doubt > 0 || r.unconfirmed).length,
    silentWrongBehindConfirm: sw.filter((r) => r.checkSheet).length,
    // Could the user tap "These match" on it at all? (An invalid code or date keeps the button disabled.)
    silentWrongConfirmable: sw.filter((r) => r.confirmEnabled).length,
    // The dangerous case: wrong, confirmable, and nothing on screen said to look closer.
    silentWrongConfirmableUnflagged: sw.filter((r) => r.confirmEnabled && r.doubt === 0 && !r.unconfirmed).length,
    nothingRead: list.filter((r) => !r.got).length,
    otherWrong: list.filter((r) => r.got && !r.exact && !r.silentWrong).length,
    medianMs: times[Math.floor(n / 2)] ?? null,
    p95Ms: times[Math.floor(n * 0.95)] ?? null,
  };
}
const report = {
  date: new Date().toISOString(),
  base,
  externalRequests: external,
  synthetic: summary(rows.filter((r) => !r.real)),
  real: summary(rows.filter((r) => r.real)),
  failures: rows.filter((r) => !r.exact),
};
console.log('\n' + JSON.stringify({ synthetic: report.synthetic, real: report.real, externalRequests: external.length }, null, 1));
if (out) writeFileSync(out, JSON.stringify({ ...report, rows }, null, 1));
if (external.length) process.exitCode = 1;
