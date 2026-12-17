# Gates

Each gate records the date, the evidence and the decision. A gate that cannot be answered yet says
**BLOCKED** and why. Nothing here is filled in from memory.

---

## G1. Do real receipts carry a readable session ID today?

**Status: FAIL as written (17 Dec 2026): 10 receipts from 5 apps, so the app count is met, but only 5 of 10 carry a session ID (target 80 %). All 5 decoded to the printed time; 4 named the right bank and the 5th (#9) showed an unknown code instead of guessing. Fallback applied; see the decision below. More receipts still wanted.**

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
| 9 | OPay (received) | Yes | Unknown (code 090693) | AWE MFB | 16 Dec 2026 13:49:55 | 16 Dec 2026 13:49:55 | 0 s | Time yes; bank unknown, not wrong |
| 10 | PalmPay (sent) | Yes | PalmPay | OPay (the recipient's bank) | 16 Aug 2026 12:43:01 | 16 Aug 2026 12:43:01 | 0 s | Yes |

Source: the owner, 16 Dec 2026, from the owner's own receipt screenshots, reported as app, whether a session ID was
present, and the time. The screenshots themselves are not in the repo. Times are copied exactly as reported.
"Not reported" means the owner did not give that value; nothing has been filled in.

Note on #9 (added 17 Dec 2026, from the owner's screenshot of the OPay receipt, with the session ID and
transaction number covered): the receipt reads "Transfer from AWE MFB", and the printed bank above is copied
from it. The owner says the money came from their Grey account and that the other account is not at OPay.
Debited has no entry for Grey or AWE MFB. The owner pasted the ID into Debited the same day: the code is
090693, shown as unknown, and the time was 13:49:55, the same second the receipt prints. This one receipt
links code 090693 to the name "AWE MFB"; that is a lead, not a source. The code goes into
`institutions.json` only with an official source, and we do not record AWE MFB as Grey's bank.

Note on #10 (added 17 Dec 2026, from the owner's answers): the owner sent the money from PalmPay to an
account at OPay, so the receipt's printed bank is the recipient's. The session ID's code names the sending
institution, and Debited showed PalmPay, the app the money left from. The owner reports the time Debited showed
as the same as the receipt's.

Note on #4: the FairMoney receipt prints two times: 09:28:33, when the sender was debited, and 09:28:36, when
the receiver was credited.

**Tally so far:** 10 receipts from 5 apps (target met: 5 apps). 5 of 10 (50 %) carry a session ID: both Grey
receipts, two of the three OPay receipts and the PalmPay receipt. Neither FirstBank receipt nor either
FairMoney receipt does.

**Questions asked 16 Dec, and the owner's answers the same day:**

1. *For #1, #3, #4, #7 and #8, is there no session ID on the receipt, or did Debited miss one?* None on the
   receipt. Each shows the app's own transaction ID instead. So the reader did not miss anything.
2. *Were any of those transfers to an account at the same bank or app?* "Yes." The answer was not broken down
   by receipt, so we do not claim that all five were.
3. *For #2, #5 and #6, did the bank and time Debited showed agree with the receipt?* Yes, both, on all three.
4. *Where do the times come from?* See the note on #4 above.

**Result under the rule as written: FAIL.** 5 of 10 (50 %) carry an ID, against 80 %. The receipts now come
from 5 apps, which meets that part. Every receipt with an ID decoded to the printed time (5 of 5, from 3 apps).
4 of 5 named the right bank; the 4th has a code not on Debited's list, which it showed as unknown. That is too few to
claim more.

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

Still wanted: more receipts, especially transfers between two different institutions (GTBank, Access, Kuda,
Moniepoint and so on).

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

**Status: PASS for the text (17 Dec 2026). Amendment check still open.**

**17 Dec 2026: read in the CBN original.** The owner supplied the PDF, having been asked to download it from that
address on cbn.gov.ng (the build environment cannot reach it); it is in `evidence/cbn-regulation/` with its SHA-256. It is the circular BPS/DIR/GEN/CIR/05/011 of
13 September 2018 (effective 2 October 2018) with the regulation attached (dated July 2018, watermarked
APPROVED). Section 11 items 1 and 2 and section 5.3 item 4 are now quoted word for word in `rules.json`, marked
`primary`, and shown in the app and in the complaint. CI refuses a `primary` rule without its quote, and a unit
test pins the two s.11 quotes to the PDF's words.

What the original says, against what we had from secondary copies:

- **s.11 items 1 and 2: as paraphrased.** Both are listed as "Abuse", monitored "Based on complaints of sender
  and/ or beneficiary", sanction "N10,000.00 per item". The ₦10,000 is a sanction; nothing in the text pays it to
  the customer, which matches the product rule never to say the user is owed it.
- **The 24-hour start point is still not stated.** Item 1 says "not reversed into customer's account within 24
  hours" and does not say from when. The app keeps measuring from the transfer and keeps this as a limitation.
- **Stricter duties exist elsewhere in the text, without a listed sanction.** s.5.3(2): the receiving entity shall
  "apply Instant EFT proceeds to the customer's account within 60 seconds". s.5.2(8): the sending entity shall
  "Refund into customer's account full proceeds of failed transactions returned by the Receiving Entity within
  10minutes". s.10.1.2: "All Instant EFT disputes shall be resolved within 3-working days." The app keeps to the
  two sanctioned limits (24 hours, 4 minutes), because they are what the brief names; these are recorded for the
  write-up and a later version.
- **s.5.2(12)** supports Case A: the sending entity shall "Receive customer complaints regarding EFT problems, and
  pursue resolution to a logical conclusion".
- **s.12.0, Amendments,** describes how amendments are proposed; it does not list any.

Still open:

- **Amendments since 2018.** Search found none (16 Dec), but absence in search is not proof. Waiting on the owner
  to check the CBN circulars for anything after 2018 that amends or replaces this regulation.
- **The escalation rule** (complain to the bank first; CBN after 3 days without acknowledgement or 2 weeks
  unresolved) comes from the CBN's consumer guide, not this regulation. It stays `secondary` until that page is
  read.

16 Dec 2026 (superseded): the build environment could not reach cbn.gov.ng, so the rules were carried as
secondary paraphrases from news reports and a law-firm note.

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

## Test vectors

The sample session IDs used in tests, on `/proof` and in the demo came from the build brief, which credited
them to Monnify's and 9jaPay's public API documentation. On 17 Dec 2026 the owner searched Monnify's webhook
docs for `090405230626180003067844645188` and did not find it. Following the evidence, we no longer say it is
from Monnify's docs: it is a sample from the brief, credited to Monnify, and not found there. It is also no
longer listed as a source for code 090405 in `institutions.json`. The other Monnify sample, the Monnify
transaction reference and the 9jaPay sample have not been re-checked.

The owner edited the X post on 17 Dec 2026 to drop the Monnify credit. The demo video's voiceover still says
"a public test ID from Monnify's documentation"; it was published before this check and cannot be edited.

## Network note

Hosts needed for G2/G3: www.cbn.gov.ng, nibss-plc.com.ng, www.globusbank.com, and each bank's own domain.
Creating a dedicated sandbox environment was refused on 16 Dec because the account is at its limit of
10 personal environments. The owner can archive one in Settings → Environments, or verify these pages from
their own browser and give us the URL and the text.
