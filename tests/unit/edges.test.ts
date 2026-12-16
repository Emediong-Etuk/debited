// Edge cases found by mutation testing (Stryker): each block pins a boundary that no earlier test
// exercised, so a change that breaks it now fails a test.
import { describe, expect, it } from 'vitest';
import { SENSITIVE_LABEL, luhn, redactSensitive, type SensitiveKind } from '../../src/core/sensitive';
import { hasTime, normalize, parseSessionId, readStamp, type ParseResult } from '../../src/core/sessionId';
import {
  MAILTO_LIMIT,
  buildCbnLetter,
  buildComplaint,
  buildMailto,
  isSafeEmail,
  maskAccount,
  oneLine,
  type CaseInput,
} from '../../src/core/complaint';
import { buildIcs, complaintReminders, fold } from '../../src/core/ics';
import { ACK_WINDOW, DAY, HOUR, MINUTE, RESOLVE_WINDOW, caseDeadlines, computeStatus, escalation } from '../../src/core/deadlines';
import { describeStatus } from '../../src/core/describe';
import { parseNaira } from '../../src/core/format';

const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const none = () => undefined;

describe('sensitive values: every phrasing of every label is removed', () => {
  const cases: [SensitiveKind, string, string][] = [
    ['otp', 'OTP 123456', '123456'],
    ['otp', 'OTP:123456', '123456'],
    ['otp', 'OTP : 123456', '123456'],
    ['otp', 'otp is 4821', '4821'],
    ['otp', 'OTP-482199', '482199'],
    ['otp', 'One-time password: 839201', '839201'],
    ['otp', 'one time code 839201', '839201'],
    ['otp', 'onetime code 839201', '839201'],
    ['otp', 'one-time pass 839201', '839201'],
    ['otp', 'one-timepassword 839201', '839201'],
    ['otp', 'token code 553201', '553201'],
    ['otp', 'tokencode 553201', '553201'],
    ['otp', 'verification code: 120456', '120456'],
    ['otp', 'verificationcode 120456', '120456'],
    ['password', 'password: hunter2x', 'hunter2x'],
    ['password', 'Password:hunter2x', 'hunter2x'],
    ['password', 'password : hunter2x', 'hunter2x'],
    ['password', 'pass word hunter2x', 'hunter2x'],
    ['password', 'passcode=abc123', 'abc123'],
    ['password', 'pwd is x9y8z7', 'x9y8z7'],
    ['pin', 'PIN 1234', '1234'],
    ['pin', 'pin:1234', '1234'],
    ['pin', 'PIN : 4321', '4321'],
    ['pin', 'PIN is 123456', '123456'],
    ['pin', 'transaction pin 7788', '7788'],
    ['pin', 'transactionpin 7788', '7788'],
    ['pin', 'PIN#2468', '2468'],
    ['cvv', 'CVV 123', '123'],
    ['cvv', 'CVV:123', '123'],
    ['cvv', 'CVV : 321', '321'],
    ['cvv', 'cvv2: 456', '456'],
    ['cvv', 'CVC 1234', '1234'],
    ['cvv', 'cvc2 789', '789'],
    ['cvv', 'security code 135', '135'],
    ['cvv', 'securitycode: 246', '246'],
    ['bvn', 'BVN 22123456789', '22123456789'],
    ['bvn', 'BVN:22123456789', '22123456789'],
    ['bvn', 'BVN : 22123456789', '22123456789'],
    ['bvn', 'BVN no. 22123456789', '22123456789'],
    ['bvn', 'BVN no.22123456789', '22123456789'],
    ['bvn', 'BVN number: 22123456789', '22123456789'],
    ['bvn', 'BVN is 22123456789', '22123456789'],
    ['bvn', 'bank verification number 22123456789', '22123456789'],
    ['bvn', 'bankverification number 22123456789', '22123456789'],
    ['bvn', 'bank verificationnumber 22123456789', '22123456789'],
    ['bvn', 'Bank Verification Number: 221 2345 6789', '2345'],
    ['nin', 'NIN 12345678901', '12345678901'],
    ['nin', 'NIN:12345678901', '12345678901'],
    ['nin', 'NIN : 12345678901', '12345678901'],
    ['nin', 'NIN no. 12345678901', '12345678901'],
    ['nin', 'NIN no.12345678901', '12345678901'],
    ['nin', 'NIN - 12345678901', '12345678901'],
    ['nin', 'national identification number 12345678901', '12345678901'],
    ['nin', 'nationalidentification number 12345678901', '12345678901'],
    ['nin', 'national identificationnumber 12345678901', '12345678901'],
    ['nin', 'NIN: 123 4567 8901', '4567'],
    ['card', 'card number 5399 8312 3456 7890', '5399'],
    ['card', 'card no. 5399831234567890', '5399831234567890'],
    ['card', 'card no.5399831234567890', '5399831234567890'],
    ['card', 'cardnumber: 5399-8312-3456-7890', '8312'],
    ['card', 'card number : 5399831234567890', '5399831234567890'],
    ['card', 'PAN:4111111111111111', '4111111111111111'],
  ];
  it.each(cases)('%s: %s', (kind, text, secret) => {
    const r = redactSensitive(`Hello. ${text}. Thanks`);
    expect(r.removed.map((x) => x.kind)).toContain(kind);
    expect(r.text).not.toContain(secret);
    expect(r.text).toContain('[removed]');
    expect(r.text.startsWith('Hello. ')).toBe(true);
  });

  it('says why in plain words for each kind', () => {
    expect(SENSITIVE_LABEL).toEqual({
      pin: 'a PIN',
      otp: 'a one-time code (OTP)',
      password: 'a password',
      bvn: 'a BVN',
      nin: 'an NIN',
      cvv: 'a card security code',
      card: 'a card number',
    });
  });
});

