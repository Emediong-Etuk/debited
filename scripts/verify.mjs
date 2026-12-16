// Verify a deployed Debited yourself.
//
//   npm run verify -- --url https://debited.pages.dev
//   npm run verify -- --url http://localhost:4173 --no-rebuild   (skip the clean rebuild)
//
// 1. Fetches /build-info.json, checks out that commit in a scratch git worktree, runs a clean build
//    (npm ci + build) and compares the SHA-256 of every built file with the file served live.
// 2. Checks the security headers (CSP network lock, HSTS, nosniff, referrer, COOP, permissions).
// 3. Opens /proof in a real browser and checks that every public test vector decodes as expected,
//    with zero requests to any other origin.
// 4. Runs the data gate: every rule has a source; every contact passes its domain allowlist.
// Prints PASS or FAIL per line and exits non-zero on any failure.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const url = (args[args.indexOf('--url') + 1] ?? '').replace(/\/+$/, '');
const rebuild = !args.includes('--no-rebuild');
if (!args.includes('--url') || !/^https?:\/\//.test(url)) {
  console.error('usage: npm run verify -- --url https://<site> [--no-rebuild]');
  process.exit(2);
}

let failed = 0;
const line = (ok, msg) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const get = async (path) => {
  const res = await fetch(url + path, { redirect: 'manual', headers: { 'accept-encoding': 'identity' } });
  return { res, body: Buffer.from(await res.arrayBuffer()) };
};

// ---------- 1. build-info and file hashes ----------
const { res: infoRes, body: infoBody } = await get('/build-info.json');
line(infoRes.ok, `GET /build-info.json → ${infoRes.status}`);
const info = infoRes.ok ? JSON.parse(infoBody.toString()) : { commit: 'unknown', files: {} };
line(/^[0-9a-f]{40}$/.test(info.commit), `live build names commit ${info.commit}`);

let expected = info.files;
if (rebuild && /^[0-9a-f]{40}$/.test(info.commit)) {
  const dir = mkdtempSync(join(tmpdir(), 'debited-verify-'));
  const wt = join(dir, 'src');
  try {
    execFileSync('git', ['-C', root, 'fetch', '--quiet', 'origin', info.commit], { stdio: 'ignore' });
  } catch {
    /* commit may already be local */
  }
  try {
    execFileSync('git', ['-C', root, 'worktree', 'add', '--detach', wt, info.commit], { stdio: 'ignore' });
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: wt, stdio: 'ignore' });
    execFileSync('npm', ['run', 'build'], { cwd: wt, stdio: 'ignore' });
    const local = JSON.parse(readFileSync(join(wt, 'dist/build-info.json'), 'utf8'));
    line(local.commit === info.commit, `clean build of ${info.commit.slice(0, 12)} reproduces the same commit id`);
    expected = local.files;
    const liveNames = Object.keys(info.files).sort().join('\n');
    const localNames = Object.keys(local.files).sort().join('\n');
    line(liveNames === localNames, `live file list matches the clean build (${Object.keys(local.files).length} files)`);
    if (liveNames !== localNames) {
      const a = new Set(Object.keys(info.files));
      const b = new Set(Object.keys(local.files));
      for (const f of a) if (!b.has(f)) console.log(`      only live:  ${f}`);
      for (const f of b) if (!a.has(f)) console.log(`      only clean: ${f}`);
    }
  } catch (e) {
    line(false, `clean build of ${info.commit} failed: ${e.message}`);
  } finally {
    try {
      execFileSync('git', ['-C', root, 'worktree', 'remove', '--force', wt], { stdio: 'ignore' });
    } catch {
      /* ignore */
    }
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
} else if (!rebuild) {
  console.log('SKIP  clean rebuild (--no-rebuild): comparing live files with live build-info only');
}

