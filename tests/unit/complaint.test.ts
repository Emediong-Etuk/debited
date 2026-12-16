import { runs } from './runs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAILTO_LIMIT,
  buildCbnLetter,
  buildComplaint,
  buildMailto,
  emailAsText,
  isSafeEmail,
  maskAccount,
  oneLine,
  type CaseInput,
} from '../../src/core/complaint';
import { buildIcs, complaintReminders, escapeText, fold, icsDate } from '../../src/core/ics';
import { luhn, redactSensitive } from '../../src/core/sensitive';
import { ACK_WINDOW, RESOLVE_WINDOW } from '../../src/core/deadlines';

const RULE = { instrument: 'Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria', section: 's.11, item 1', effective: '2018-10-02' };
const SENT = Date.UTC(2026, 11, 15, 9, 22, 3);
const LATE = SENT + 2 * 86_400_000;
const base: CaseInput = {
  side: 'sender',
  sessionId: '090405261215102203067844645188',
  sentAt: SENT,
  sendingBank: 'Moniepoint Microfinance Bank',
  complaintBank: 'Moniepoint Microfinance Bank',
  complaintEmail: 'help@example.com',
  amountKobo: 500000,
  counterpartyName: 'Ada Stores',
  counterpartyBank: 'OPay',
  accountNumber: '0123456789',
  sample: false,
};

describe('complaint, Case A', () => {
  const e = buildComplaint(base, RULE, LATE);
  it('addressed to the verified address', () => expect(e.to).toBe('help@example.com'));
  it('subject names the failure and the ID', () => expect(e.subject).toBe('Complaint: failed transfer not reversed – session ID 090405261215102203067844645188'));
  it('body carries the grouped ID, exact time, amount and masked account', () => {
    expect(e.body).toContain('Session ID: 090405 261215102203 067844645188');
    expect(e.body).toContain('Date and time: Tue 15 Dec 2026, 10:22:03 WAT');
    expect(e.body).toContain('Amount: ₦5,000.00');
    expect(e.body).toContain('From my account: ******6789');
    expect(e.body).not.toContain('0123456789');
    expect(e.body).toContain('To: Ada Stores, OPay');
  });
  it('asks to trace, then complete or reverse', () => {
    expect(e.body).toMatch(/Trace this transfer/);
    expect(e.body).toMatch(/complete it to the beneficiary or reverse it/);
  });
  it('cites the rule, never claims ₦10,000 is owed', () => {
    expect(e.body).toContain('s.11, item 1');
    expect(e.body).not.toMatch(/10,000|owed|compensat/i);
  });
  it('tells the user to attach the receipt', () => expect(e.body).toMatch(/attached the transfer receipt/));
  it('full account only when asked', () => {
    expect(buildComplaint({ ...base, showFullAccount: true }, RULE, LATE).body).toContain('0123456789');
  });
});

describe('complaint, Case B', () => {
  const e = buildComplaint({ ...base, side: 'recipient', complaintBank: 'Kuda Microfinance Bank', counterpartyBank: undefined }, RULE, LATE);
  it('asks to confirm, then apply or state in writing', () => {
    expect(e.subject).toMatch(/incoming transfer not credited/);
    expect(e.body).toMatch(/Confirm whether you received this credit/);
    expect(e.body).toMatch(/state that in writing/);
    expect(e.body).toContain('To my account: ******6789');
    expect(e.body).toContain('From: Ada Stores, Moniepoint Microfinance Bank');
    expect(e.body).toMatch(/within 4 minutes/);
  });
});

describe('manual path and missing data', () => {
  it('reference instead of session ID', () => {
    const e = buildComplaint({ ...base, sessionId: undefined, reference: 'FT2612\r\nBcc: x@evil.test' }, RULE, LATE);
    expect(e.body).toContain('Reference: FT2612 Bcc: x@evil.test');
    expect(e.subject).toBe('Complaint: failed transfer not reversed');
  });
  it('nothing known still gives a usable complaint', () => {
    const e = buildComplaint({ side: 'sender', sentAt: SENT, complaintBank: '', sample: false }, RULE, LATE);
    expect(e.to).toBeNull();
    expect(e.body).toMatch(/Dear my bank Customer Care/);
    expect(e.body).toContain('Reference: not shown on my receipt');
  });
});

describe('sample mode can never reach a bank', () => {
  it('no address, SAMPLE in subject and body', () => {
    const e = buildComplaint({ ...base, sample: true }, RULE, LATE);
    expect(e.to).toBeNull();
    expect(e.subject.startsWith('[SAMPLE]')).toBe(true);
    expect(e.body.startsWith('SAMPLE. NOT A REAL COMPLAINT.')).toBe(true);
    expect(buildMailto(e).url.startsWith('mailto:?')).toBe(true);
  });
  it('CBN letter in sample mode has no address either', () => {
    expect(buildCbnLetter({ ...base, sample: true }, RULE, 'cbn@example.com').to).toBeNull();
  });
});

