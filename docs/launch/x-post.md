# X long-form post: Debited

One post, about 1,500 characters. A post over 280 characters needs X Premium. Attach `debited-demo.mp4`. Copy everything between the two lines.

---

Your bank app says "Debited."
The person you paid says "Nothing came in."

I built a free tool for that moment.

**Why it matters**

Nigerians moved about ₦1 quadrillion through instant transfers in 2024, up from ₦38.2 trillion in 2016. In 2025, the CBN got 23,129 complaints from bank customers and ordered ₦19.12 billion in refunds.

Since 2018, the CBN has called it an abuse when a failed transfer isn't reversed within 24 hours. Most people don't know that.

**The clue is on your receipt**

Every transfer between two different banks or apps has a 30-digit session ID:

090405 230626180003 067844645188

• 090405: the sending bank (Moniepoint)
• 230626180003: the exact second, 26 June 2023, 18:00:03
• the rest: a serial number

(That's a public test ID from Monnify's docs.)

**What Debited does**

Drop in your receipt. It reads the ID on your phone, you confirm the digits, and it tells you which deadline has passed. Then it writes the complaint to the right bank, with the CBN rule quoted. You send it yourself.

No server, no sign-up. Your receipt never leaves your phone. It never asks for your PIN or OTP.

**Honest numbers**

365 automated tests. 95% read exactly right on 220 sample receipts. Only 5 of my own 10 receipts, from 5 apps, had a session ID. All 5 decoded to the right time, and 4 to the right bank. The other bank isn't on my list yet, so Debited said "unknown" instead of guessing.

Real users: zero so far. Be the first.

debited.pages.dev
github.com/Emediong-Etuk/debited

#zurahack @zura_hack

---

## Where each number comes from

**About transfers in Nigeria**

| Claim | Source |
|---|---|
| About ₦1 quadrillion (₦1.07 quadrillion) in 2024 | NIBSS data, reported by [Vanguard](https://www.vanguardngr.com/2025/01/nigerias-instant-payment-transactions-hit-n1-07-quadrillion-in-2024-nibss/) and [TheCable](https://www.thecable.ng/nibss-e-payment-transactions-rose-to-n1-quadrillion-in-2024-up-by-n469trn/) |
| ₦38.2 trillion in 2016 | NIBSS figures, summarised by [Idris Abubakar on Medium](https://medium.com/@idrisabubakar/nigerian-digital-payments-industry-is-having-its-best-year-ever-e8de6ef9082b) |
| 23,129 complaints and ₦19.12 billion in CBN-ordered refunds in 2025 | CBN 2025 Annual Report, reported by [Legit.ng](https://www.legit.ng/business-economy/money/1722300-cbn-orders-n19bn-refunds-bank-customer-complaints-rise-11-2025/) and [Leadership](https://leadership.ng/cbn-refunds-n19-12bn-329-3m-to-customers-flags-13117-fraud-linked-bvns/) |
| The 24-hour rule | CBN, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria*, s.11, item 1 (circular BPS/DIR/GEN/CIR/05/011, 2018). Copy in [`evidence/cbn-regulation/`](../../evidence/cbn-regulation/) |

**About Debited** (all in this repository)

| Claim | Source |
|---|---|
| 365 automated tests | `npm run check`; CI matrix in `.github/workflows/ci.yml` |
| 95% exact on 220 sample receipts | [`evidence/ocr/synthetic-run2.json`](../../evidence/ocr/synthetic-run2.json) (209 of 220) |
| 10 of the owner's receipts from 5 apps; 5 with a session ID; all 5 times right, 4 banks right, 1 code unknown | [docs/GATES.md](../GATES.md), G1 |
| The example session ID | From the project brief, which credited Monnify's docs. **Correction, 17 Dec 2026:** the owner searched Monnify's webhook docs and did not find it, so "from Monnify's docs" in the posted text is not confirmed. It still decodes as shown (see [/proof](https://debited.pages.dev/proof)). |

## Before you post

- Don't change a number without changing its source.
- Never write "you are owed ₦10,000" or "get your money back".