let mismatches = 0;
let checked = 0;
for (const [path, hash] of Object.entries(expected)) {
  if (path === '/_headers') continue; // consumed by the host, not served
  // Cloudflare Pages serves index.html at its directory URL and answers /index.html with a 308 to it.
  const { res, body } = await get(path.replace(/(^|\/)index\.html$/, '$1'));
  checked++;
  if (!res.ok || sha256(body) !== hash) {
    mismatches++;
    line(false, `${path} differs from the build (${res.status})`);
  }
}
line(mismatches === 0 && checked > 0, `${checked} served files match the build hashes`);

// ---------- 2. headers ----------
for (const path of ['/', '/proof', '/sw.js']) {
  const { res } = await get(path);
  const h = (n) => res.headers.get(n) ?? '';
  const csp = h('content-security-policy');
  const dir = (name) => (csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) ?? '').split(/\s+/).slice(1);
  line(dir('default-src').join(' ') === "'none'", `${path}: CSP default-src 'none'`);
  const script = dir('script-src');
  line(script.length > 0 && script.every((s) => ["'self'", "'wasm-unsafe-eval'"].includes(s)), `${path}: CSP script-src only 'self' and 'wasm-unsafe-eval' (${script.join(' ')})`);
  line(dir('connect-src').join(' ') === "'self'", `${path}: CSP connect-src 'self' (no other origin)`);
  line(dir('form-action').join(' ') === "'none'" && dir('base-uri').join(' ') === "'none'" && dir('frame-ancestors').join(' ') === "'none'", `${path}: CSP form-action, base-uri, frame-ancestors 'none'`);
  line(!/unsafe-inline|unsafe-eval'/.test(csp.replace("'wasm-unsafe-eval'", '')), `${path}: no 'unsafe-inline' or 'unsafe-eval'`);
  if (url.startsWith('https://')) line(/max-age=\d{7,}/.test(h('strict-transport-security')), `${path}: HSTS`);
  else console.log(`SKIP  ${path}: HSTS (not https)`);
  line(h('x-content-type-options') === 'nosniff', `${path}: X-Content-Type-Options nosniff`);
  line(h('referrer-policy') === 'no-referrer', `${path}: Referrer-Policy no-referrer`);
  line(h('cross-origin-opener-policy') === 'same-origin', `${path}: Cross-Origin-Opener-Policy same-origin`);
  line(/camera=\(\)/.test(h('permissions-policy')) && /geolocation=\(\)/.test(h('permissions-policy')), `${path}: Permissions-Policy denies unused features`);
}

// ---------- 3. vectors decode on the live site ----------
try {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const external = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(url)) external.push(r.url());
  });
  await page.goto(url + '/proof');
  await page.getByRole('heading', { name: '2. Public test vectors, decoded live' }).waitFor({ timeout: 20_000 });
  const rows = await page.$$eval('table:first-of-type tbody tr', (trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent ?? '')));
  const want = [
    ['090405 230626180003 067844645188', /Moniepoint Microfinance Bank, Mon 26 Jun 2023, 18:00:03 WAT/],
    ['090405 240513211816 637369129129', /Moniepoint Microfinance Bank, Mon 13 May 2024, 21:18:16 WAT/],
    ['999999 240226070016 257381097481', /NIP test code, Mon 26 Feb 2024, 07:00:16 WAT/],
    ['e6cV1smlpkwG38Cg6d5F9B2PRnIq5FqA', /Rejected: not numeric/],
  ];
  for (const [id, re] of want) {
    const row = rows.find((r) => (r[0] ?? '').startsWith(id));
    line(!!row && re.test(row[2] ?? ''), `vector ${id.slice(0, 20)}… decodes live: ${row?.[2] ?? 'missing'}`);
  }
  line(external.length === 0, `/proof made ${external.length} requests to other origins`);
  await browser.close();
} catch (e) {
  line(false, `live vector check could not run: ${e.message}`);
}

// ---------- 4. data gate ----------
try {
  const out = execFileSync('node', [join(root, 'scripts/check-data.mjs')]).toString();
  line(true, `data gate: ${out.trim().split('\n').at(-1)}`);
} catch (e) {
  line(false, `data gate: ${(e.stdout?.toString() ?? '').trim().split('\n').at(-1)}`);
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks PASSED');
process.exitCode = failed ? 1 : 0;
