# Debited

**When a Nigerian bank transfer debits you but never arrives, the bank has 24 hours to reverse it and faces a
₦10,000 sanction per transfer, but only once someone complains, and the one thing that traces the money is a
30-digit session ID nobody can read.**

**Drop in your transfer receipt: Debited reads the 30 digits on your phone, shows which bank sent it and the
exact second, tells you which deadline has passed, and opens a finished complaint to the right bank.**

- **Live:** https://debited.pages.dev ([try the sample](https://debited.pages.dev/?sample=1), [take the tour](https://debited.pages.dev/?tour=1), [proof](https://debited.pages.dev/proof))
- **2-minute video:** not recorded yet. It will be linked here and on `/proof`.

Built for Zura Hack: Beta Edition, Track 2 (Fintech and payments), 16–20 December 2026.

![The built-in SAMPLE case at 360 px: overdue status with the rule and its source, then the pink complaint copy](docs/screenshot.png)

## Try it in 30 seconds

Open the site and tap **Try a sample**. It uses the NIP test code `999999` with a time 26 hours ago, so it is
always "overdue by 2 hours". Everything is labelled SAMPLE, and its send buttons open nothing. Or paste this
public test vector from Monnify's documentation:

```
090405230626180003067844645188
```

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

## Test results

See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for every number, failure, device and date. In short (16 Dec):

- 346 unit and property tests (10,000-run properties on the parser, deadlines and redaction), in four
  time zones.
- Mutation score on `src/core`: 95.52% (Stryker). Writing tests for surviving mutants found two real bugs,
  both fixed.
- OCR on 220 synthetic SAMPLE receipts: 95.0% exact. 4 read all 30 digits wrong; none of them could be
  confirmed without a warning on screen. Real receipts: 8 from 4 apps (the owner's own). 3 carry a session ID,
  and all 3 decoded to the right bank and time; the other 5 have only the app's own transaction ID
  ([G1](docs/GATES.md)).
- End-to-end at 360 px: all pass in Chromium, WebKit and Firefox (CI), including offline OCR with zero
  network responses (Chromium).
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
  deadlines do not cover it, so Debited says so and writes no complaint. In the owner's 8 real receipts, 5 had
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

- **Libraries:** React, Motion, tesseract.js and tesseract.js-core (Apache-2.0) with the `eng` LSTM model,
  pdf.js (Apache-2.0), Vite, Vitest, fast-check, Playwright, axe-core. Fonts: Schibsted Grotesk and IBM Plex
  Mono (SIL OFL), via Fontsource.
- **Public data:** session-ID samples from Monnify's and 9jaPay's public API documentation; the CBN's
  instant-transfer regulation (the PDF in `evidence/cbn-regulation/`) and consumer complaint guide; news reports of the 2018 circular (ThisDay, Premium
  Times, Proshare) as secondary sources.
- **AI tools:** this project was built with Claude (Anthropic) through Claude Code, which wrote most of the code,
  tests and documents under the entrant's direction. The entrant set the product, reviewed the work, and
  supplies the real-world testing, receipts and voice.
