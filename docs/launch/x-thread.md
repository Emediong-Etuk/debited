# X thread: Debited

Post the demo video with post 1. Each post fits in 280 characters (links count as 23 on X).

---

**1/9**

Your bank app says "Debited."
The person you paid says "Nothing came in."

Your money is stuck somewhere. And the one thing that can trace it is a 30-digit number on your receipt that most people can't read.

So I built a free tool that reads it for you. 🧵

---

**2/9**

This happens more than you think, because we transfer A LOT.

Bank transfers in Nigeria (NIBSS data):
• 2016: ₦38.2 trillion
• 2022: ₦387.1 trillion
• 2024: about ₦1 quadrillion, in about 11 billion transfers

More transfers, more that go wrong.

---

**3/9**

And people do complain:

• 2025: the CBN got 23,129 complaints, up 10.5% from 2024
• The CBN ordered ₦19.12 billion in refunds to customers
• In 2023, industry sources said about 40% of failed e-payments were still unresolved

---

**4/9**

The rule has been there since 2018.

The CBN's instant-transfer regulation calls this an abuse:
"A failed NIP transaction not reversed into customer's account within 24 hours"

The bank faces a ₦10,000 sanction per transfer. That's a penalty on the bank, not money paid to you.

---

**5/9**

The secret is the session ID. Its 30 digits mean something:

090405 → the bank that sent it (Moniepoint)
230626180003 → the exact second: 26 Jun 2023, 18:00:03
067844645188 → a serial number

(That's a public test ID from Monnify's docs.)

---

**6/9**

So I built Debited:

1. Drop in your receipt (photo, PDF or text)
2. It reads the 30 digits on your phone
3. You check them and tap "These match"
4. It tells you which deadline has passed
5. It writes the complaint to your bank

You send it yourself.

---

**7/9**

Your receipt never leaves your phone.

• No server, no sign-up, no login
• Works offline after your first visit
• Never asks for your PIN, OTP or BVN. Paste one by mistake and it's removed
• Never guesses a bank's email. Only 3 are verified so far

---

**8/9**

What I've tested, honestly:

• 365 automated tests, in 4 time zones
• 220 sample receipts: 95% read exactly right
• 10 of my receipts: only 5 had a session ID. All 5 got the time right; 1 bank showed "unknown"

Real users so far: zero. That's why I'm posting this.

---

**9/9**

Try it: debited.pages.dev

No stuck transfer? Tap "Try a sample". (I hope you never need it.)

The code is open: github.com/Emediong-Etuk/debited

Built for #zurahack @zura_hack

---

## One-post version (for X Premium long posts)

Your bank app says "Debited." The person you paid says "Nothing came in."

Since 2018, the CBN has called it an abuse when a failed transfer isn't reversed within 24 hours. But to complain well, you need the 30-digit session ID on your receipt, and almost nobody can read it.

The first 6 digits are the bank that sent the money. The next 12 are the exact second it was sent. I built Debited to read them for you.

Drop in your receipt. It reads the ID on your phone, tells you which deadline has passed, and writes the complaint to your bank. You send it yourself. No server, no sign-up, and your receipt never leaves your phone.

Why it matters: Nigerians moved about ₦1 quadrillion through bank transfers in 2024. In 2025, the CBN got 23,129 complaints, and ₦19.12 billion was refunded to customers.

Honest numbers: 365 automated tests, 95% exact on 220 sample receipts, and 3 of my own real receipts decoded right. Real users: zero so far. Be the first.

debited.pages.dev
github.com/Emediong-Etuk/debited
#zurahack @zura_hack

---

## Where each number comes from

**About transfers in Nigeria**

| Claim | Source |
|---|---|
| ₦38.2 trillion (2016) and ₦387.1 trillion (2022) in bank transfers | NIBSS figures, summarised by [Idris Abubakar on Medium](https://medium.com/@idrisabubakar/nigerian-digital-payments-industry-is-having-its-best-year-ever-e8de6ef9082b) |
| About ₦1.07 quadrillion in instant transfers in 2024, up from ₦600.36 trillion in 2023 | NIBSS data, reported by [Vanguard](https://www.vanguardngr.com/2025/01/nigerias-instant-payment-transactions-hit-n1-07-quadrillion-in-2024-nibss/) and [TheCable](https://www.thecable.ng/nibss-e-payment-transactions-rose-to-n1-quadrillion-in-2024-up-by-n469trn/) |
| About 11 billion transfers in 2024 | [NIBSS, citing the CBN](https://nibss-plc.com.ng/instant-payment-transactions-rise-by-120-in-2yrs-cbn/) (outlets report 10.5 to 11.2 billion) |
| 23,129 complaints in 2025 (up from 20,925 in 2024), ₦19.12 billion in CBN-ordered refunds | CBN 2025 Annual Report, reported by [Legit.ng](https://www.legit.ng/business-economy/money/1722300-cbn-orders-n19bn-refunds-bank-customer-complaints-rise-11-2025/) and [Leadership](https://leadership.ng/cbn-refunds-n19-12bn-329-3m-to-customers-flags-13117-fraud-linked-bvns/) |
| About 40% of failed e-payments unresolved in 2023 | Industry sources quoted by [The Guardian Nigeria](https://guardian.ng/news/40-of-failed-transactions-unresolved-as-epayments-hit-n49-4-trillion/) and [Technext](https://technext24.com/industry-analysis/unresolved-failed-transactions-hit-40/). NIBSS did not confirm this figure. |
| The 24-hour rule and the ₦10,000 sanction, quoted word for word | CBN, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria*, s.11, item 1 (circular BPS/DIR/GEN/CIR/05/011, 2018). Copy and hash in [`evidence/cbn-regulation/`](../../evidence/cbn-regulation/) |

**About Debited** (all in this repository)

| Claim | Source |
|---|---|
| 365 automated tests in 4 time zones | `npm run check`; CI matrix in `.github/workflows/ci.yml` |
| 95% exact on 220 sample receipts | [`evidence/ocr/synthetic-run2.json`](../../evidence/ocr/synthetic-run2.json) (209 of 220) |
| 10 of the owner's receipts from 5 apps; 5 with a session ID; all 5 times right, 4 banks right, 1 code unknown | [docs/GATES.md](../GATES.md), G1 |
| 3 verified bank contacts | [`src/data/contacts.json`](../../src/data/contacts.json), screenshots in [`evidence/contacts/`](../../evidence/contacts/) |
| No server, works offline, removes PINs | [docs/SECURITY.md](../SECURITY.md); tests `offline.spec.ts` and "hostile text is shown as text, and PINs are dropped" |
| The example session ID | From the project brief, which credited Monnify's docs. **Correction, 17 Dec 2026:** the owner searched Monnify's webhook docs and did not find it, so "from Monnify's docs" in the posted text is not confirmed. It still decodes as shown (see [/proof](https://debited.pages.dev/proof)). |

## Before you post

- Attach `debited-demo.mp4` to post 1. Most people watch muted, and the captions are burned in.
- Don't change the numbers without changing the source. Never write "you are owed ₦10,000" or "get your money back".
- If anyone tries it and gets a result, good or bad, tell me so it can go in "Real-world results" (with their consent).
