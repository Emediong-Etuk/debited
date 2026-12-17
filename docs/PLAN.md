# Debited: plan

**Event:** Zura Hack: Beta Edition, Track 2 (Fintech and payments). Built 16–20 December 2026.
**Hard deadline:** Sun 20 Dec 2026, 23:59 WAT. **Internal deadline:** 18:00 WAT.

## Problem
A Nigerian bank transfer (NIP) can debit the sender and never reach the recipient. CBN's instant-transfer
regulation puts a ₦10,000-per-item penalty on the bank, but only after a complaint, and the one thing that
traces the money, the 30-digit NIP session ID, is unreadable to the people who need it.

## Product
A static, offline-capable web tool. Drop a receipt; it reads the session ID on the device, splits it into
sending institution, exact second (Lagos time) and serial, shows which deadline has passed, and drafts a
complaint addressed to the user's own bank. The user sends it from their own email. Two cases only:

- **A, sender:** debited, recipient got nothing. Rule: not reversed within 24 h.
- **B, recipient:** told it was sent, nothing arrived. Rule: not credited within 4 min.

## Principles
1. Nothing leaves the phone. No backend, no analytics, no third-party requests. Enforced by CSP.
2. The user confirms every digit OCR reads. No complaint from unconfirmed OCR.
3. Never claim a transfer is real, failed or owed. Unknown is an answer.
4. Every rule links to its source. Every bank address links to the bank's own page.

## Architecture
`src/core` holds pure, clock-free functions (session ID parser, deadlines, complaint, .ics), all unit-,
property- and mutation-tested. `src/extract` handles text, image (tesseract.js, loaded on demand) and PDF
(pdf.js, scripting off). `src/data` holds institutions, contacts and rules as JSON, checked in CI. `src/ui` is
React with the triplicate-slip design. Vite + vite-plugin-pwa for offline. Static hosting with custom
headers (Cloudflare Pages or equivalent).

## Order of work
| Day (WAT) | Done means |
|---|---|
| Wed 16 | Repo public, gates answered (or marked blocked with reason), site skeleton with final headers |
| Thu 17 | `core/` complete with property and boundary tests; paste to complaint works |
| Fri 18 | OCR, PDF, offline, all three sheets on a phone |
| Sat 19, 14:00 | Tour, `/proof`, `verify`, first 5 user tests. **Feature freeze** |
| Sat 19, 22:00 | Fixes, final test report, videos recorded |
| Sun 20, 14:00 | Videos embedded, README final, X post live |
| Sun 20, 18:00 | Submitted |

**Cut order if behind:** Web Share Target, dark mode, PDF input, Firefox.
**Never cut:** digit confirmation, verified contacts, zero-request test, offline, real receipts.

## Needs from the owner (only they can give these)
- At least 8 real receipts from at least 5 apps (G1), own or shared with permission.
- Network access for the build sandbox to cbn.gov.ng and bank websites (G2, G3).
- Hosting login (Cloudflare Pages), test users, voice for videos, X post, Zura and Discord accounts.
