# X long-form post: Debited

One post. A post over 280 characters needs X Premium; X allows up to 25,000. Attach `debited-demo.mp4`. Copy everything between the two lines.

---

Your bank app says "Debited."
The person you paid says "Nothing came in."

You refresh. You wait. You call the bank and they tell you to "exercise patience."

I built a free tool for that moment. Here's why, and how it works.

**We transfer more than ever**

In 2011, NIBSS built NIP, the system behind almost every "instant" bank transfer in Nigeria. Look at how it grew:

• 2016: ₦38.2 trillion
• 2022: ₦387.1 trillion
• 2023: ₦600 trillion
• 2024: about ₦1 quadrillion, in roughly 11 billion transfers

That's ₦1,000 trillion in one year. With that many transfers, even a tiny failure rate leaves a lot of people stuck.

**And a lot of people are stuck**

In 2023, industry sources said about 40% of failed e-payments were still unresolved.

In 2025, the CBN got 23,129 complaints from bank customers. That's 10.5% more than in 2024. It ordered ₦19.12 billion in refunds.

**The rule has existed since 2018**

The CBN's instant transfer regulation lists this as an abuse:

"A failed NIP transaction not reversed into customer's account within 24 hours"

On the receiving side, the bank has 4 minutes to credit an incoming transfer.

Each breach carries a ₦10,000 sanction. That's a penalty on the bank, not money paid to you.

Most people don't know these deadlines. So they wait, or they send a vague complaint that's easy to ignore.

**The clue is already on your receipt**

Every NIP transfer has a 30-digit session ID. It looks like random numbers. It isn't:

090405 230626180003 067844645188

• 090405: the bank that sent it (Moniepoint)
• 230626180003: the exact second it was sent, 26 June 2023 at 18:00:03, Lagos time
• 067844645188: a serial number

(That's a public test ID from Monnify's docs, not anyone's real transfer.)

From those digits you know which bank to write to, and exactly how long it's been.

**So I built Debited**

1. Drop in your receipt: a photo, a PDF or pasted text
2. It reads the 30 digits on your phone
3. You check them and tap "These match". Nothing happens until you confirm.
4. You say if you sent or received the money. It tells you which deadline has passed, or how long to wait.
5. It writes the complaint for you: the session ID, the time, and the CBN rule quoted word for word, with its source.

You send it yourself. Debited never contacts your bank.

**Your receipt never leaves your phone**

• No server, no sign-up, no login, no tracking
• Works offline after your first visit. In my offline test it made zero network requests.
• Never asks for your PIN, OTP, BVN or card number. Paste one by mistake and it removes it and tells you why.
• Never guesses a bank's email. An address goes in only after I've checked it on the bank's own website. Three are verified so far.

**What I tested, honestly**

• 365 automated tests, run in 4 time zones, because a wrong time zone means a wrong deadline
• 49 browser tests on the engines behind Chrome, Safari and Firefox
• 220 sample receipts: 95% read exactly right
• 8 of my own real receipts, from 4 apps

That last one surprised me. Only 3 of my 8 receipts showed a session ID. The other 5 only had the app's own transaction ID. All 3 that had one decoded to the right bank and the right second.

What I can't claim yet is real users. Right now there are zero. That's why I'm posting this.

**What it won't do**

It won't tell you a transfer is fake, failed or successful. It can't see inside your bank.

It won't tell you you're owed money.

It helps you ask the right bank, at the right time, with the right facts.

**Try it**

debited.pages.dev

No stuck transfer? Tap "Try a sample". I hope you never need it for real.

The code is open: github.com/Emediong-Etuk/debited

If you try it, tell me what broke.

#zurahack @zura_hack

---

## Where each number comes from

**About transfers in Nigeria**

| Claim | Source |
|---|---|
| NIP built by NIBSS in 2011 | [CBN, Payment Modes](https://www.cbn.gov.ng/PaymentsSystem/modes.html); [dpi.africa](https://dpi.africa/feature-instant-payments-thrive-in-nigeria-amidst-operational-challenges/) |
| ₦38.2 trillion (2016) and ₦387.1 trillion (2022) | NIBSS figures, summarised by [Idris Abubakar on Medium](https://medium.com/@idrisabubakar/nigerian-digital-payments-industry-is-having-its-best-year-ever-e8de6ef9082b) |
| ₦600.36 trillion (2023) and about ₦1.07 quadrillion (2024) | NIBSS data, reported by [Vanguard](https://www.vanguardngr.com/2025/01/nigerias-instant-payment-transactions-hit-n1-07-quadrillion-in-2024-nibss/) and [TheCable](https://www.thecable.ng/nibss-e-payment-transactions-rose-to-n1-quadrillion-in-2024-up-by-n469trn/) |
| About 11 billion transfers in 2024 | [NIBSS, citing the CBN](https://nibss-plc.com.ng/instant-payment-transactions-rise-by-120-in-2yrs-cbn/) (outlets report 10.5 to 11.2 billion) |
| About 40% of failed e-payments unresolved in 2023 | Industry sources quoted by [The Guardian Nigeria](https://guardian.ng/news/40-of-failed-transactions-unresolved-as-epayments-hit-n49-4-trillion/) and [Technext](https://technext24.com/industry-analysis/unresolved-failed-transactions-hit-40/). NIBSS did not confirm this figure. |
| 23,129 complaints in 2025 (up from 20,925 in 2024), ₦19.12 billion in CBN-ordered refunds | CBN 2025 Annual Report, reported by [Legit.ng](https://www.legit.ng/business-economy/money/1722300-cbn-orders-n19bn-refunds-bank-customer-complaints-rise-11-2025/) and [Leadership](https://leadership.ng/cbn-refunds-n19-12bn-329-3m-to-customers-flags-13117-fraud-linked-bvns/) |
| The 24-hour rule (quoted), the 4-minute rule and the ₦10,000 sanction | CBN, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria*, s.11, items 1 and 2 (circular BPS/DIR/GEN/CIR/05/011, 2018). Copy in [`evidence/cbn-regulation/`](../../evidence/cbn-regulation/) |

**About Debited** (all in this repository)

| Claim | Source |
|---|---|
| 365 automated tests in 4 time zones | `npm run check`; CI matrix in `.github/workflows/ci.yml` |
| 49 browser tests on Chromium, WebKit and Firefox | [docs/TEST_REPORT.md](../TEST_REPORT.md) |
| 95% exact on 220 sample receipts | [`evidence/ocr/synthetic-run2.json`](../../evidence/ocr/synthetic-run2.json) (209 of 220) |
| 8 of the owner's receipts from 4 apps; 3 with a session ID, all 3 decoded right | [docs/GATES.md](../GATES.md), G1 |
| 3 verified bank contacts | [`src/data/contacts.json`](../../src/data/contacts.json); screenshots in [`evidence/contacts/`](../../evidence/contacts/) |
| Zero network requests offline | `tests/e2e/offline.spec.ts` and the offline demo video |
| PINs removed | Test "hostile text is shown as text, and PINs are dropped" in `tests/e2e/flows.spec.ts` |
| The example session ID | Monnify's public API docs (also decoded on [/proof](https://debited.pages.dev/proof)) |

## Before you post

- Don't change a number without changing its source.
- Never write "you are owed ₦10,000" or "get your money back".
