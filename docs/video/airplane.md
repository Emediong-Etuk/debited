# Airplane test clip on a real phone: 20–30 seconds, for /proof

An automated version, recorded in a test browser, is described in [demo.md](demo.md) ("Offline test"). This
clip is the same test filmed on a real phone in airplane mode, which is stronger evidence.

One continuous take, no cuts, so a viewer can see that nothing was edited.

1. Open the live site in the phone browser. Drop one receipt (or the committed synthetic sample,
   `tests/fixtures/receipt-sample.png`) so the reader downloads.
2. Pull down the control centre and turn on **airplane mode**, with Wi-Fi off. Keep the icon in shot.
3. Reload the page. It loads.
4. Drop a receipt. The digits split, and the status and complaint appear.
5. Say: "No network, and it still works. The receipt never leaves the phone."

The automated version of this test is `tests/e2e/offline.spec.ts`. It asserts zero network responses not
served by the service worker after going offline.
