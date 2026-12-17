# Security

Debited is a static site with no backend, database, accounts, analytics or third-party requests. The main
safety decision is that a receipt never leaves the phone, so we cannot leak it. This file records how that is
enforced and every exception.

## Network lock (Content-Security-Policy)

Served on every path from `public/_headers`:

```
default-src 'none';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self';
font-src 'self';
img-src 'self' blob: data:;
media-src 'self';
worker-src 'self';
manifest-src 'self';
connect-src 'self';
form-action 'none'; base-uri 'none'; frame-ancestors 'none'
```

`upgrade-insecure-requests` was in the first version and was removed on 16 Dec. It adds nothing here,
because every resource is same-origin and HSTS already forces https. On the plain-http test server it made
WebKit rewrite every script URL to `https://localhost`, which fails, so the page never rendered in
WebKit. Found by CI.

**Exceptions, and why:**

| Directive | Value beyond `'self'` | Needed by | Why |
|---|---|---|---|
| `script-src` | `'wasm-unsafe-eval'` | tesseract.js core (WebAssembly) | Compiling WebAssembly requires it. It does not allow `eval()` or `new Function()` of JavaScript. Tested: OCR runs under this policy with zero CSP violations (e2e `guard()` fails on any violation). |
| `img-src` | `blob:` `data:` | the receipt strip shown above the digits | The cropped strip is a `data:` PNG made on the device; nothing is fetched. |

There is **no** `'unsafe-eval'` and **no** `'unsafe-inline'` for scripts or styles. React and Motion set styles
through the CSSOM (`element.style`), which CSP does not restrict. `npm run verify` fails if either keyword
appears.

`connect-src 'self'` means the page cannot send anything to any other origin, even if our own code tried.

## Other headers

`Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`,
`Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, and a `Permissions-Policy` that denies
camera, microphone, geolocation, payment, USB, serial, HID, MIDI and other unused features. (Clipboard is
allowed for `self` for Paste and Copy.)

## Hostile input

- **Files:** 10 MB cap; type decided by magic bytes, never the extension (`src/extract/file.ts`); image
  dimensions read from the header and anything over 50 MP refused before decoding; images downscaled to
  2,400 px; OCR passes time out after 45 s.
- **PDFs:** pdf.js 6 (no `eval` path), XFA off, font-face off, `stopAtErrors`, 5-page cap, 30 s timeout.
- **Text:** capped at 20,000 characters; rendered as React text nodes only, never HTML.
- **Sensitive data:** PINs, OTPs, passwords, BVN, NIN, CVV and card numbers are removed from pasted or read
  text before anything else sees it (`src/core/sensitive.ts`), and the user is told.
- **Email:** CR, LF and other controls stripped from subject, names and address; addresses must pass a strict
  pattern and come from the verified contacts file; `mailto:` kept under 1,900 characters. Property-tested.
- **Calendar:** `.ics` text values escaped and folded per RFC 5545; names with line breaks cannot add
  properties.

## Contacts (highest-risk data)

A wrong address hands a victim to a thief. `scripts/check-data.mjs` (run in CI) refuses any contact without an
https source URL on the institution's own domain, a check date within 30 days, and at least one channel: an
email whose domain is on that institution's allowlist, an https complaint form on that same domain, or
`"inApp": true` (the institution's own site says complaints go through its app). Forms hosted on another
domain are refused. Contacts change in their own commits. The UI shows the source link and check date beside
every channel. A form link opens in a new tab with `rel="noreferrer noopener"`; following a link is a
navigation the user chooses, not a request the page makes, so the zero-third-party-request test is unchanged.
Until a channel is verified, the app tells the user to use their bank's in-app support.

## Storage

Cases live in IndexedDB on the device; receipt images are never stored; cases are deleted 60 days after
their last change; `/privacy` has one button that erases everything. Anyone with the unlocked phone can open
the cases, and the privacy page says so.

## Supply chain

- Exact versions (`save-exact`), lockfile committed, `npm ci`, install scripts disabled (`ignore-scripts`).
- All OCR, PDF and font files are self-hosted from the locked packages (`scripts/copy-assets.mjs`).
- GitHub Actions pinned to commit SHAs. CI runs `npm audit --omit=dev --audit-level=high` (blocking) and a
  full `npm audit` (reported).
- `vite-plugin-pwa` was removed on 16 Dec 2026: its build-time dependency chain (workbox-build → glob →
  minimatch) carried 4 moderate advisories. The service worker is now ~50 lines generated in
  `vite.config.ts`. `npm audit` reports 0 vulnerabilities.
- Secret scanning: to be enabled in the repository settings by the owner.

## Deployment

`.github/workflows/deploy.yml` deploys `main` to Cloudflare Pages (`https://debited.pages.dev`), and only
after `ci` has passed on that exact commit. It builds from a clean checkout, checks that the build names
that commit, deploys with wrangler 4.174.0 (exact version, telemetry off), waits until the live
`/build-info.json` names the commit, then runs `npm run verify` against the live site. A failed verify fails
the workflow.

The Cloudflare token is a GitHub Actions secret (`CLOUDFLARE_API_TOKEN`) with one permission:
Account → Cloudflare Pages → Edit, on one account. It is passed only to the deploy step. The account ID in
the workflow is an identifier, not a secret.

## Reporting

Please open a GitHub issue without exploit details and ask for a private channel.