describe('header injection', () => {
  it('CRLF in names and subject cannot add headers', () => {
    const e = buildComplaint({ ...base, complaintBank: 'Bank\r\nBcc: thief@evil.test', counterpartyName: 'A\nB' }, RULE, LATE);
    expect(e.subject).not.toMatch(/[\r\n]/);
    const { url } = buildMailto({ ...e, subject: 'Hi\r\nBcc: thief@evil.test' });
    expect(url).not.toMatch(/[\r\n]/);
    expect(url.split('?')[0]).toBe('mailto:help@example.com');
    expect(url).not.toContain('&bcc=');
    expect(url).not.toContain('&cc=');
  });
  it('an unsafe address is dropped, not encoded', () => {
    expect(buildMailto({ to: 'a@b.com?bcc=c@d.com', subject: 's', body: 'b' }).url.startsWith('mailto:?subject=')).toBe(true);
    expect(buildComplaint({ ...base, complaintEmail: 'x@y.com\r\nBcc: z@w.com' }, RULE, LATE).to).toBeNull();
  });
  it.each(['a@b.com', 'cfc@example.ng', 'first.last+tag@sub.example.com.ng'])('%s is safe', (s) => expect(isSafeEmail(s)).toBe(true));
  it.each(['', 'a', 'a@b', 'a b@c.com', 'a@b.com,c@d.com', 'a@b.com?x', '<a@b.com>', 'a@b.com\n'])('%j is not', (s) => expect(isSafeEmail(s)).toBe(false));
  it('oneLine strips controls', () => {
    expect(oneLine('a\r\nb\tc' + String.fromCharCode(0x2028) + 'd' + String.fromCharCode(0x85) + 'e')).toBe('a b c d e');
    expect(oneLine(undefined)).toBe('');
  });
  it('property: no subject or URL ever contains CR or LF', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), fc.string(), (bank, name, ref) => {
        const e = buildComplaint({ ...base, complaintBank: bank, counterpartyName: name, reference: ref, sessionId: undefined }, RULE, LATE);
        const { url } = buildMailto(e);
        return !/[\r\n]/.test(e.subject) && !/[\r\n]/.test(url) && url.length <= MAILTO_LIMIT;
      }),
      { numRuns: runs(2000) },
    );
  });
});

describe('mailto length', () => {
  it('normal complaint fits unshortened', () => {
    const m = buildMailto(buildComplaint(base, RULE, LATE));
    expect(m.shortened).toBe(false);
    expect(m.url.length).toBeLessThanOrEqual(MAILTO_LIMIT);
    expect(decodeURIComponent(m.url.split('&body=')[1] as string)).toContain('Session ID: 090405');
  });
  it('longest names still fit under the limit, shortened at a line boundary with a note', () => {
    const long = 'Very Long Microfinance Bank and Payment Service Bank Limited of Nigeria '.repeat(3);
    const m = buildMailto(buildComplaint({ ...base, complaintBank: long, counterpartyName: long, counterpartyBank: long, customerName: long }, RULE, LATE));
    expect(m.url.length).toBeLessThanOrEqual(MAILTO_LIMIT);
    if (m.shortened) expect(decodeURIComponent(m.url)).toMatch(/Paste the full text from Debited/);
  });
  it('a huge body shortens and still fits', () => {
    const m = buildMailto({ to: 'a@b.com', subject: 'x', body: 'line of text\n'.repeat(500) });
    expect(m.shortened).toBe(true);
    expect(m.url.length).toBeLessThanOrEqual(MAILTO_LIMIT);
  });
  it('one enormous line falls back to the note alone', () => {
    const m = buildMailto({ to: 'a@b.com', subject: 'x', body: 'y'.repeat(5000) });
    expect(m.shortened).toBe(true);
    expect(m.url.length).toBeLessThanOrEqual(MAILTO_LIMIT);
  });
  it('line breaks are CRLF-encoded in the body', () => expect(buildMailto({ to: null, subject: 's', body: 'a\nb' }).url).toContain('a%0D%0Ab'));
});

describe('CBN letter', () => {
  it('no tracking number', () => {
    const e = buildCbnLetter({ ...base, complaintSentAt: SENT + 86400000 }, RULE, 'cbn@example.com');
    expect(e.to).toBe('cbn@example.com');
    expect(e.subject).toMatch(/^Escalation: unresolved complaint against Moniepoint/);
    expect(e.body).toMatch(/not received an acknowledgement or tracking number/);
    expect(e.body).toMatch(/Bank tracking number: none given/);
    expect(e.body).toMatch(/Complaint sent to Moniepoint Microfinance Bank: Wed 16 Dec 2026/);
  });
  it('with tracking number', () => {
    const e = buildCbnLetter({ ...base, side: 'recipient', trackingNumber: 'CMP-123' }, RULE, undefined);
    expect(e.to).toBeNull();
    expect(e.body).toMatch(/Bank tracking number: CMP-123/);
    expect(e.body).toMatch(/It has not been resolved/);
    expect(e.body).toMatch(/not been credited/);
  });
  it('text form shows the in-app route when no address', () => {
    expect(emailAsText({ to: null, subject: 's', body: 'b' })).toMatch(/^To: \(your bank, through its app or website\)/);
    expect(emailAsText({ to: 'a@b.com', subject: 's', body: 'b' })).toMatch(/^To: a@b.com\nSubject: s\n\nb$/);
  });
});

