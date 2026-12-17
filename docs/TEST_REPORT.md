# Test report

Every number here comes from a command in this repository, run on the date shown. Failures are listed with
the passes. **Bold** marks what is missing or failed.

Environment, unless stated: Linux container, 4 vCPU, Node 22, Chromium from Playwright 1.63.0, local build
served by `scripts/serve.mjs` with the production headers from `public/_headers`. **No real phone yet.**

## Summary (17 Dec 2026)

| Area | Result | Target | Status |
|---|---|---|---|
| Unit and property tests | 365 passed, 0 failed (8 files) | all pass, in 4 time zones | ✅ (CI matrix: Africa/Lagos, UTC, America/Los_Angeles, Pacific/Kiritimati) |
| Property runs | 10,000 per property on the parser, deadlines and redaction | 10,000 | ✅ |
| Deadline boundaries | −1 s / exact / +1 s on each deadline | all | ✅ |
| Mutation score, `src/core` (Stryker) | **95.52%** | ≥ 85% | ✅ (75.50% on the first run, see below) |
| OCR, synthetic receipts (n = 220) | 209 exact (**95.0%**). Silent-wrong 4 (1.8%): **0** confirmable without a warning | report it | ✅ reported |
| Real receipts (owner-checked) | 10 from 5 apps; 5 carry a session ID; all 5 decoded to the printed time, 4 to the right bank, 1 code unknown (not on our list) | ≥ 8 from ≥ 5 apps, ≥ 80 % with an ID | ❌ **G1 fails as written**; see GATES.md |
| Zero requests to other origins | 0 in every e2e test and in the 220-receipt benchmark | 0 | ✅ |
| Offline (service worker + OCR) | passes in Chromium | passes | ✅ Chromium only |
| e2e at 360 px, Chromium | 18 / 18 | all | ✅ |
| e2e at 360 px, WebKit and Firefox | CI: all pass after 2 real bugs were fixed (49 passed, 5 skipped by design, all three browsers, [run 50032388017](https://github.com/Emediong-Etuk/debited/actions/runs/50032388017)) | all | ✅ |
| Accessibility (axe) | no serious or critical issues on each stage (Chromium) | 0 | ✅ |
| JS before OCR (compressed) | **123.0 KB** (gzip) on first load | < 200 KB | ✅ |
| LCP | **1.13 s** (slow 4G and 4× CPU emulation, cold cache, median of 3) | < 2.5 s | ✅ emulated, **not a phone** |
| OCR time per receipt | median **1.36 s**, p95 1.40 s (container CPU) | < 6 s | ✅ container, **not a phone** |
| `npm run verify` against https://debited.pages.dev | all checks pass on 5f15ed3: clean rebuild reproduces all 47 files, headers, live vectors, 0 third-party requests, data gate ([deploy run](https://github.com/Emediong-Etuk/debited/actions/runs/49880973804)) | all pass | ✅ live |
| `npm audit` | 0 vulnerabilities (production and dev) | 0 high | ✅ |
| Email clients (Gmail, Outlook, iOS Mail opening the mailto link) | **not tested** | each | ❌ needs a phone |
| 5 people using it | **none yet** | 5 | ❌ needs the owner |

## 1. Unit and property tests

`npm test` runs Vitest on `tests/unit`. CI runs it in four time zones because every date in the app is
Lagos time and must not depend on the device.

| File | Tests | Covers |
|---|---|---|
| `sessionId.test.ts` | 51 | Sample vectors from the brief (credited to Monnify and 9jaPay docs), every result kind, separators and Unicode digits, 4 properties × 10,000 runs (round trip, never throws, any 30 digits give exactly one result) |
| `deadlines.test.ts` | 66 | −1 s / exact / +1 s on 24 h, 4 min, 24 h pending, 3 d and 14 d. Clock before the transfer. 2 properties × 10,000 runs |
| `complaint.test.ts` | 61 | Complaint and CBN letter fields, header injection (CR/LF in every field), masking, mailto length, `.ics` folding, redaction property × 10,000 (a session ID is never redacted, with or without its label) |
| `extractText.test.ts` | 35 | Finding the ID in receipt text: spaced, wrapped across lines, label on the next line, decoys, OCR-shaped noise |
| `checkData.test.ts` | 17 | The data gate (a channel must be an email on the bank's own domain or a form on its own site, with a source page on that domain, checked within 30 days; a primary rule must quote its text) |
| `contacts.test.ts` | 7 | Choosing and showing a channel: email, form, in-app or none, each with its source and check date |
| `rules.test.ts` | 3 | The regulation quotes are pinned word for word, appear in both complaints, and nothing says the ₦10,000 is owed to the user |
| `edges.test.ts` | 125 | Edges found by mutation testing (section 3), plus golden copies of the complaint, CBN letter and calendar file |

Property-test counts can be lowered with `FC_RUNS` (mutation testing uses 300 per mutant). CI always runs
the full counts.

## 2. Deadline boundaries

Each deadline is tested one second before, exactly at, and one second after. "Passed" means `now ≥ due`.

| Deadline | Rule | −1 s | exact | +1 s |
|---|---|---|---|---|
| Reversal (Case A) | sent + 24 h | window open | overdue | overdue |
| Credit (Case B) | sent + 4 min | window open | overdue | overdue |
| Pending limit (Case B) | sent + 24 h | credit overdue | pending limit passed | pending limit passed |
| Acknowledgement | complaint + 3 days | locked | unlocked (no tracking number) | unlocked |
| Escalation | complaint + 14 days | locked | unlocked | unlocked |
| Complaint wording | "That time has passed." | names the end time | says passed | says passed |

e2e repeats the 3-day unlock and the 24-hour wording with Playwright's fake clock.

## 3. Mutation testing (Stryker 10.1.1)

`npx stryker run` mutates every file in `src/core` and runs the unit tests against each mutant.

| Run | Score | Killed | Survived | Notes |
|---|---|---|---|---|
| 1 | **75.50%** | 796 + 2 timeouts | 249 (+10 no coverage) | Below target |
| 2 | 94.87% | 1,016 + 2 timeouts | 53 (+2 no coverage) | After the edge tests and both fixes |
| 3 (final) | **95.52%** | 1,021 + 2 timeouts | 48 | `evidence/mutation/src-core.json` |

| File | Final score |
|---|---|
| complaint.ts | 97.32% |
| deadlines.ts | 97.76% |
| describe.ts | 93.85% |
| format.ts | 98.25% |
| ics.ts | 98.53% |
| sensitive.ts | 92.42% |
| sessionId.ts | 92.22% |

**Real bugs found by writing tests for surviving mutants:**

1. **"card no. 5399831234567890" was not removed.** In the card-label regex, `\b` after the full stop in
   "no." can never match before a space, so the label never matched. The bare-number guard did not catch it
   either, because that number fails Luhn. Fixed in 4ac4c6d.
2. **The complaint said "That time has passed" inside the 24 hours.** Nothing checked the time before
   writing that sentence, so a complaint drafted early stated something false. It now names the exact end
   time until the deadline has passed. The pink copy also shows the time left and advises waiting and not
   sending the money twice. Fixed in ea25b1d.
3. `formatClock` was dead code. Removed.

**The 48 survivors**, by kind:

- **Redundant on purpose (17, `sessionId.ts`).** The date is checked twice: field ranges, then a round
  trip through `Date.UTC`. Disabling one check alone is caught by the other, so those mutants cannot be
  killed. Kept as defence in depth.
- **Equivalent (≈12).** Luhn `sum -= d` (−x mod 10 = 0 exactly when x mod 10 = 0); `d > 9` vs `d >= 9`
  after doubling (a doubled digit is never 9); `code < 0x20` vs `code <= 0x20` (a space becomes a space);
  regex `\s*` vs `\s` before optional punctuation where the next token makes them match the same strings;
  `+status.remaining` vs `-status.remaining` (`formatDuration` takes the absolute value).
- **Wording only (≈10).** Placeholder strings such as `'your bank'` when no bank is known, and the
  separator list in `normalize`. Low risk; the golden copies cover the strings a person sends.
- **Mailto loop bounds (2).** Starting one line further, or `<` vs `≤` inside the shortening loop, give the
  same output for every body we could construct.
- **Remaining regex variants in `sensitive.ts` (≈7).** The BVN and NIN `no\.?` and card-label variants
  that match the same inputs as the original for every phrasing in the table test.

## 4. OCR benchmark

`node scripts/ocr-bench.mjs tests/fixtures/synthetic http://localhost:4173 reports/ocr-bench-synthetic.json`
drives the real UI: built site, real CSP, real file input, one receipt per page load.

**Receipts:** 220 generated by `scripts/gen-receipts.mjs`. Every one is unbranded and watermarked SAMPLE.
They vary in background (69 dark), ID wrapped across two lines (51), ID printed in spaced groups (28), JPEG
quality (78 JPEG), and a decoy 30-digit "transaction reference" on the same receipt (137). The generator is
seeded (default seed 20261216), so the same 220 receipts can be regenerated. They are not committed; the
results are in `evidence/ocr/`.

| | Run 1 (**invalid**) | Run 2 |
|---|---|---|
| Exact | 195 / 220 (88.6%) | **209 / 220 (95.0%)** |
| Silent-wrong: 30 digits, wrong | 2 (0.9%) | **4 (1.8%)** |
| … of which "These match" could be tapped | 0 | 2 |
| … could be tapped with no warning on screen | 0 | **0** |
| Other wrong (not 30 digits, so it cannot continue) | 21 | 2 |
| Nothing read (the app says so and offers manual entry) | 2 | 5 |
| External requests | 0 | 0 |
| Median / p95 time | 1.37 s / – | 1.36 s / 1.40 s |

**Why run 1 is invalid:** the generator clipped receipts where a decoy number widened the table, so some
IDs were partly off the image. 23 of 25 failures had decoys. The generator now wraps long numbers and
refuses to write any receipt where a cell overflows. Run 1 is kept in `evidence/ocr/` because it happened.

**Run 2, the four silent-wrong reads:**

| Receipt | What happened | Could the user continue? |
|---|---|---|
| r000 (decoy) | Read the decoy reference instead of the ID | No: not a valid NIP ID, "These match" disabled |
| r024 (decoy, wrapped) | Same | No |
| r056 (dark JPEG, decoy) | Last 3 digits wrong: `…522919` read as `…522510` | Yes, with **2 digits marked pink** |
| r074 (dark JPEG) | Last digit wrong: `…331277` read as `…331272` | Yes, under **"we could not confirm these digits"** |

Both confirmable errors were in the 12-digit serial, so the bank and time shown were still right. A wrong
serial would still send the bank the wrong reference, which is why the user checks every digit against the
receipt before anything is written.

**By attribute (run 2, exact):** dark 66/69, wrapped 47/51, spaced 27/28, JPEG 75/78, decoy 132/137,
no decoy 77/83.

**Not measured:** OCR accuracy on real receipts (the owner checked the 3 real ones by eye; see G1), photos of paper receipts, phone screenshots with
status bars, and very low-end phones.

## 5. Network: zero requests to other origins

- Every e2e test runs under `guard()`, which fails the test on any request to another origin, any CSP
  violation, any page error, and any dialog.
- `tests/e2e/offline.spec.ts` (Chromium): loads the site, warms the service worker and the reader, goes
  offline, reads an image receipt and builds a complaint. It asserts that no response came from the network.
- The benchmark recorded 0 external requests across 220 receipts.
- `npm run verify` checks that `connect-src` is `'self'` on every page, and loads `/proof` counting requests
  to other origins (0).

## 6. Security

- **CSP** as in `docs/SECURITY.md`, checked by `npm run verify`. Only exception: `'wasm-unsafe-eval'` for OCR.
- **Hostile input (e2e):** HTML and script in pasted text are shown as text; PIN, OTP and BVN are removed
  with a message saying why. Wrong type, oversize (> 10 MB) and malformed files are refused politely.
- **Header injection (unit):** CR/LF and other control characters in every complaint field cannot add mail
  headers; property test across arbitrary strings.
- **Supply chain:** exact versions, `npm ci`, `ignore-scripts=true`, Actions pinned to SHAs, `npm audit` 0.
- **Found and fixed while testing:** the build skipped copying the reader on a clean checkout
  (`ignore-scripts` also skips npm pre-scripts). A fresh CI or hosting build would have shipped without OCR.
  The build now fails if any reader file is missing (14fbec3). Found by `npm run verify`.

## 7. End to end at 360 × 800

`npm run e2e` (Playwright). Projects: chromium-360, webkit-360, firefox-360.

Tests: Case A from pasted text; Case B with the warning and own-bank pick; the sample can never send;
`?tour=1`; unknown code; edit a digit in place; not-a-NIP-ID and too-short input cannot be confirmed; manual
path; same bank or app (no complaint); verified channels (email and form, each with its source); inside 24 hours (wait advice, no "has passed"); escalation locked then unlocked after 3 days; hostile
text; hostile files; axe on each stage; keyboard only; offline OCR (Chromium).

| Browser | Result | Where |
|---|---|---|
| Chromium | **18 / 18 passed** | local and CI, 17 Dec |
| WebKit | First CI run: **all failed**; the page never rendered (see below). After the fix: **13 passed**, keyboard test and offline test skipped by design. On 17 Dec: **15 passed**, 3 skipped by design (keyboard and the 2 offline tests) | CI [run 49855593692](https://github.com/Emediong-Etuk/debited/actions/runs/49855593692); 17 Dec: [run 50032388017](https://github.com/Emediong-Etuk/debited/actions/runs/50032388017) |
| Firefox | First CI run: **7 failed, 5 passed**; the paste box never opened (see below). After the fix: **14 passed**, offline test skipped (Chromium only). On 17 Dec: **16 passed**, the 2 offline tests skipped (Chromium only) | same runs |

WebKit and Firefox cannot be installed in the build container (download hosts blocked), so CI is where
they run.

**Cross-browser bugs found by CI and fixed:**

1. **WebKit rendered nothing.** The CSP had `upgrade-insecure-requests`. On the plain-http test server,
   WebKit rewrote every script URL to `https://localhost`, which fails. The directive was redundant (all
   resources are same-origin, and HSTS forces https), so it was removed (ed4ef3a).
2. **Firefox: Paste never opened the text box.** The app waited on `navigator.clipboard`. Firefox answers
   with its own paste prompt and leaves the read pending. Paste now opens the box at once and tries the
   clipboard in the background (57d2ef9).

**Intermittent Firefox hang in CI (found and fixed on 16 Dec, after the runs above):** in most CI runs
1–2 Firefox tests timed out on `page.goto`. Each time it was a different test, and never in Chromium or
WebKit. Failure diagnostics (now printed in the job log) showed the page had loaded: `readyState` was
`complete` and no requests were pending, but the driver never reported `load`. This matches
[Mozilla bug 1706353](https://bugzilla.mozilla.org/show_bug.cgi?id=1706353). Under automation, a
navigation that changes process can time out, and `Cross-Origin-Opener-Policy: same-origin` causes such a
change. Firefox tests now use a second local server that leaves out only that header. Production still
sends it, and `npm run verify` checks it on every page. Firefox users are not affected; only the automation
driver loses track of the page.

**First live deploy (16 Dec, 84b9268):** the deploy succeeded and every header check passed on
`https://debited.pages.dev`. `verify` failed on one file: Cloudflare Pages answers `/index.html` with a
308 to `/`. That exposed a real bug. The service worker precached the shell as `/index.html`, so going
offline straight after the first visit cached a redirected response, which a navigation cannot use: the
offline reload failed with `net::ERR_FAILED`. The local server now redirects like Pages does. A new e2e
test ("offline straight after the first visit") failed on the old service worker and passes on the fix,
which caches the shell under `/`. `verify` now compares `index.html` with what `/` serves.
After that fix was merged (5f15ed3), the deploy and the live `verify` passed with no failures.

## 8. Performance

Measured on the local build with Chromium. Emulation is not a phone; **real-phone numbers are still
missing.**

| Measure | Result | Method |
|---|---|---|
| JS on first load | 123.0 KB gzip (2 files) | CDP encoded bytes, cold cache |
| CSS / fonts on first load | 4.6 KB / 76.4 KB | same |
| Total first load | 205.7 KB | same |
| Tour (only with `?tour=1`) | +15.7 KB JS, +1.9 KB CSS gzip | build output |
| PDF reader (only for PDFs) | +134 KB JS gzip | build output |
| Reader download (first image only) | about 6 MB, shown to the user before it starts | `OCR_DOWNLOAD_MB` |
| LCP | 1,128 / 1,132 / 1,140 ms | slow-4G (150 ms, 1.6 Mbps) and 4× CPU emulation, cold |
| OCR per receipt | median 1.36 s, p95 1.40 s (220 receipts) | benchmark |
| OCR with 4× CPU emulation | 1.0–1.5 s | **not valid**: CDP throttling does not slow the OCR web worker |

## 9. People

**None yet.** The brief asks for 5 people in testing and 10 in real use. These are arranged by the owner.
Results will be written here only from real sessions, with each person's permission, including what went
wrong.

## How to reproduce

```bash
npm ci
```

```bash
npm run check
```

```bash
npm run build && node scripts/serve.mjs dist
```

```bash
npx playwright test --trace off
```

```bash
npx stryker run
```

```bash
node scripts/gen-receipts.mjs tests/fixtures/synthetic 220 && node scripts/ocr-bench.mjs tests/fixtures/synthetic http://localhost:4173 reports/ocr-bench-synthetic.json
```

```bash
npm run verify -- --url http://localhost:4173
```
