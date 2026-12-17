# Zura Hack submission write-up: Debited

Ready to paste into the submission form. Use the short version where a field has a character limit, and the full
version where it doesn't. Every number is backed by a file in this repo or a public source, listed under
"Where the numbers come from".

---

## Form answers (Zura's six fields)

**1. Project name**
Debited

**2. One-line description** (120 characters max; this is 113)
Reads the 30-digit ID on a Nigerian transfer receipt and writes the complaint when your bank misses its deadline.

**3. What it does and how you built it**

**Problem:** A transfer says "Debited" but never arrives. The CBN gives banks 24 hours to reverse it, but few people know, and the 30-digit session ID that traces the money is unreadable.

**Solution:** Debited reads the ID from your receipt, shows the sending bank and exact second, tells you which deadline has passed, and writes the complaint. Nothing leaves your phone.

**Stack:** React, TypeScript and Vite, as a static site on Cloudflare Pages. On-device reading with tesseract.js and pdf.js. No server, no sign-up. Tested with Vitest and Playwright. Built with Claude Code.

**What's next:** More verified bank contacts, wrong-account transfers, and receipt sharing straight from bank apps.

**4. Live link**
https://debited.pages.dev

**5. Code repository**
https://github.com/Emediong-Etuk/debited

**6. X post**
https://x.com/gregwrites_yy/status/2133548057878827480

---

## Short version (about 600 characters)

**Debited** reads the 30-digit session ID on a Nigerian bank transfer receipt and turns it into a complaint.

When a transfer says "Debited" but never arrives, the CBN gives the bank 24 hours to reverse it. The session ID
shows which bank sent the money and the exact second. Debited reads it on your phone, you confirm the digits,
it tells you which deadline has passed, and it writes the complaint to the right bank with the rule quoted.

No server, no sign-up, works offline. Your receipt never leaves your phone.

Live: https://debited.pages.dev · Code: https://github.com/Emediong-Etuk/debited

---

## Full version

**Project:** Debited
**Track:** 2, Fintech and payments
**Entrant:** solo
**Live app:** https://debited.pages.dev ([try the sample](https://debited.pages.dev/?sample=1), [proof page](https://debited.pages.dev/proof))
**Code:** https://github.com/Emediong-Etuk/debited (MIT)
**Demo video (1:39):** https://x.com/gregwrites_yy/status/2133548057878827480

### The problem

Your bank app says "Debited." The person you paid says "Nothing came in."

Nigerians moved about ₦1 quadrillion through instant bank transfers in 2024, up from ₦38.2 trillion in 2016.
When a small share of that goes wrong, a lot of people are stuck. In 2025, the CBN received 23,129 complaints
from bank customers and ordered ₦19.12 billion in refunds.

The rule has existed since 2018. The CBN's instant-transfer regulation lists "A failed NIP transaction not
reversed into customer's account within 24 hours" as an abuse, with a ₦10,000 sanction on the bank for each
one. On the receiving side, the bank has 4 minutes to credit an incoming transfer.

Most people don't know these deadlines. And the one thing that traces the money, the 30-digit session ID on the
receipt, looks like random numbers.

### What Debited does

1. **Drop in your receipt:** a photo, a PDF or pasted text.
2. **It reads the session ID on your phone.** The first 6 digits are the sending bank's code. The next 12 are
   the exact second it was sent, in Lagos time. The last 12 are a serial number.
3. **You confirm the digits.** Nothing is built until you tap "These match".
4. **You say whether you sent or are expecting the money.** Debited tells you which deadline has passed, or how
   long to wait.
5. **It writes the complaint:** the session ID, the time, and the CBN rule quoted word for word with its source.
   It also writes a copy for the CBN, to use if the bank doesn't respond in time.

You send it yourself. Debited never contacts your bank.

For transfers inside one bank or app, which don't go over NIP and have no session ID, Debited says the NIP
deadlines don't apply, points you to in-app support, and writes no complaint.

### What makes it safe

- **Your receipt never leaves your phone.** It's a static site with no server, no database and no analytics.
  It makes no requests to other sites, and it works offline after the first visit.
- **It never asks for a PIN, OTP, BVN, NIN, password or card number.** If you paste one by mistake, it removes
  it and tells you why.
- **It never guesses a bank's email address.** Fake bank help desks are a common scam. A complaint channel goes
  in only after it has been read on the bank's own website, with a screenshot in the repo. For any other bank,
  Debited sends you to the bank's in-app support with the text ready to paste.
- **It never says a transfer is real, fake, failed or successful,** and never says you are owed money. It can't
  see inside a bank.
- **Strict security headers:** a Content-Security-Policy with no inline scripts, plus HSTS, nosniff,
  no-referrer and a Permissions-Policy. Anyone can check that the live site matches the code with
  `npm run verify -- --url https://debited.pages.dev`.