describe('maskAccount', () => {
  it.each([
    ['0123456789', false, '******6789'],
    ['0123456789', true, '0123456789'],
    ['012 345 6789', false, '******6789'],
    ['123', false, ''],
    [undefined, false, ''],
  ])('%s', (a, full, out) => expect(maskAccount(a as string | undefined, full as boolean)).toBe(out));
});

describe('ics', () => {
  const c = Date.UTC(2026, 11, 17, 8, 0, 0);
  const ics = buildIcs(complaintReminders('case1', 'Moniepoint', c), Date.UTC(2026, 11, 17, 8, 0, 5));
  it('has two events at +3 d and +14 d', () => {
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain(`DTSTART:${icsDate(c + ACK_WINDOW)}`);
    expect(ics).toContain(`DTSTART:${icsDate(c + RESOLVE_WINDOW)}`);
    expect(ics).toContain('DTSTART:20261220T080000Z');
    expect(ics).toContain('DTSTAMP:20261217T080005Z');
  });
  it('uses CRLF and folds lines at 75 octets', () => {
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.split('\r\n').some((l) => l.startsWith(' '))).toBe(true);
  });
  it('escapes text', () => expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne'));
  it('fold never splits a multi-byte character', () => {
    const folded = fold('SUMMARY:' + '₦'.repeat(60));
    expect(folded.replace(/\r\n /g, '')).toBe('SUMMARY:' + '₦'.repeat(60));
  });
  it('bank names with line breaks cannot inject properties', () => {
    const bad = buildIcs(complaintReminders('x', 'B\r\nATTENDEE:mailto:x@y.z', c), c);
    expect(bad).not.toMatch(/\r\nATTENDEE/);
  });
});

describe('sensitive data is dropped', () => {
  it.each([
    ['My PIN is 1234', 'pin'],
    ['transaction pin: 123456', 'pin'],
    ['OTP 482913', 'otp'],
    ['Your one-time password is A1B2C3', 'otp'],
    ['password: hunter2', 'password'],
    ['BVN 22123456789', 'bvn'],
    ['NIN: 12345678901', 'nin'],
    ['CVV 123', 'cvv'],
    ['Card number 5399 8312 3456 7890', 'card'],
  ])('%s', (text, kind) => {
    const r = redactSensitive(text);
    expect(r.removed.map((x) => x.kind)).toContain(kind);
    expect(r.text).toContain('[removed]');
    expect(r.text).not.toMatch(/\d{3,}/);
  });
  it('unlabelled Luhn-valid Visa test number is removed', () => {
    expect(redactSensitive('paid with 4111 1111 1111 1111 ok').removed).toEqual([{ kind: 'card' }]);
  });
  it('session IDs, account numbers, amounts and phone numbers are left alone', () => {
    const text = 'Session ID: 090405230626180003067844645188\nAccount 0123456789\nAmount ₦5,000.00\nCall 08012345678\nRef 1234567890123456';
    const r = redactSensitive(text);
    expect(r.removed).toEqual([]);
    expect(r.text).toBe(text);
  });
  it('spaced session ID is left alone', () => {
    expect(redactSensitive('090405 230626180003 067844645188').removed).toEqual([]);
  });
  it('luhn', () => {
    expect(luhn('4111111111111111')).toBe(true);
    expect(luhn('4111111111111112')).toBe(false);
    expect(luhn('')).toBe(false);
    expect(luhn('12a4')).toBe(false);
  });
});

describe('session IDs are never redacted, however they are laid out', () => {
  it('property: any 30 digits, any grouping, any wrapping', () => {
    const digit = fc.constantFrom(...'0123456789');
    fc.assert(
      fc.property(
        fc.string({ unit: digit, minLength: 30, maxLength: 30 }),
        fc.array(fc.tuple(fc.integer({ min: 1, max: 29 }), fc.constantFrom(' ', '  ', '-', '\n', '\n\n')), { maxLength: 5 }),
        (id, cuts) => {
          let s = id;
          for (const [pos, sep] of [...new Map(cuts).entries()].sort((a, b) => b[0] - a[0])) s = s.slice(0, pos) + sep + s.slice(pos);
          return redactSensitive('Session ID: ' + s).removed.length === 0 && redactSensitive(s).removed.length === 0;
        },
      ),
      { numRuns: runs(10_000) },
    );
  });
  it('the case that exposed the bug', () => {
    expect(redactSensitive('Session ID 000013 240926201014 016825\n216699').removed).toEqual([]);
  });
  it('a grouped card number is still caught', () => {
    expect(redactSensitive('5399-8312-3456-7899 and 4111111111111111').removed).toHaveLength(1);
  });
});
