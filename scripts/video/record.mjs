// Records the real app for the demo videos: drives Chromium through the flow, paced to the
// narration, and saves every screencast frame with its timestamp.
//
//   node scripts/video/record.mjs demo    <out-dir> [base-url]
//   node scripts/video/record.mjs offline <out-dir> [base-url]
//
// Serve a production build first (npm run build && node scripts/serve.mjs dist). Nothing here
// changes the app: overlays (tap rings, highlight boxes) are drawn by this script on top of it.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { loadNarration, timing, wordAt, LEAD, TAIL } from './timing.mjs';

const [which, outDir, base = 'http://localhost:4173'] = process.argv.slice(2);
if (!['demo', 'offline'].includes(which) || !outDir) {
  console.error('usage: record.mjs demo|offline <out-dir> [base-url]');
  process.exit(2);
}
const narration = loadNarration();
const lines = narration[which];
const line = (id) => lines.find((l) => l.id === id);
const PUBLIC_ID = '090405230626180003067844645188'; // sample from the project brief (credited to Monnify's docs; not found there on 17 Dec 2026)
const RECEIPT = 'tests/fixtures/receipt-sample.png'; // synthetic, unbranded, watermarked SAMPLE

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'frames'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 432, height: 576 }, deviceScaleFactor: 2.5 });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const frames = [];
let recording = false;
cdp.on('Page.screencastFrame', async (f) => {
  if (recording) {
    const name = `f${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(join(outDir, 'frames', name), Buffer.from(f.data, 'base64'));
    frames.push({ name, t: f.metadata.timestamp });
  }
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});

const sleep = (ms) => page.waitForTimeout(Math.max(0, ms));
const marks = [];
const events = [];

// ---- overlays drawn by the recorder (CSSOM only, so the app's CSP is untouched) ----
async function ring(locator, ms = 1800) {
  const box = await locator.boundingBox();
  if (!box) return;
  await page.evaluate(({ box, ms }) => {
    const d = document.createElement('div');
    Object.assign(d.style, {
      position: 'fixed', left: `${box.x - 6}px`, top: `${box.y - 6}px`, width: `${box.width + 12}px`,
      height: `${box.height + 12}px`, border: '3px solid #e5486f', borderRadius: '10px', zIndex: 99999,
      pointerEvents: 'none', boxSizing: 'border-box',
    });
    document.body.appendChild(d);
    d.animate([{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 250, fill: 'forwards' });
    setTimeout(() => d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => d.remove()), ms);
  }, { box, ms });
}

async function tapMark(locator) {
  const box = await locator.boundingBox();
  if (!box) return;
  await page.evaluate(({ x, y }) => {
    const d = document.createElement('div');
    Object.assign(d.style, {
      position: 'fixed', left: `${x - 22}px`, top: `${y - 22}px`, width: '44px', height: '44px', borderRadius: '50%',
      background: 'rgba(229,72,111,0.35)', border: '2px solid #e5486f', zIndex: 99999, pointerEvents: 'none',
    });
    document.body.appendChild(d);
    d.animate([{ transform: 'scale(0.4)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 650, fill: 'forwards' }).finished.then(() => d.remove());
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

async function tap(locator) {
  await locator.scrollIntoViewIfNeeded();
  await tapMark(locator);
  await sleep(280);
  await locator.click();
}

async function scrollTo(locator, block = 'start') {
  await locator.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), block);
  await sleep(900);
}

/** One narration line: picture for LEAD, voice for its duration, then TAIL. Actions run alongside. */
async function say(id, actions = async () => {}) {
  const seg = line(id);
  const { duration } = timing(seg);
  const t0 = Date.now();
  marks.push({ id, t: t0 / 1000 });
  const voice = t0 + LEAD * 1000;
  const at = (sec) => sleep(voice + sec * 1000 - Date.now());
  const word = (prefix, nth) => at(wordAt(seg, prefix, nth));
  await actions({ at, word });
  await sleep(voice + (duration + TAIL) * 1000 - Date.now());
}

async function start() {
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1440, everyNthFrame: 1 });
  recording = true;
  await sleep(300);
}

// ---------------------------------------------------------------------------------------------
if (which === 'demo') {
  await page.goto(base + '/');
  await page.getByRole('button', { name: 'Paste', exact: true }).waitFor();
  await start();

  await say('d1', async ({ word }) => {
    await word('debited');
    await ring(page.getByRole('heading', { name: 'Drop your transfer receipt' }), 2200);
  });

  await say('d2', async ({ word }) => {
    await word('thirty-digit');
    await ring(page.getByText('We read the 30-digit session ID on your phone.'), 2600);
    await word('nothing');
    await ring(page.getByText('Your receipt stays on your phone.'), 1600);
  });

  await say('d3', async ({ at, word }) => {
    await tap(page.getByRole('button', { name: 'Paste', exact: true }));
    const box = page.getByLabel('Paste the receipt text or just the session ID:');
    await box.pressSequentially(PUBLIC_ID, { delay: 22 });
    await at(1.9);
    await tap(page.getByRole('button', { name: 'Read it' }));
    await page.getByRole('heading', { name: 'Do these match your receipt?' }).waitFor();
    events.push({ type: 'decoded', t: Date.now() / 1000 });
    await word('first');
    await ring(page.locator('.digits .group').nth(0), 3300);
    await word('next');
    await ring(page.locator('.digits .group').nth(1), 3500);
  });

  await say('d4', async ({ word }) => {
    await word('digits');
    await ring(page.getByText('Mon 26 Jun 2023, 18:00:03 WAT').last(), 1800);
    await word('tap');
    await tapMark(page.locator('.digits .group').nth(2));
    await word('these');
    await tap(page.getByRole('button', { name: 'These match' }));
  });

  await say('d5', async ({ at, word }) => {
    await at(0.6);
    await tap(page.getByRole('button', { name: /^I sent it/ }));
    await page.locator('.stamp').waitFor();
    await ring(page.locator('.status'), 2600);
    await word('quotes');
    const rule = page.locator('.source', { hasText: 's.11, item 1' }).first();
    await scrollTo(rule, 'center');
    await ring(rule, 3200);
  });

  await say('d6', async ({ word }) => {
    await scrollTo(page.locator('#pink-title'));
    await word('session');
    const letter = page.getByLabel('Complaint preview');
    await scrollTo(letter, 'start');
    await ring(letter, 2200);
    await word('never');
    const note = page.getByText(/so we will not guess one/);
    await scrollTo(note, 'center');
    await ring(note, 1900);
    await word('send');
    await ring(page.getByRole('button', { name: 'Open in email' }).or(page.getByRole('link', { name: 'Open in email' })).first(), 1400);
  });

  await say('d7', async ({ at }) => {
    await scrollTo(page.locator('#yellow-title'));
    await at(0.4);
    await ring(page.getByText(/The CBN copy unlocks/), 3600);
  });

  await say('d8', async ({ word }) => {
    await page.goto(base + '/');
    await page.getByRole('button', { name: 'Paste', exact: true }).waitFor();
    await tap(page.getByRole('button', { name: 'Paste', exact: true }));
    const box = page.getByLabel('Paste the receipt text or just the session ID:');
    await box.pressSequentially('PIN: 1234', { delay: 40 });
    await box.press('Enter');
    await box.pressSequentially(PUBLIC_ID, { delay: 12 });
    await word('paste');
    await tap(page.getByRole('button', { name: 'Read it' }));
    const msg = page.getByText(/We removed a PIN from what you gave us/);
    await msg.waitFor();
    await scrollTo(msg, 'center');
    await ring(msg, 2400);
  });

  await say('d9', async ({ at }) => {
    await page.goto(base + '/proof');
    const h = page.getByRole('heading', { name: '2. Public test vectors, decoded live' });
    await h.waitFor();
    await at(0.2);
    await scrollTo(h);
    await ring(page.locator('table tbody tr').first(), 3000);
  });
} else {
  // Warm up off camera, as a first visit would: install the service worker and fetch the OCR files once.
  await page.goto(base + '/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.locator('input[type=file]').setInputFiles(RECEIPT);
  await page.getByRole('heading', { name: 'Do these match your receipt?' }).waitFor({ timeout: 120_000 });
  await page.goto(base + '/');
  const del = page.getByRole('button', { name: 'Delete' });
  if (await del.count()) await del.first().click();
  await page.getByRole('button', { name: 'Paste', exact: true }).waitFor();

  // Count every response that did not come from the service worker's cache once offline.
  const network = [];
  context.on('response', (r) => {
    if (!r.fromServiceWorker() && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) network.push(r.url());
  });

  await start();
  await say('o1', async () => {
    await context.setOffline(true);
    events.push({ type: 'offline', t: Date.now() / 1000 });
  });
  await say('o2', async () => {
    await page.reload();
    await page.getByRole('button', { name: 'Paste', exact: true }).waitFor();
    await ring(page.getByRole('heading', { name: 'Drop your transfer receipt' }), 1800);
  });
  await say('o3', async ({ word }) => {
    await word('photo');
    events.push({ type: 'receipt', t: Date.now() / 1000 });
    await sleep(900);
    await tapMark(page.getByRole('button', { name: 'Choose receipt' }));
    await page.locator('input[type=file]').setInputFiles(RECEIPT);
    await page.getByRole('heading', { name: 'Do these match your receipt?' }).waitFor({ timeout: 60_000 });
    events.push({ type: 'decoded', t: Date.now() / 1000 });
    await ring(page.locator('.digits'), 3500);
  });
  events.push({ type: 'network-responses-while-offline', count: network.length, urls: network });
  if (network.length) console.error('WARNING: responses reached the network while offline:', network);
}

await sleep(400);
recording = false;
await cdp.send('Page.stopScreencast');
const end = Date.now() / 1000;
await browser.close();
writeFileSync(join(outDir, 'timeline.json'), JSON.stringify({ which, frames, marks, events, end }, null, 1));
console.log(`${which}: ${frames.length} frames, ${(end - frames[0].t).toFixed(1)} s, ${marks.length} lines`);
