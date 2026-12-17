# Debited

**When a Nigerian bank transfer debits you but never arrives, the bank has 24 hours to reverse it and faces a
₦10,000 sanction per transfer, but only once someone complains, and the one thing that traces the money is a
30-digit session ID nobody can read.**

**Drop in your transfer receipt: Debited reads the 30 digits on your phone, shows which bank sent it and the
exact second, tells you which deadline has passed, and opens a finished complaint to the right bank.**

- **Live:** https://debited.pages.dev ([try the sample](https://debited.pages.dev/?sample=1), [take the tour](https://debited.pages.dev/?tour=1), [proof](https://debited.pages.dev/proof))
- **Demo video (1:39), posted on X:** https://x.com/gregwrites_yy/status/2133548057878827480 (#zurahack, @zura_hack). Script and timings:
  [docs/video/demo.md](docs/video/demo.md).

Built for Zura Hack: Beta Edition, Track 2 (Fintech and payments), 16–20 December 2026.

![The built-in SAMPLE case at 360 px: overdue status with the rule and its source, then the pink complaint copy](docs/screenshot.png)

## Judges, start here

No account, wallet or key needed. Each step takes under a minute on a phone or a laptop.

1. **Do:** open [debited.pages.dev/?sample=1](https://debited.pages.dev/?sample=1), tap **These match**, then
   **I sent it**. **See:** "Overdue by 2 hours.", the CBN rule quoted word for word with its section and
   source, and a pink complaint marked SAMPLE whose send buttons open nothing. (The sample uses the NIP test
   code `999999` with a time 26 hours ago, so it is always 2 hours overdue.)
2. **Do:** on the [home page](https://debited.pages.dev), tap **Paste**, paste this sample
   test ID, `090405230626180003067844645188`, and tap **Read it**. **See:** Moniepoint Microfinance Bank,
   Mon 26 Jun 2023, 18:00:03 WAT. No complaint exists until you tap **These match**.
3. **Do:** paste `PIN: 1234` on one line and the same ID on the next. **See:** "We removed a PIN from what you
   gave us", and the PIN is gone.
4. **Do:** tap **Enter the details yourself**, then **Yes, the same bank or app**. **See:** an explanation that
   the transfer does not go through NIP, a pointer to in-app support, and no complaint.
5. **Do:** open [/proof](https://debited.pages.dev/proof). **See:** the public test IDs decoded live in your
   browser, and the commit the site was built from.
6. **Do:** run `npm run verify -- --url https://debited.pages.dev` from a clone. **See:** one PASS or FAIL per
   line: the live files match a clean rebuild of that commit, plus the headers, the test IDs and the data
   check.

## Why this only exists on NIP

The NIP session ID, the 24-hour reversal rule and the 4-minute credit rule all exist because of NIBSS Instant
Payment, the rail behind Nigerian bank transfers. The ID encodes who sent the money and when, to the second:

```
090405 230626180003 067844645188
│      │            └ 12-digit serial
│      └ yyMMddHHmmss, Lagos time (UTC+1, no DST)
└ 6-digit NIP code of the sending institution
→ Moniepoint MFB, 26 June 2023, 18:00:03
```

There is no blockchain, token, wallet or AI model in Debited, because none of them would help a person whose
₦5,000 is stuck.

## How it works

```
receipt (image / PDF / text) ──► on-device reader ──► 30 digits ──► YOU CONFIRM ──► side (sent / expecting)
   tesseract.js (WASM), pdf.js                            │                                │
   self-hosted, cached offline                            ▼                                ▼
                                           bank + exact second + serial      deadlines (24 h / 4 min / 3 d / 14 d)
                                                                                           │
                                         white copy: status ◄──────────────────────────────┤
                                         pink copy:  complaint → mailto / share / copy ◄───┤
                                         yellow copy: CBN letter, locked until 3 or 14 days┘
```

- **No backend.** A static site. Cases live in IndexedDB on the phone. Receipt images are never stored.
- **Network lock.** `Content-Security-Policy: default-src 'none'; connect-src 'self'; …`. The page cannot
  contact any other origin. See [docs/SECURITY.md](docs/SECURITY.md).
- **Offline.** A service worker caches the app. The OCR files (about 6 MB) download the first time an image is
  dropped, with the size shown first.
- **You confirm every digit.** OCR is read twice: the whole receipt, then the ID line alone at 3× scale.
  Disagreements are marked pink. No complaint exists until you tap *These match*.
- **Pure core.** `src/core` (parser, deadlines, complaint, `.ics`) has no DOM, no clock and no network. `now` is
  always passed in.

## Run locally in 5 minutes

```bash
git clone https://github.com/emediong-etuk/debited && cd debited
```

```bash
npm ci
```

```bash
npm run dev
```

Production build served with the real headers:

```bash
npm run build && node scripts/serve.mjs dist
```

## Verify it yourself

1. **Airplane mode.** Open the site, drop one receipt so the reader downloads, switch the network off, and drop
   another. It still works, so the receipt cannot be going anywhere.
2. **Your own receipt.** Compare the decoded second with the time in your bank app.
3. **The live files are this code:**

   ```bash
   npm run verify -- --url https://debited.pages.dev
   ```

   This rebuilds the commit named in `/build-info.json` from scratch and compares every file's SHA-256. It also
   checks the security headers, decodes the public vectors on the live `/proof` page, and runs the data gate.
   It prints PASS or FAIL per line.

   Every push to `main` that passes CI is deployed by
   [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which then runs this same check against
   the live site. A failed check fails the deploy run.

## Try to break it

Every row is a refusal the app makes, and each one has an automated test that runs on every push.

| Try this | What happens | Test |
|---|---|---|
| Paste a PIN, OTP, BVN, NIN, password, card number or card security code | It is removed before anything is shown or saved, and the app says what it removed | `flows.spec.ts` "hostile text is shown as text, and PINs are dropped"; `complaint.test.ts`, `edges.test.ts` |
| Paste HTML or a script | Shown as plain text, never run | same e2e test |
| Put a line break and `Bcc: someone@…` into a field | Line breaks are flattened, so the email link gets no extra recipients | same e2e test; header-injection tests in `complaint.test.ts` |
| Paste 29 digits, or 30 that are not a NIP ID | **These match** stays disabled, with the reason | "not a NIP ID, and too-short input, cannot be confirmed" |
| Use an institution code we do not know | The time is still decoded; you pick your own bank; no address is guessed | "unknown code still shows the time…" |
| Drop a fake image, a file over 10 MB, or a broken PDF | Refused with a plain message | "files: wrong type, oversize and malformed are refused politely" |
| Ask for a complaint inside the 24 hours | Advises waiting, shows the time left, never says the time has passed | "inside 24 hours: advise waiting…" |
| Try to send the SAMPLE | Nothing opens; the text says DO NOT SEND | "the sample can never send" |
| Same bank or app on both sides | Says the NIP deadlines do not apply; writes no complaint | "manual path, same bank or app…" |
| Make the page call another website | The browser blocks it (`connect-src 'self'`), and any e2e test that sees a request to another origin fails | the `guard()` in `flows.spec.ts`; `/proof` in `npm run verify` |

## Test results

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for every number, failure, device and date. In short (17 Dec):

- 365 unit and property tests (10,000-run properties on the parser, deadlines and redaction), in four
  time zones.
- Mutation score on `src/core`: 95.52% (Stryker). Writing tests for surviving mutants found two real bugs,
  both fixed.
- OCR on 220 synthetic SAMPLE receipts: 95.0% exact. 4 read all 30 digits wrong; none of them could be
  confirmed without a warning on screen. Real receipts: 10 from 5 apps (the owner's own). 5 carry a session ID;
  all 5 decoded to the printed time, and 4 to the right bank. One code is not on our list yet, so
  Debited said "unknown" instead of guessing. The other 5 have only the app's own transaction ID
  ([G1](docs/GATES.md)).
- End-to-end at 360 px: 49 passed and 5 skipped by design across Chromium, WebKit and Firefox (CI), including
  offline OCR with zero network responses (Chromium only).
- First load: 123 KB of compressed JS; LCP 1.13 s under slow-4G emulation. Not yet measured on a real phone.

## Real-world results

None yet. Results from real people with real stuck transfers, good or bad, will be reported here with their
consent.

## Security and privacy

[docs/SECURITY.md](docs/SECURITY.md) · [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) · `/privacy` on the site.
Debited never asks for a PIN, OTP, BVN, NIN, password or card number, and removes them from pasted text.

## Rule sources

| Rule | Source | Status |
|---|---|---|
| Failed NIP not reversed within 24 h: ₦10,000 per item on the bank (s.11 item 1) | CBN, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria*, circular BPS/DIR/GEN/CIR/05/011, effective 2 Oct 2018 | **Quoted from the CBN original** ([copy and hash](evidence/cbn-regulation/)). Later amendments: not yet checked ([G2](docs/GATES.md)) |
| Inward NIP not applied within 4 minutes: ₦10,000 per item (s.11 item 2) | same | same |
| Pending credit not beyond 24 hours (s.5.3(4)) | same | same |
| Complain to the bank first; escalate to the CBN after 3 days without acknowledgement or 2 weeks unresolved | CBN Consumer Protection Department, *How to Lodge a Complaint* | Secondary copy only so far ([G2](docs/GATES.md)) |

The ₦10,000 is a sanction on the bank. It is not compensation to you, and Debited never says it is.

## Limitations

- Decoding does not prove that money moved or failed. Session IDs have no checksum and can be invented.
- NIBSS's National Payment Stack (NPS) is replacing NIP over time, and NPS transfers may not carry a NIP-style
  ID. We found no published NPS receipt format, so we do not guess one.
- Payouts by payment companies can show a partner bank's code, so you confirm your own bank.
- A transfer between two accounts at the same bank or app does not go over NIP and has no session ID. The NIP
  deadlines do not cover it, so Debited says so and writes no complaint. In the owner's 10 real receipts, 5 had
  no session ID ([G1](docs/GATES.md)).
- The rule's wording leaves open whether 24 hours runs from the failure or from the complaint. We show the time
  since the transfer and quote the rule.
- Complaint channels: **3 verified** (FCMB, UBA and Kuda by email; UBA also by form), each read on the
  institution's own site on 17 Dec 2026 ([screenshots](evidence/contacts/)) and re-checked every 30 days. Many apps take complaints through a web form rather than email, so
  a channel can be an email, a form on the bank's own website, or the bank's app. We will not guess one, because
  fake bank help desks are a common scam. For every other bank, the app sends you to your bank's in-app support,
  with the text ready to paste.
- Only 8 institution codes are on the list so far. Unknown codes still show the time, and you pick your bank.
- We do not send complaints, and we cannot force a bank to act.

## What's next

NPS identifiers once NIBSS publishes the format; wrong-account transfers (the 14-working-day erroneous-transfer
rule); more verified bank contacts; Web Share Target so Android users can share a receipt straight from their
bank app.

## Credits

- **Libraries:** React, Motion, driver.js, tesseract.js and tesseract.js-core (Apache-2.0) with the `eng` LSTM model,
  pdf.js (Apache-2.0), Vite, Vitest, fast-check, Playwright, axe-core, Stryker. Fonts: Schibsted Grotesk and IBM Plex
  Mono (SIL OFL), via Fontsource.
- **Public data:** session-ID samples from the project brief, credited there to Monnify's and 9jaPay's API
  documentation (the first Monnify sample was not found in Monnify's webhook docs on 17 Dec 2026, see
  [GATES.md](docs/GATES.md#test-vectors)); the CBN's
  instant-transfer regulation (the PDF in `evidence/cbn-regulation/`) and consumer complaint guide; news reports of the 2018 circular (ThisDay, Premium
  Times, Proshare) as secondary sources.
- **License:** MIT, see [LICENSE](LICENSE).
- **AI tools:** this project was built with Claude (Anthropic) through Claude Code, which wrote most of the code,
  tests and documents under the entrant's direction. The demo videos' voiceover is an AI voice from ElevenLabs
  ("Chinedu – Clear Nigerian Explainer"), reading the script in [docs/video/demo.md](docs/video/demo.md). The entrant set the product, reviewed the work, and
  supplies the real-world testing and receipts.