describe('unlabelled card numbers: prefix, Luhn and neighbours', () => {
  const removed = (s: string) => redactSensitive(s).removed.some((r) => r.kind === 'card');
  it.each([
    ['Visa', '4111111111111111'],
    ['Mastercard 51', '5105105105105100'],
    ['Mastercard 2-series', '2223000048400011'],
    ['Verve 5061', '5061000000000005'],
    ['Verve 650', '6500000000000002'],
    ['Visa in groups', '4111 1111 1111 1111'],
  ])('%s is removed', (_n, num) => expect(removed(`paid with ${num} today`)).toBe(true));

  it.each([
    ['Luhn-valid, prefix 1 (a 4 later must not count)', '1444444444444444'],
    ['Luhn-valid, prefix 3', '3000000000000004'],
    ['Luhn-valid, prefix 56', '5600000000000003'],
    ['Luhn-valid, prefix 28', '2800000000000008'],
    ['Visa prefix, Luhn fails', '4111111111111112'],
  ])('%s is kept', (_n, num) => expect(removed(`ref ${num} today`)).toBe(false));

  it('keeps 16 digits that have other digits just before or after (part of a longer number)', () => {
    expect(removed('ref 12 4111111111111111')).toBe(false);
    expect(removed('ref 12-4111111111111111')).toBe(false);
    expect(removed('ref 4111111111111111 12')).toBe(false);
    expect(removed('ref 4111111111111111-12')).toBe(false);
  });

  it('keeps it when "Session" is within 80 characters before it, removes it when further away', () => {
    expect(removed('Session ID 4111111111111111')).toBe(false);
    expect(removed(`Session ID: none here.${' '.repeat(90)}Card 4111111111111111`)).toBe(true);
    expect(removed(`Card 4111111111111111 and session notes`)).toBe(true);
  });

  it('luhn: known values, empty and non-digits', () => {
    expect(luhn('79927398713')).toBe(true);
    expect(luhn('79927398710')).toBe(false);
    expect(luhn('00')).toBe(true);
    expect(luhn('0000000000000000')).toBe(true);
    expect(luhn('')).toBe(false);
    expect(luhn('4111a11111111111')).toBe(false);
    expect(luhn('4111:11111111111')).toBe(false);
    expect(luhn('4111/11111111111')).toBe(false);
  });
});

