// Generate synthetic, unbranded transfer receipts watermarked SAMPLE, for OCR tests and the benchmark.
// They copy no bank's design. Each comes with its expected session ID in manifest.json.
//
//   node scripts/gen-receipts.mjs <outDir> <count> [seed]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] ?? 'tests/fixtures/synthetic';
const count = Number(process.argv[3] ?? 20);
let seed = Number(process.argv[4] ?? 20261216);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (a) => a[Math.floor(rand() * a.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');
const p2 = (n) => String(n).padStart(2, '0');

const CODES = ['000003', '000004', '000013', '000014', '090267', '090405', '100004', '100033'];
const FONTS = ['Arial, sans-serif', 'Helvetica, sans-serif', '"DejaVu Sans", sans-serif', '"Liberation Sans", sans-serif', 'Verdana, sans-serif', '"Courier New", monospace'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function receipt(i) {
  const y = 2023 + Math.floor(rand() * 4);
  const mo = 1 + Math.floor(rand() * 12);
  const d = 1 + Math.floor(rand() * 28);
  const h = Math.floor(rand() * 24);
  const mi = Math.floor(rand() * 60);
  const s = Math.floor(rand() * 60);
  const id = pick(CODES) + String(y).slice(2) + p2(mo) + p2(d) + p2(h) + p2(mi) + p2(s) + digits(12);
  const dark = rand() < 0.35;
  const wrap = rand() < 0.3;
  const spaced = !wrap && rand() < 0.2;
  const decoy = rand() < 0.6;
  const jpeg = rand() < 0.4;
  const font = pick(FONTS);
  const size = 13 + Math.floor(rand() * 6);
  const width = pick([360, 390, 412]);
  const amount = (Math.floor(rand() * 500) * 100 + 100).toLocaleString('en-NG');
  const shownId = wrap ? id.slice(0, 16) + '<br>' + id.slice(16) : spaced ? `${id.slice(0, 6)} ${id.slice(6, 18)} ${id.slice(18)}` : id;
  const fg = dark ? '#e9ecf5' : '#1d2333';
  const bg = dark ? '#151a26' : '#ffffff';
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:${bg};color:${fg};font-family:${font};font-size:${size}px;width:${width}px">
<div style="position:relative;padding:22px 18px;overflow:hidden">
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:72px;font-weight:700;opacity:.08;transform:rotate(-24deg)">SAMPLE</div>
<div style="font-weight:700;font-size:${size + 4}px;margin-bottom:4px">Transfer receipt</div>
<div style="opacity:.75;margin-bottom:16px">SAMPLE · generated for testing</div>
<div style="font-size:${size + 10}px;font-weight:700;margin-bottom:14px">₦${amount}.00</div>
<table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:${size}px"><col style="width:34%"><col>
<tr><td style="padding:6px 0;opacity:.75">Status</td><td style="text-align:right">Successful</td></tr>
<tr><td style="padding:6px 0;opacity:.75">Date</td><td style="text-align:right">${d} ${MONTHS[mo - 1]} ${y}, ${p2(h)}:${p2(mi)}:${p2(s)}</td></tr>
<tr><td style="padding:6px 0;opacity:.75">Recipient</td><td style="text-align:right">SAMPLE RECIPIENT</td></tr>
${decoy ? `<tr><td style="padding:6px 0;opacity:.75">Transaction No.</td><td style="text-align:right;word-break:break-all">${digits(4)}${String(y).slice(2)}${digits(24)}</td></tr>` : ''}
<tr><td style="padding:6px 0;opacity:.75;vertical-align:top">Session ID</td><td style="text-align:right;word-break:break-all">${shownId}</td></tr>
</table></div></body>`;
  return { id, html, jpeg, dark, wrap, spaced, decoy, width, quality: jpeg ? 45 + Math.floor(rand() * 45) : undefined, name: `r${String(i).padStart(3, '0')}.${jpeg ? 'jpg' : 'png'}` };
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: pick([1, 2, 2, 3]) });
const manifest = [];
for (let i = 0; i < count; i++) {
  const r = receipt(i);
  await page.setViewportSize({ width: r.width, height: 600 });
  await page.setContent(r.html);
  const el = await page.$('body > div');
  const overflow = await page.evaluate(() => Array.from(document.querySelectorAll('td')).some((td) => td.scrollWidth > td.clientWidth + 1));
  if (overflow) throw new Error(`receipt ${r.name} overflows its column: the image would be clipped`);
  await el.screenshot({ path: join(outDir, r.name), type: r.jpeg ? 'jpeg' : 'png', ...(r.jpeg ? { quality: r.quality } : {}) });
  const meta = { ...r, html: undefined };
  manifest.push(meta);
}
await browser.close();
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`wrote ${count} receipts to ${outDir}`);
