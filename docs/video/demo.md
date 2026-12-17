# Demo video: script and how it is made

Two videos, both 1080×1920 (vertical, for X), with burned-in captions and an `.srt` file:

| Video | Length | What it shows |
|---|---|---|
| **Demo** | 1:39 | The whole flow on the real app: read a session ID, confirm it, see which deadline passed, get the complaint, the locked CBN letter, PIN removal, the proof page |
| **Offline test** | 0:28 | The app working with the network switched off: reload, then a receipt photo read on the device |

They are screen recordings of the real app, driven by a script, so anyone can make them again from
this repository. Nothing on screen is staged: the recorder only adds the pink tap and highlight rings.

## Rules for both videos

From the build brief, and not negotiable:

- No invented evidence. No fake users, receipts, tracking numbers, refunds or quotes.
- On screen there is only: a sample test ID (`090405 230626180003 067844645188`, from the project brief,
  which credited Monnify's API documentation; the narration says so, but the owner did not find it there on
  17 Dec 2026, see [GATES.md](../GATES.md#test-vectors)), the committed **synthetic** receipt (`tests/fixtures/receipt-sample.png`, watermarked
  SAMPLE), and a typed `PIN: 1234`.
- Never say the app gets anyone money. Never say "you are owed ₦10,000".
- The end card says it is a screen recording, names the commit and says the voice is AI (ElevenLabs).

## Narration

The voice is ElevenLabs' "Chinedu – Clear Nigerian Explainer" (model `eleven_v4`). The exact text and word
timings are in [`narration.json`](narration.json). Captions show numbers as digits ("24 hours").

### Demo

| # | Header | Voice | Screen |
|---|---|---|---|
| d1 | The problem | Your bank app says debited. The person you paid says nothing arrived. A failed transfer should be reversed within twenty-four hours. When it isn't, you have to complain, with the right details. | Home screen |
| d2 | The session ID | The one thing that traces your money is the thirty-digit session ID on your receipt. Debited reads it on your phone. Nothing is uploaded. | "We read the 30-digit session ID on your phone" ringed, then "Your receipt stays on your phone" |
| d3 | 1 · Read the ID | Here's a public test ID from Monnify's documentation. The first six digits are the sending bank: Moniepoint. The next twelve are the exact second it was sent, in Lagos time. | Paste the ID, Read it; the bank group, then the date-and-time group, ringed as they are named |
| d4 | 2 · Confirm the digits | Check the digits against your receipt. If one is wrong, tap it and fix it. Then tap, These match. | Decoded time ringed; tap on a group; tap **These match** |
| d5 | 3 · Which deadline passed | Say which side you're on. This test ID is from 2023, so the twenty-four hours ran out long ago. Debited quotes the CBN rule word for word, with its source. | Tap **I sent it**; OVERDUE status; the s.11 item 1 quote and source ringed |
| d6 | 4 · The complaint | Then it writes the complaint to your own bank, with the session ID, the time and the rule. It never guesses a bank's address. You send it yourself. | The complaint letter; the "we will not guess one" note; **Open in email** |
| d7 | 5 · If the bank ignores you | No tracking number in three days, or no fix in two weeks? The letter to the CBN unlocks. | The locked yellow CBN letter |
| d8 | Your PIN stays yours | It never asks for your PIN, OTP or BVN. Paste one by mistake, and it's removed. | Paste `PIN: 1234` with the ID; "We removed a PIN" ringed |
| d9 | Check it yourself | It's free, open source, and works offline. Try it at debited dot pages dot dev. | `/proof`: the public test IDs decoded live |
| — | End card | (none) | debited.pages.dev · github.com/Emediong-Etuk/debited · #zurahack @zura_hack · disclosure |

### Offline test

| # | Voice | Screen |
|---|---|---|
| o1 | This is Debited with the network switched off. It was opened once before, so it's saved on this device. | Home screen; a red NETWORK OFF badge from the moment the test browser goes offline |
| o2 | Reload the page. It still opens. | The page reloads with no network |
| o3 | Now drop in a receipt photo. This one is a synthetic sample. It's read with no connection at all, so your receipt can't be going anywhere. | The SAMPLE receipt is shown, dropped, and read; the digits are ringed |

Before recording, the browser visits the site once and reads the receipt once (as a first visit would),
then deletes that case. The recorder counts every response that did not come from the service worker after
going offline and writes the count into its timeline. In the take used it was 0.

## Make them again

```bash
npm run build
```

```bash
node scripts/serve.mjs dist
```

In a second terminal (fonts: Schibsted Grotesk 400/700/800 converted to `.ttf` in one folder; audio: one
`<line-id>.mp3` per line, e.g. `d1.mp3`):

```bash
node scripts/video/record.mjs demo /tmp/rec-demo
```

```bash
node scripts/video/compose.mjs /tmp/rec-demo <audio-dir> <fonts-dir> debited-demo.mp4
```

The same two commands with `offline` make the offline test. A line with no audio file is silent and its
captions use estimated timings, which is only good for a preview.

## Checklist before posting

- [ ] Every line has its real audio (no "NO AUDIO YET" in the compose output).
- [ ] The video is 2:00 or shorter.
- [ ] Watched once with sound and once muted: the captions say the same as the voice.
- [ ] The X post contains #zurahack and @zura_hack, the live URL and the repo URL.