describe('session ID: every date and time field is range-checked', () => {
  // yyMMddHHmmss
  it.each([
    ['month 00', '240001100000'],
    ['month 13', '241301100000'],
    ['day 00', '240100100000'],
    ['day 32', '240132100000'],
    ['30 February', '240230100000'],
    ['31 April', '240431100000'],
    ['hour 24', '240101240000'],
    ['minute 60', '240101106000'],
    ['second 60', '240101100060'],
  ])('%s is not a date', (_n, stamp) => {
    expect(readStamp(stamp)).toBeNull();
    expect(parseSessionId(`000014${stamp}123456789012`, NOW, none).kind).toBe('bad_date');
  });

  it('accepts the last valid second of a leap day', () => {
    expect(readStamp('240229235959')?.lagos).toMatchObject({ year: 2024, month: 2, day: 29, hour: 23, minute: 59, second: 59 });
  });

  it('readStamp needs exactly 12 digits', () => {
    expect(readStamp('24010110000')).toBeNull();
    expect(readStamp('2401011000000')).toBeNull();
    expect(readStamp('x24010110000')).toBeNull();
    expect(readStamp('24010110000x')).toBeNull();
    expect(readStamp('240101100000')).not.toBeNull();
  });

  it('a letter anywhere makes it not numeric', () => {
    expect(parseSessionId('A00014240101100000123456789012'.slice(0, 30), NOW, none).kind).toBe('not_numeric');
    expect(parseSessionId('00001424010110000012345678901A', NOW, none).kind).toBe('not_numeric');
  });

  it('hasTime is true exactly for the kinds that carry a time', () => {
    const kinds = (id: string) => parseSessionId(id, NOW, (c) => (c === '000014' ? { code: c, name: 'Access Bank', short: 'Access' } : undefined));
    const withTime: ParseResult[] = [
      kinds('000014240101100000123456789012'), // ok
      kinds('123456240101100000123456789012'), // unknown_code
      kinds('999999240101100000123456789012'), // test_code
      kinds('000014261216150000123456789012'), // in_future
      kinds('000014100101100000123456789012'), // too_old
    ];
    expect(withTime.map((r) => r.kind)).toEqual(['ok', 'unknown_code', 'test_code', 'in_future', 'too_old']);
    // too_old and in_future still carry the decoded time, so the screen can show it next to the warning.
    for (const r of withTime) expect(hasTime(r), r.kind).toBe(true);
    for (const id of ['', '123', 'abc', '000014241301100000123456789012']) expect(hasTime(kinds(id))).toBe(false);
  });

  it('caps very long input before work', () => {
    const r = parseSessionId('1'.repeat(5000), NOW, none);
    expect(r.kind).toBe('wrong_length');
    expect(normalize('1'.repeat(5000)).length).toBeLessThanOrEqual(400);
    expect('normalized' in r ? r.normalized.length : 0).toBeLessThanOrEqual(400);
  });
});

describe('oneLine, maskAccount and isSafeEmail boundaries', () => {
  it('turns C0 controls, DEL, C1 controls and line/paragraph separators into spaces, keeps printable edges', () => {
    const c = (n: number) => String.fromCodePoint(n);
    expect(oneLine(`a${c(0x1f)}b`)).toBe('a b');
    expect(oneLine(`a${c(0x00)}b`)).toBe('a b');
    expect(oneLine(`a${c(0x7f)}b`)).toBe('a b');
    expect(oneLine(`a${c(0x80)}b`)).toBe('a b');
    expect(oneLine(`a${c(0x9f)}b`)).toBe('a b');
    expect(oneLine(`a${c(0x2028)}b${c(0x2029)}c`)).toBe('a b c');
    expect(oneLine(`a b~${c(0x7e)}`)).toBe('a b~~');
    expect(oneLine(`a${c(0xa1)}b`)).toBe(`a${c(0xa1)}b`);
    expect(oneLine(`a${c(0x2027)}b`)).toBe(`a${c(0x2027)}b`);
  });
  it('collapses spaces, trims, and caps at 200 characters', () => {
    expect(oneLine('  a   b  ')).toBe('a b');
    expect(oneLine('x'.repeat(300))).toHaveLength(200);
    expect(oneLine(undefined)).toBe('');
  });
  it('maskAccount: shows the last 4, and nothing for fewer than 4 digits', () => {
    expect(maskAccount('0123456789')).toBe('******6789');
    expect(maskAccount('1234')).not.toBe('');
    expect(maskAccount('123')).toBe('');
    expect(maskAccount(undefined)).toBe('');
  });
  it('isSafeEmail: 254 characters is the limit', () => {
    const local = 'a'.repeat(64);
    const domainFor = (len: number) => {
      // labels of up to 63 characters, then ".ng"
      const body = 'b'.repeat(len - 3);
      return (body.match(/.{1,60}/g) ?? []).join('.').slice(0, len - 3) + '.ng';
    };
    const at254 = `${local}@${domainFor(254 - 65)}`;
    const at255 = `${local}@${domainFor(255 - 65)}`;
    expect(at254.length).toBe(254);
    expect(at255.length).toBe(255);
    expect(isSafeEmail(at254)).toBe(true);
    expect(isSafeEmail(at255)).toBe(false);
    expect(isSafeEmail('help@example.com')).toBe(true);
    expect(isSafeEmail(null)).toBe(false);
    expect(isSafeEmail(undefined)).toBe(false);
  });
});

