# Gates

Each gate records the date, the evidence and the decision. A gate that cannot be answered yet says
**BLOCKED** and why. Nothing here is filled in from memory.

---

## G1. Do real receipts carry a readable session ID today?

**Status: FAIL as written (16 Dec 2026): 3 of 8 receipts carry a session ID. Every one of the 3 decoded correctly. Fallback applied; see the decision below. More receipts still wanted.**

Needed: at least 8 real receipts from at least 5 apps (OPay, PalmPay, Moniepoint, Kuda, GTBank, Access,
First Bank, UBA, Zenith), the owner's own or shared with permission. Each will be decoded and its bank and
time compared with what the receipt prints. Results go in the table below and redacted copies in
`evidence/receipts/`.

| # | App | 30-digit ID present | Decoded bank | Printed bank | Decoded time | Printed time | Δ | Match |
|---|---|---|---|---|---|---|---|---|
| 1 | OPay | No | n/a | not reported | n/a | 16 Dec 2026 22:02:31 | n/a | n/a |
| 2 | Grey | Yes | matched (owner) | not reported | matched (owner) | 16 Dec 2026 13:49 | none reported | Yes |
| 3 | FirstBank | No | n/a | not reported | n/a | 12 Dec 2026 13:42 | n/a | n/a |
| 4 | FairMoney | No | n/a | not reported | n/a | 6 Dec 2026 09:28:33 debited, 09:28:36 received | n/a | n/a |
| 5 | OPay | Yes | matched (owner) | not reported | matched (owner) | 16 Dec 2026 21:55:25 | none reported | Yes |
| 6 | Grey | Yes | matched (owner) | not reported | matched (owner) | 11 Dec 2026 20:09 | none reported | Yes |
| 7 | FirstBank | No | n/a | not reported | n/a | 9 Dec 2026 12:52 | n/a | n/a |
| 8 | FairMoney | No | n/a | not reported | n/a | 26 Nov 2026 10:06:36 | n/a | n/a |

Source: the owner, 16 Dec 2026, from the owner's own receipt screenshots, reported as app, whether a session ID was
present, and the time. The screenshots themselves are not in the repo. Times are copied exactly as reported.
"Not reported" means the owner did not give that value; nothing has been filled in.

Note on #4: the FairMoney receipt prints two times: 09:28:33, when the sender was debited, and 09:28:36, when
the receiver was credited.

**Tally so far:** 8 receipts from 4 apps (target: 5 apps). 3 of 8 (37.5 %) carry a session ID: both Grey
receipts and one of the two OPay receipts. Neither FirstBank receipt nor either FairMoney receipt does.

**Questions asked 16 Dec, and the owner's answers the same day:**

1. *For #1, #3, #4, #7 and #8, is there no session ID on the receipt, or did Debited miss one?* None on the
   receipt. Each shows the app's own transaction ID instead. So the reader did not miss anything.
2. *Were any of those transfers to an account at the same bank or app?* "Yes." The answer was not broken down
   by receipt, so we do not claim that all five were.
3. *For #2, #5 and #6, did the bank and time Debited showed agree with the receipt?* Yes, both, on all three.
4. *Where do the times come from?* See the note on #4 above.

**Result under the rule as written: FAIL.** 3 of 8 (37.5 %) carry an ID, against 80 %, and the receipts come
from 4 apps, against 5. Every receipt that did carry an ID decoded to the right bank and time (3 of 3, from 2
apps); that is too few to claim more.

**Decision (16 Dec 2026).** The fallback says manual entry becomes the front door. The evidence says two
things the rule did not foresee. First, reading was right every time an ID existed. Second, at least some
receipts without an ID were same-institution transfers, which do not go over NIP, so the NIP rule does not
cover them at all, and a manual NIP complaint would be wrong for them. Following the evidence:

- *Enter the details yourself* moves from a footnote into the main row of buttons on the first screen, next to
  *Choose receipt*. Reading stays the first button.
- The manual path now asks first whether both accounts are at the same bank or app. If they are, it says the
  NIP deadlines do not apply, points to the institution's in-app support with the transaction ID, and writes
  no complaint.
- When no session ID is found, the message no longer suggests the screenshot was the problem only; it says
  same-institution receipts usually have none.

Still wanted: more receipts, from at least one more app, and especially transfers between two different
institutions (GTBank, Access, Kuda, Moniepoint, PalmPay and so on).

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

**Status: OPEN, 3 of 12 (17 Dec 2026).** The owner read 12 institutions' contact pages on their own sites; 3
are in `contacts.json`. The rest are listed below with the reason. The bar is 12.

16 Dec: attempted for 19 institutions (GTBank, Access, First Bank, UBA, Zenith, FCMB, Kuda, OPay, PalmPay,
Moniepoint, Wema, Sterling, Fidelity, Union, Stanbic IBTC, Ecobank, Polaris, Keystone, Providus). Every
institution's own domain was rejected by the sandbox network policy. **Zero addresses verified.**

