# Gates

Each gate records the date, the evidence and the decision. A gate that cannot be answered yet says
**BLOCKED** and why. Nothing here is filled in from memory.

---

## G1. Do real receipts carry a readable session ID today?

**Status: OPEN. First 8 receipts reported by the owner (16 Dec 2026); 4 questions outstanding (below).**

Needed: at least 8 real receipts from at least 5 apps (OPay, PalmPay, Moniepoint, Kuda, GTBank, Access,
First Bank, UBA, Zenith), the owner's own or shared with permission. Each will be decoded and its bank and
time compared with what the receipt prints. Results go in the table below and redacted copies in
`evidence/receipts/`.

| # | App | 30-digit ID present | Decoded bank | Printed bank | Decoded time | Printed time | Δ | Match |
|---|---|---|---|---|---|---|---|---|
| 1 | OPay | No | n/a | not reported | n/a | 16 Dec 2026 22:02:31 | n/a | n/a |
| 2 | Grey | Yes | not reported | not reported | not reported | 16 Dec 2026 13:49 | ? | ? |
| 3 | FirstBank | No | n/a | not reported | n/a | 12 Dec 2026 13:42 | n/a | n/a |
| 4 | FairMoney | No | n/a | not reported | n/a | 6 Dec 2026 09:28:36 (also 09:28:33, see note) | n/a | n/a |
| 5 | OPay | Yes | not reported | not reported | not reported | 16 Dec 2026 21:55:25 | ? | ? |
| 6 | Grey | Yes | not reported | not reported | not reported | 11 Dec 2026 20:09 | ? | ? |
| 7 | FirstBank | No | n/a | not reported | n/a | 9 Dec 2026 12:52 | n/a | n/a |
| 8 | FairMoney | No | n/a | not reported | n/a | 26 Nov 2026 10:06:36 | n/a | n/a |

Source: the owner, 16 Dec 2026, from the owner's own receipt screenshots, reported as app, whether a session ID was
present, and the time. The screenshots themselves are not in the repo. Times are copied exactly as reported.
Lagos time. "not reported" means the owner did not give that value; nothing has been filled in.

Note on #4: the owner gave two times, 09:28:36 ("time debited") and 09:28:33 ("time printed"). Which field on
the receipt each one comes from is one of the open questions.

**Tally so far:** 8 receipts from 4 apps (target: 5 apps). 3 of 8 (37.5 %) carry a session ID: both Grey
receipts and one of the two OPay receipts. Neither FirstBank receipt nor either FairMoney receipt does.

**Open questions (asked 16 Dec):**

1. For #1, #3, #4, #7 and #8: does the receipt itself have no session ID, or does it have one that Debited
   failed to find?
2. Were any of those transfers to an account at the same bank or app (for example OPay to OPay)? A transfer
   inside one institution does not go over NIP, so it has no NIP session ID, and the NIP rule does not apply
   to it.
3. For #2, #5 and #6: what bank and time did Debited show, and do they agree with the receipt?
4. In each row, does the time come from the receipt or from Debited?

**Reading so far, not yet a decision:** the 80 % pass mark is not met (37.5 %). If question 2 shows that
the receipts without an ID were all same-institution transfers, the right measure becomes "share of
inter-bank receipts with an ID", which would be 3 of 3. G1 is decided when the four questions are answered.

Pass: ≥ 80 % carry a 30-digit ID and every one decodes to the right bank within 5 minutes of the printed time.
Fail: manual entry (bank, date, time, reference) becomes the front door, and decoding becomes the shortcut.

**Interim decision (16 Dec):** build both paths from the start. Manual entry is a full path in `core/`, not
an afterthought, so a G1 failure changes only which button is biggest.

### NPS identifier format

Searched 16 Dec 2026. NIBSS's own NPS page (nibss-plc.com.ng/national-payment-stack/, seen as a search
result, not fetched; see network note below) says NPS uses ISO 20022 XML messaging and "multiple IDs based
on the ISO 20022 format". **No published description of the identifier printed on an NPS receipt was found.**
Decision: we do not guess it. A reference that is not a valid 30-digit NIP ID gets the honest "not a NIP
session ID" message and the manual path.

---

## G2. Is the rule still in force?

**Status: BLOCKED on network access (16 Dec 2026).**

The build sandbox's network policy rejects `www.cbn.gov.ng` (proxy HTTP 403, `connect_rejected`), so the
primary text, *Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria*
(cbn.gov.ng/Out/2018/BPSD/Regulation on Instant Payment.pdf), could not be read word for word.

What we have so far is **secondary only** and is not yet used as a quotation in the product:

- Search snippets of news reports (ThisDay 18 Sep 2018, Premium Times, Guardian, Sahara Reporters) and a
  law-firm note (Mondaq) give the circular as effective 2 Oct 2018, and paraphrase: failed NIP not reversed
  within 24 hours of a sender or beneficiary complaint, ₦10,000 per item; inward NIP not applied beyond
  4 minutes, ₦10,000 per item.
- One search snippet describes the regulation's definition of "instant" as delivery within 1 minute.
- Search for a later amendment or replacement (2024–2026) found none. **Absence in search is not proof**;
  this must be re-checked on cbn.gov.ng's circulars page.

Decision until unblocked: `rules.json` carries the rule text marked `verification: "secondary"` and the UI
shows "quoted from a secondary copy; CBN original not yet checked". This flag must be cleared before
submission or stated as a limitation.

---

## G3. Are bank contacts verifiable?

**Status: BLOCKED on network access (16 Dec 2026).**

Attempted for 19 institutions (GTBank, Access, First Bank, UBA, Zenith, FCMB, Kuda, OPay, PalmPay,
Moniepoint, Wema, Sterling, Fidelity, Union, Stanbic IBTC, Ecobank, Polaris, Keystone, Providus). Every
institution's own domain was rejected by the sandbox network policy. **Zero addresses verified.**

Decision until unblocked: `contacts.json` ships empty. Every bank gets "use your bank's in-app support" plus
the complaint text to copy. No address is taken from memory, a blog or a directory, and CI refuses any entry
without a same-domain source URL and a check date within 30 days.

---

## Network note

Hosts needed for G2/G3: www.cbn.gov.ng, nibss-plc.com.ng, www.globusbank.com, and each bank's own domain.
Creating a dedicated sandbox environment was refused on 16 Dec because the account is at its limit of
10 personal environments. The owner can archive one in Settings → Environments, or verify these pages from
his own browser and give us the URL and the text.