describe('mailto: exactly at the limit, and cut at the last line that fits', () => {
  const email = (body: string) => ({ to: 'help@example.com', subject: 'S', body });
  const headLen = buildMailto(email('')).url.length;

  it('a link of exactly MAILTO_LIMIT characters is kept whole; one more is shortened', () => {
    const fits = buildMailto(email('a'.repeat(MAILTO_LIMIT - headLen)));
    expect(fits.url.length).toBe(MAILTO_LIMIT);
    expect(fits.shortened).toBe(false);
    const over = buildMailto(email('a'.repeat(MAILTO_LIMIT - headLen + 1)));
    expect(over.shortened).toBe(true);
  });

  it('keeps as many whole lines as fit, in order, then the note', () => {
    const lines = Array.from({ length: 60 }, (_, i) => `line ${String(i).padStart(2, '0')} ${'x'.repeat(40)}`);
    const r = buildMailto(email(lines.join('\n')));
    expect(r.shortened).toBe(true);
    expect(r.url.length).toBeLessThanOrEqual(MAILTO_LIMIT);
    const body = decodeURIComponent(r.url.slice(r.url.indexOf('&body=') + 6)).replace(/\r\n/g, '\n');
    const kept = body.split('\n\n[Shortened')[0]!.split('\n');
    expect(kept).toEqual(lines.slice(0, kept.length));
    expect(body.endsWith('[Shortened to fit an email link. Paste the full text from Debited.]')).toBe(true);
    // one more line would not have fitted
    const next = buildMailto(email(lines.slice(0, kept.length + 1).join('\n') + '\n' + 'y'.repeat(MAILTO_LIMIT)));
    expect(decodeURIComponent(next.url).includes(lines[kept.length]!)).toBe(false);
  });

  it('a single line too long for any link leaves only the note', () => {
    const r = buildMailto(email('z'.repeat(MAILTO_LIMIT * 2)));
    expect(r.shortened).toBe(true);
    const body = decodeURIComponent(r.url.slice(r.url.indexOf('&body=') + 6));
    expect(body).toBe('[Shortened to fit an email link. Paste the full text from Debited.]');
  });
});

// The exact wording a person sends to their bank. Any change to it should be deliberate, so it is
// pinned in full. Names here are placeholders, not people.
describe('complaint and CBN letter wording (golden)', () => {
  const RULE = { instrument: 'Regulation on Instant (Inter-bank) Electronic Funds Transfer Services in Nigeria', section: 's.11, item 1', effective: '2018-10-02' };
  const RULE_B = { ...RULE, section: 's.11, item 2' };
  const SENT = Date.UTC(2026, 11, 15, 9, 22, 3);
  const LATE = SENT + 2 * 86_400_000;
  const sender: CaseInput = {
    side: 'sender',
    sessionId: '090405261215102203067844645188',
    sentAt: SENT,
    sendingBank: 'Moniepoint Microfinance Bank',
    complaintBank: 'Moniepoint Microfinance Bank',
    complaintEmail: 'help@example.com',
    amountKobo: 500000,
    counterpartyName: 'Example Shop',
    counterpartyBank: 'OPay',
    accountNumber: '0123456789',
    customerName: 'A. Customer',
    sample: false,
  };
  const recipient: CaseInput = { ...sender, side: 'recipient', complaintBank: 'Access Bank', counterpartyBank: undefined, sendingBank: 'Moniepoint Microfinance Bank' };
  const bare: CaseInput = { side: 'sender', sessionId: undefined, sentAt: SENT, complaintBank: '', sample: false };

  it('sender, full', () => expect(buildComplaint(sender, RULE, LATE)).toMatchSnapshot());
  it('recipient, full', () => expect(buildComplaint(recipient, RULE_B, LATE)).toMatchSnapshot());
  it('says the time has passed only once it has: sender at 24 h, recipient at 4 min', () => {
    const DAY = 86_400_000;
    const MIN = 60_000;
    const a = (now: number) => buildComplaint(sender, RULE, now).body;
    const b = (now: number) => buildComplaint(recipient, RULE_B, now).body;
    expect(a(SENT + DAY - 1000)).toContain('That time ends Wed 16 Dec 2026, 10:22:03 WAT.');
    expect(a(SENT + DAY - 1000)).not.toContain('has passed');
    expect(a(SENT + DAY)).toContain('That time has passed.');
    expect(b(SENT + 4 * MIN - 1000)).toContain('That time ends Tue 15 Dec 2026, 10:26:03 WAT.');
    expect(b(SENT + 4 * MIN)).toContain('That time has passed.');
  });
  it('sender, nothing optional', () => expect(buildComplaint(bare, RULE, LATE)).toMatchSnapshot());
  it('sample', () => expect(buildComplaint({ ...sender, sample: true }, RULE, LATE)).toMatchSnapshot());
  it('rule without an effective date', () => expect(buildComplaint(sender, { instrument: RULE.instrument, section: RULE.section }, LATE).body).not.toContain('(2018)'));
  it('CBN letter, sender', () => expect(buildCbnLetter({ ...sender, complaintSentAt: SENT + 3_600_000 }, RULE, 'cpd@example.org')).toMatchSnapshot());
  it('CBN letter, recipient, nothing optional', () => expect(buildCbnLetter({ ...bare, side: 'recipient' }, RULE_B, undefined)).toMatchSnapshot());
  it('CBN letter, sample', () => expect(buildCbnLetter({ ...sender, sample: true }, RULE, undefined)).toMatchSnapshot());
});