Decision until unblocked: `contacts.json` ships empty. Every bank gets "use your bank's in-app support" plus
the complaint text to copy. No address is taken from memory, a blog or a directory, and CI refuses any entry
without a same-domain source URL and a check date within 30 days.

**Evidence, 17 Dec 2026 (owner):** most of the apps checked offer a complaint *form*, not an email address.
Following the evidence, G3 now counts verified complaint **channels**: a published email, a form on the
institution's own domain, or a statement on that domain that complaints go through the app. The same rules
apply to all three: the source page must be on the institution's own domain, a form URL must be https on that
domain too, and the check must be within 30 days. A form hosted on someone else's domain (a forms or
help-desk service) is refused by CI for now, because a look-alike is too easy to make; such a case is
recorded here and decided by hand. In the app, a form gets a "Copy, then open the form" button; an in-app
channel gets a plain note; email works as before.

### Owner's check, 17 Dec 2026

The owner opened each page in their own browser and took a screenshot of it: `evidence/contacts/`, one PNG per
institution. Before committing, the browser's tab strip, bookmarks bar and extension icons were covered with solid
grey, because they show the owner's own browsing and have nothing to do with the bank; the address bar and the
page are untouched. The table gives what the owner reported, corrected where the screenshot shows otherwise. "Domain corroborated" means an independent source (app-store listing, Wikipedia or the institution's
own FAQ, seen as search results on 17 Dec) names the same domain, and for emails the same address. That is a
cross-check, not the source: the source is the institution's own page.

| # | Institution | Code | Channel | Source page (owner) | Domain corroborated | In `contacts.json` |
|---|---|---|---|---|---|---|
| 1 | First Bank | none on our list | form | firstbankgroup.com/ng/contact/ | **No.** Independent sources name firstbanknigeria.com; a search for firstbankgroup.com found nothing | No: domain unconfirmed, and no NIP code with a source |
| 2 | OPay | 100004 | form | opayweb.com/report | Yes (App Store) | **No, for now.** The form is headed "Enter Your Complaint", but asks for a category "such as fraud or money laundering": it reads as a misconduct report, and the screenshot does not show whether a failed transfer is one of the categories. |
| 3 | PalmPay | 100033 | phone only, for customers | palmpay.com/company/contact/ | Yes (Wikipedia, App Store) | **No.** The screenshot shows the page's form is "Contact Sales", the email is for "Business Inquiry" (on palmpay-inc.com), and customer service is a phone line, +234 201 888 6888. Phones are not a channel Debited stores. |
| 4 | Moniepoint | 090405 | AI chat on the website (it offers a "Transfer Issue" option) | moniepoint.com/ng/contact | n/a | No: a chat is not an email, a form, or a statement that complaints go through the app. The app falls back to in-app support. |
| 5 | Kuda | 090267 | email help@kuda.com | kuda.com/contact/ | Yes (Kuda's own FAQ) | Yes, email |
| 6 | Flutterwave | n/a | sales email | flutterwave.com/ng/contact-sales | n/a | No: a sales contact, and not a bank where a customer's transfer is held. Complaints go to the customer's own bank. |
| 7 | FCMB | 000003 | email customerservice@fcmb.com | fcmb.com/customer-service.php | Yes (App Store) | Yes, email |
| 8 | Paystack | n/a | sales form | paystack.com/contact/sales | n/a | No: same reason as Flutterwave |
| 9 | UBA | 000004 | email cfc@ubagroup.com, and a form | ubagroup.com/help/contact-us/ | Yes (UBA's Nigerian help page) | Yes, email, with the form as a second button. The page says: "If you have an inquiry, request, complaint, or suggestion, please contact us." |
| 10 | Interswitch | n/a | support email | interswitchgroup.com/support | n/a | No: a payment switch, not the customer's bank |
| 11 | Zenith Bank | none on our list | email zenithdirect@zenithbank.com | zenithbank.com/customer-service | not checked | No: no NIP code with a source yet |
| 12 | Wema Bank | none on our list | email PURPLECONNECT@WEMABANK.COM, and a form | wemabank.com/contact-us | not checked | No: no NIP code with a source yet |

URLs are stored as the owner gave them, with `https://` added; the owner's address bar did not show the scheme.
Where a page has a customer form, the form URL is that page. Search did not confirm the 6-digit NIP codes
for First Bank, Zenith or Wema (only their 3-digit CBN codes), so they are not added: a contact is reachable
only through an institution code. A session ID from a real transfer sent from one of those banks would give the
code from its first six digits.

Re-check by 16 Jan 2027: CI fails on any contact checked more than 30 days earlier.

---

## Network note

Hosts needed for G2/G3: www.cbn.gov.ng, nibss-plc.com.ng, www.globusbank.com, and each bank's own domain.
Creating a dedicated sandbox environment was refused on 16 Dec because the account is at its limit of
10 personal environments. The owner can archive one in Settings → Environments, or verify these pages from
his own browser and give us the URL and the text.
