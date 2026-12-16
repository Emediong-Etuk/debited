import { runs } from './runs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { extractFromText, findAmount, findPrintedTime } from '../../src/extract/text';
import { lookupInstitution } from '../../src/data/institutions';

const NOW = Date.UTC(2026, 11, 16, 11, 0, 0);
const ex = (t: string) => extractFromText(t, NOW, lookupInstitution);
const ID = '090405230626180003067844645188';

// Unbranded receipt layouts written for these tests. Not copies of any real bank's receipt.
const RECEIPT_WITH_DECOY = `TRANSFER RECEIPT (SAMPLE)
Amount: ₦5,000.00
Transaction No: 260626180003067844645188123456
Date: 26 Jun 2023, 18:00:03
Session ID: ${ID}
Recipient: ADA STORES`;

describe('candidates', () => {
  it('finds the labelled session ID over a 30-digit decoy that is not valid', () => {
    const r = ex(RECEIPT_WITH_DECOY);
    expect(r.best?.digits).toBe(ID);
    expect(r.best?.labelled).toBe(true);
    expect(r.candidates).toHaveLength(2);
  });

  it('prefers the labelled valid ID even when a valid decoy comes first', () => {
    const decoy = '100004240101120000123456789012';
    const r = ex(`Ref: ${decoy}\nSession ID: ${ID}`);
    expect(r.best?.digits).toBe(ID);
  });

  it('with no label, a valid ID beats an invalid one', () => {
    const r = ex(`999913000000000000000000000000\n${ID}`);
    expect(r.best?.digits).toBe(ID);
  });

  it('joins an ID wrapped over two lines', () => {
    const r = ex(`Session ID:\n0904052306261800\n03067844645188\nDone`);
    expect(r.best?.digits).toBe(ID);
    expect(r.best?.wrapped).toBe(true);
  });

  it('joins an ID wrapped over three lines', () => {
    expect(ex(`Session ID\n0904052306\n2618000306\n7844645188`).best?.digits).toBe(ID);
  });

  it('reads a spaced or hyphenated ID', () => {
    expect(ex(`Session ID: 090405 230626180003 067844645188`).best?.digits).toBe(ID);
    expect(ex(`Session ID: 090405-230626180003-067844645188`).best?.digits).toBe(ID);
  });

  it('does not join two unrelated short numbers into a fake ID', () => {
    const r = ex(`Account: 0123456789\nPhone: 08012345678`);
    expect(r.best).toBeUndefined();
  });

  it('nothing to find', () => {
    const r = ex('Hello');
    expect(r.candidates).toEqual([]);
    expect(r.best).toBeUndefined();
  });

  it('treats HTML and script as plain text (no parsing, no execution)', () => {
    const r = ex(`<img src=x onerror=alert(1)><script>alert(1)</script>Session ID: ${ID}`);
    expect(r.best?.digits).toBe(ID);
    expect(r.text).toContain('<script>');
  });

  it('removes PINs and OTPs before anything else sees the text', () => {
    const r = ex(`OTP: 123456\nSession ID: ${ID}`);
    expect(r.removed).toEqual([{ kind: 'otp' }]);
    expect(r.text).not.toContain('123456');
    expect(r.best?.digits).toBe(ID);
  });

  it('a 5 MB paste is capped and still returns quickly', () => {
    const big = 'x'.repeat(5_000_000) + ID;
    const t0 = performance.now();
    const r = ex(big);
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(r.best).toBeUndefined();
  });

  it('property: never throws on any input', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (s) => {
        ex(s);
        return true;
      }),
      { numRuns: runs(2000) },
    );
  });

  it('property: an embedded valid ID with a label is always found', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }).filter((s) => !/\d/.test(s)), fc.string({ maxLength: 80 }).filter((s) => !/\d/.test(s)), (pre, post) => {
        return ex(`${pre}\nSession ID: ${ID}\n${post}`).best?.digits === ID;
      }),
      { numRuns: runs(1000) },
    );
  });
});

describe('fields', () => {
  it.each([
    ['Amount: ₦5,000.00', 500000],
    ['AMOUNT NGN 12,500', 1250000],
    ['You sent ₦750.50 to Ada', 75050],
    ['Amount\n₦5,000.00', 500000],
    ['No money here', undefined],
  ])('amount in %j', (t, k) => expect(findAmount(t)).toBe(k));

  const lagos = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => Date.UTC(y, mo - 1, d, h - 1, mi, s);
  it.each([
    ['26 Jun 2023, 18:00:03', lagos(2023, 6, 26, 18, 0, 3)],
    ['Jun 26th, 2023 6:00:03 PM', lagos(2023, 6, 26, 18, 0, 3)],
    ['June 26, 2023 at 06:00 pm', lagos(2023, 6, 26, 18, 0)],
    ['2023-06-26 18:00:03', lagos(2023, 6, 26, 18, 0, 3)],
    ['26/06/2023 18:00', lagos(2023, 6, 26, 18, 0)],
    ['13/05/2023 9:18:16 PM', lagos(2023, 5, 13, 21, 18, 16)],
    ['12:00 AM on 1 Jan 2024', undefined],
    ['1 Jan 2024 12:00 AM', lagos(2024, 1, 1, 0, 0)],
    ['30/02/2024 10:00', undefined],
    ['nothing', undefined],
  ])('printed time %j', (t, at) => expect(findPrintedTime(t)).toBe(at));
});

describe('OCR-shaped text', () => {
  it('joins a wrapped ID across a blank line', () => {
    expect(ex('Session ID\n\n1000332408141355\n\n26056167508448\n').best?.digits).toBe('100033240814135526056167508448');
  });
  it('joins groups separated by wide spaces', () => {
    expect(ex('Session ID   000013   240926201014    016825216699').best?.digits).toBe('000013240926201014016825216699');
  });
  it('does not join across a line that has words in it', () => {
    expect(ex('0904052306261800\nRecipient\n03067844645188').best).toBeUndefined();
  });
  it('does not join groups separated by words', () => {
    expect(ex('Ref 090405230626 and 180003067844645188').best).toBeUndefined();
  });
});

describe('spaced and wrapped', () => {
  it('three groups on one line, the end of the serial on the next', () => {
    // Seen in real OCR output: the label wraps with the value in a two-column layout.
    expect(ex('Session 000013 240926201014 016825\nID 216699').best?.digits).toBe('000013240926201014016825216699');
    expect(ex('Session 000013 240926201014 016825\nRecipient 216699').best).toBeUndefined();
    expect(ex('Session ID 000013 240926201014 016825\n216699').best?.digits).toBe('000013240926201014016825216699');
  });
  it('one group, then two groups on the next line', () => {
    expect(ex('Session ID: 000013\n240926201014 016825216699').best?.digits).toBe('000013240926201014016825216699');
  });
  it('over three lines with a blank line', () => {
    expect(ex('Session ID\n000013 2409\n\n26201014\n016825216699').best?.digits).toBe('000013240926201014016825216699');
  });
});