describe('calendar file (golden)', () => {
  const SENT = Date.UTC(2026, 11, 15, 9, 22, 3);
  it('two reminders, folded and escaped', () => {
    const ev = complaintReminders('case-1', 'Moniepoint\r\nMicrofinance Bank', SENT);
    expect(ev.map((e) => e.title)).toEqual([
      'Debited: has Moniepoint Microfinance Bank acknowledged your complaint?',
      'Debited: is your Moniepoint Microfinance Bank complaint resolved?',
    ]);
    expect(buildIcs(ev, SENT)).toMatchSnapshot();
  });
  it('UIDs keep only safe characters', () => {
    const ics = buildIcs([{ uid: 'a b;c\r\n@d', at: SENT, title: 't', description: 'd' }], SENT);
    expect(ics).toContain('UID:abc@d\r\n');
  });
  it('fold: a line of exactly 75 octets is not folded; 76 is', () => {
    expect(fold('x'.repeat(75))).toBe('x'.repeat(75));
    expect(fold('x'.repeat(76))).toBe('x'.repeat(75) + '\r\n x');
  });
});

describe('deadline list, resolution boundary and status flags', () => {
  const SENT = Date.UTC(2026, 11, 15, 9, 22, 3);
  const COMPLAINED = SENT + 30 * HOUR;
  it.each(['sender', 'recipient'] as const)('%s: ack is complaint + 3 days, escalate is complaint + 14 days', (side) => {
    const list = caseDeadlines(side, SENT, { complaintSentAt: COMPLAINED }, COMPLAINED + 4 * DAY);
    const at = Object.fromEntries(list.map((d) => [d.key, d.at]));
    const passed = Object.fromEntries(list.map((d) => [d.key, d.passed]));
    expect(at['ack']).toBe(COMPLAINED + ACK_WINDOW);
    expect(at['escalate']).toBe(COMPLAINED + RESOLVE_WINDOW);
    expect(passed['ack']).toBe(true);
    expect(passed['escalate']).toBe(false);
    expect(caseDeadlines(side, SENT, {}, COMPLAINED).some((d) => d.key === 'ack')).toBe(false);
  });
  it('resolved only from the moment it was marked resolved', () => {
    const ev = { complaintSentAt: COMPLAINED, resolvedAt: COMPLAINED + DAY };
    expect(escalation(ev, COMPLAINED + DAY - 1000).state).toBe('locked');
    expect(escalation(ev, COMPLAINED + DAY).state).toBe('resolved');
  });
  it('the credit window is not overdue; one second after it is', () => {
    const open = computeStatus('recipient', SENT, {}, SENT + 3 * MINUTE);
    const late = computeStatus('recipient', SENT, {}, SENT + 4 * MINUTE + 1000);
    expect(describeStatus(open, SENT + 3 * MINUTE).overdue).toBe(false);
    expect(describeStatus(late, SENT + 4 * MINUTE + 1000).overdue).toBe(true);
    expect(describeStatus(late, SENT + 4 * MINUTE + 1000).headline).toMatch(/^Overdue by 1 second\./);
  });
});

describe('parseNaira prefixes', () => {
  it.each([
    ['₦5,000', 500000],
    ['  ₦ 5,000.50', 500050],
    ['N 12,500.00', 1250000],
    ['n12500', 1250000],
    ['NGN5000', 500000],
    ['ngn 5,000.5', 500050],
  ])('%s', (input, kobo) => expect(parseNaira(input)).toBe(kobo));
  it.each(['x N5000', '5k', 'N', '₦5,000 x', '5000.123'])('rejects %s', (input) => expect(parseNaira(input)).toBeNull());
});
