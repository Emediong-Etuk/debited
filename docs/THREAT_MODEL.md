# Threat model

## Assets

1. **The user's receipt** (image or text): names, account numbers, amounts, balances.
2. **The user's cases**: session IDs, banks, amounts, tracking numbers, stored on the device.
3. **The user's trust in the complaint address.** A wrong address sends a victim's details, and their
   attention, to whoever controls that address.
4. **The integrity of the site's code**: what runs on the phone must be what is in the repository.

## Attackers

| Attacker | Wants | Can |
|---|---|---|
| A. Scammer posing as bank support | Victim's contact, receipt, PIN/OTP | Publish fake "bank help desk" addresses on blogs and social media |
| B. Fraudster with a fake receipt | Goods released before money arrives | Invent a plausible 30-digit session ID |
| C. Malicious file author | Code execution, data theft | Craft images, PDFs or text the user drops in |
| D. Network attacker | Read or alter traffic | Sit on public Wi-Fi |
| E. Supply-chain attacker | Run code on every user's phone | Publish a malicious version of a dependency or GitHub Action |
| F. Someone with the user's unlocked phone | Read past cases | Open the browser |
| G. Us (or a compromised deploy) | Collect receipts | Change the site |

## Mitigations

| # | Threat | Mitigation | Where |
|---|---|---|---|
| A | Fake complaint address or form | Emails and forms only from the institution's own domain, allowlisted, re-checked within 30 days, source shown in the UI; CI refuses anything else; none guessed. Until verified: "use your bank's in-app support". | `scripts/check-data.mjs`, `src/data/contacts.json` |
| A | PIN/OTP harvesting | We never ask for them; pasted ones are removed and the user is told. | `src/core/sensitive.ts` |
| B | Fake receipt | We never say a transfer is real or successful. Case B shows "This does not prove money was sent. Do not release goods until your own bank app shows the credit." | `src/ui/WhiteSheet.tsx` |
| C | Hostile files | Magic bytes, size and pixel caps, PDF scripting off, page cap, timeouts, text rendered as text. | `src/extract/*`, e2e "files" test |
| C | Header injection via mailto/ics | CR/LF stripped; strict address check; RFC 5545 escaping. Property tests. | `src/core/complaint.ts`, `src/core/ics.ts` |
| D | Network attacker | HTTPS with HSTS preload; after the first visit nothing is fetched except new versions of our own files. | `public/_headers` |
| E | Supply chain | Exact versions, lockfile, `npm ci`, install scripts off, actions pinned to SHAs, audit in CI, self-hosted workers. CSP stops even a malicious dependency from sending data elsewhere. | `.npmrc`, `.github/workflows/ci.yml` |
| F | Local access | 60-day expiry; one-tap erase; the privacy page says plainly that anyone with the unlocked phone can open cases; images never stored. | `src/state/store.ts`, `/privacy` |
| G | Us | No backend exists to receive data; CSP `connect-src 'self'` and `default-src 'none'`; `npm run verify` lets anyone check that the live files match a clean build of the public commit; airplane-mode test. | `scripts/verify.mjs`, `/proof` |

## What remains

- **A compromised deploy can change the CSP too.** `npm run verify` detects it, but only for people who run
  it. Most users trust the site as served.
- **OCR can be silently wrong** (30 plausible, wrong digits). The confirm step stands in front of every
  complaint; the second pass marks disagreements; the decoded time is compared with the printed time. A
  user who taps "These match" without looking can still send a wrong ID.
- **Session IDs can be invented** and have no checksum. We cannot detect a fake one.
- **Payment companies may show a partner bank's code.** The user confirms their own bank.
- **Contacts go stale.** A bank can change its address within the 30-day window.
- **The mailto link opens the user's own email app,** whose provider sees the complaint. That is the user's
  choice of channel, and the same as writing to the bank themselves.
- **The device itself** (malware, a shared unlocked phone) is out of scope.