### How it was tested

| What | Result |
|---|---|
| Unit tests | 365, run in 4 time zones (a wrong time zone means a wrong deadline) |
| Browser tests at phone width | 49 passed across Chromium, WebKit and Firefox, 5 skipped by design |
| Mutation testing on the core logic | 95.52% of mutants killed |
| Reading 220 synthetic sample receipts | 95.0% exact on all 30 digits |
| The entrant's own real receipts | 10 receipts from 5 apps. 5 had a session ID: all 5 decoded to the right time, 4 named the right bank, and 1 showed "unknown" because its code isn't on the list yet |
| Offline | Zero network requests from receipt to complaint, in an automated test |
| Size and speed | 123 KB of JavaScript on first load; 1.13 s to show the main content on emulated slow 4G |

### Where it stands, honestly

The project set itself three evidence gates before building. Their status, as recorded in `docs/GATES.md`:

- **G1, real receipts:** 10 receipts from 5 apps, so the count is met, but only 5 of 10 carry a session ID,
  against a target of 80%. The 5 without one were mostly same-app transfers, so Debited now offers manual
  entry on the first screen and handles same-app transfers separately.
- **G2, the rule:** the CBN regulation's text is quoted from the original PDF. A check for later amendments is
  still open.
- **G3, bank contacts:** 3 of 12 institutions' complaint channels are verified (FCMB, UBA and Kuda). The rest
  fall back to in-app support.

Real users so far: none. Results from real people, good or bad, will be published on the proof page with their
consent.

### What's next

More verified bank contacts; support for the newer National Payment Stack once NIBSS publishes its ID format;
wrong-account transfers; and sharing a receipt straight from an Android bank app.

---

## Credits

**AI tools**
- **Claude (Anthropic), through Claude Code:** wrote most of the code, tests and documents under my direction.
  I set the product, reviewed the work, and supplied the real receipts, bank-contact checks and testing.
- **ElevenLabs:** the demo video's voiceover is an AI voice ("Chinedu – Clear Nigerian Explainer") reading the
  script in `docs/video/demo.md`.

**Libraries**
- In the app: React and React DOM (MIT), Motion (MIT), driver.js (MIT), tesseract.js with the `eng` model
  (Apache-2.0), pdf.js (Apache-2.0). Fonts: Schibsted Grotesk and IBM Plex Mono (SIL OFL), via Fontsource.
- For building and testing: Vite, Vitest, fast-check, TypeScript, ESLint, Playwright, axe-core and Stryker.
- For the demo video: ffmpeg, libass and fontTools.

**Data**
- CBN, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria* (circular
  BPS/DIR/GEN/CIR/05/011, 2018), and the CBN consumer complaint guide.
- Session-ID samples from the project brief, credited there to Monnify's and 9jaPay's API documentation. The first
  Monnify sample was not found in Monnify's webhook docs on 17 Dec 2026.
- Bank complaint channels, read on each institution's own website (screenshots in `evidence/contacts/`).

No bank, NIBSS or CBN logos are used. Debited is an independent tool, not affiliated with any bank, NIBSS or
the CBN, and it is not legal advice.

---

## Where the numbers come from

| Claim | Source |
|---|---|
| About ₦1 quadrillion (₦1.07 quadrillion) in 2024 | NIBSS data, reported by [Vanguard](https://www.vanguardngr.com/2025/01/nigerias-instant-payment-transactions-hit-n1-07-quadrillion-in-2024-nibss/) and [TheCable](https://www.thecable.ng/nibss-e-payment-transactions-rose-to-n1-quadrillion-in-2024-up-by-n469trn/) |
| ₦38.2 trillion in 2016 | NIBSS figures, summarised by [Idris Abubakar on Medium](https://medium.com/@idrisabubakar/nigerian-digital-payments-industry-is-having-its-best-year-ever-e8de6ef9082b) |
| 23,129 complaints and ₦19.12 billion in CBN-ordered refunds in 2025 | CBN 2025 Annual Report, reported by [Legit.ng](https://www.legit.ng/business-economy/money/1722300-cbn-orders-n19bn-refunds-bank-customer-complaints-rise-11-2025/) and [Leadership](https://leadership.ng/cbn-refunds-n19-12bn-329-3m-to-customers-flags-13117-fraud-linked-bvns/) |
| The 24-hour rule, the 4-minute rule and the ₦10,000 sanction | CBN regulation, s.11, items 1 and 2. Copy in [`evidence/cbn-regulation/`](../../evidence/cbn-regulation/) |
| Test, mutation, OCR, size and speed figures | [docs/TEST_REPORT.md](../TEST_REPORT.md) |
| Receipts and gate status | [docs/GATES.md](../GATES.md) |
| Verified contacts | [`src/data/contacts.json`](../../src/data/contacts.json), [`evidence/contacts/`](../../evidence/contacts/) |
