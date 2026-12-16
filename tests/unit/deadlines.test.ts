import { runs } from './runs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  ACK_WINDOW,
  CREDIT_WINDOW,
  DAY,
  HOUR,
  MINUTE,
  PENDING_LIMIT,
  RESOLVE_WINDOW,
  REVERSAL_WINDOW,
  SECOND,
  computeStatus,
  escalation,
  type CaseEvents,
  type Side,
} from '../../src/core/deadlines';
import { describeEscalation, describeStatus } from '../../src/core/describe';
import { formatDate, formatDuration, formatExact, formatNaira, formatWhen, parseNaira } from '../../src/core/format';

// 15 Dec 2026, 10:22:03 Lagos = 09:22:03 UTC
const SENT = Date.UTC(2026, 11, 15, 9, 22, 3);
const ok = (side: Side, now: number, events: CaseEvents = {}) => {
  const s = computeStatus(side, SENT, events, now);
  if (s.kind !== 'ok') throw new Error('expected ok');
  return s;
};

describe('window constants match the rule', () => {
  it('24 hours, 4 minutes, 24 hours, 3 days, 14 days', () => {
    expect(REVERSAL_WINDOW).toBe(86_400_000);
    expect(CREDIT_WINDOW).toBe(240_000);
    expect(PENDING_LIMIT).toBe(86_400_000);
    expect(ACK_WINDOW).toBe(3 * 86_400_000);
    expect(RESOLVE_WINDOW).toBe(14 * 86_400_000);
  });
});

describe('Case A boundaries: reversal due at sentAt + 24 h', () => {
  const due = SENT + 24 * HOUR;
  it('one second before: window open', () => {
    const s = ok('sender', due - SECOND);
    expect(s.phase).toBe('reversal_window_open');
    expect(s.remaining).toBe(SECOND);
  });
  it('exactly at: overdue', () => {
    const s = ok('sender', due);
    expect(s.phase).toBe('reversal_overdue');
    expect(s.remaining).toBe(0);
  });
  it('one second after: overdue', () => expect(ok('sender', due + SECOND).phase).toBe('reversal_overdue'));
  it('at the moment of sending: window open, elapsed 0', () => {
    const s = ok('sender', SENT);
    expect(s.phase).toBe('reversal_window_open');
    expect(s.elapsed).toBe(0);
  });
});

describe('Case B boundaries: credit at +4 min, pending limit at +24 h', () => {
  it.each([
    [CREDIT_WINDOW - SECOND, 'credit_window_open'],
    [CREDIT_WINDOW, 'credit_overdue'],
    [CREDIT_WINDOW + SECOND, 'credit_overdue'],
    [PENDING_LIMIT - SECOND, 'credit_overdue'],
    [PENDING_LIMIT, 'pending_limit_passed'],
    [PENDING_LIMIT + SECOND, 'pending_limit_passed'],
  ])('sentAt + %i ms → %s', (offset, phase) => {
    expect(ok('recipient', SENT + offset).phase).toBe(phase);
  });
  it('primary deadline switches from credit to pending', () => {
    expect(ok('recipient', SENT + HOUR).primary.key).toBe('credit');
    expect(ok('recipient', SENT + 2 * DAY).primary.key).toBe('pending');
  });
});

describe('clock behind', () => {
  it('now one second before sentAt: clock_wrong, no status', () => {
    expect(computeStatus('sender', SENT, {}, SENT - SECOND).kind).toBe('clock_wrong');
  });
  it('NaN now: clock_wrong', () => expect(computeStatus('sender', SENT, {}, Number.NaN).kind).toBe('clock_wrong'));
  it('describe says the clock looks wrong', () => {
    const lines = describeStatus(computeStatus('sender', SENT, {}, SENT - HOUR), SENT);
    expect(lines.headline).toMatch(/clock/);
    expect(lines.overdue).toBe(false);
  });
});

describe('month and year ends', () => {
  it('31 Dec 23:30 Lagos + 24 h → 1 Jan 23:30, next year', () => {
    const sent = Date.UTC(2026, 11, 31, 22, 30, 0); // 23:30 Lagos
    const s = computeStatus('sender', sent, {}, sent + HOUR);
    if (s.kind !== 'ok') throw new Error();
    expect(formatWhen(s.primary.at, sent)).toBe('Fri 1 Jan 2027, 23:30');
  });
  it('28 Feb 2027 + 24 h is 1 Mar (not a leap year)', () => {
    const sent = Date.UTC(2027, 1, 28, 11, 0, 0);
    expect(formatDate(sent + REVERSAL_WINDOW)).toBe('1 Mar 2027');
  });
  it('28 Feb 2028 + 24 h is 29 Feb (leap year)', () => {
    const sent = Date.UTC(2028, 1, 28, 11, 0, 0);
    expect(formatDate(sent + REVERSAL_WINDOW)).toBe('29 Feb 2028');
  });
  it('30 Nov 23:59 Lagos + 4 min → 1 Dec 00:03', () => {
    const sent = Date.UTC(2026, 10, 30, 22, 59, 0);
    expect(formatWhen(sent + CREDIT_WINDOW, sent)).toBe('Tue 1 Dec, 00:03');
  });
});

describe('escalation', () => {
  const c = SENT + 2 * DAY;
  it('no complaint yet', () => expect(escalation({}, c).state).toBe('no_complaint'));
  it('locked until ackDue when no tracking number', () => {
    expect(escalation({ complaintSentAt: c }, c + ACK_WINDOW - SECOND)).toEqual({ state: 'locked', unlockAt: c + ACK_WINDOW, reason: 'awaiting_ack' });
  });
  it('unlocks exactly at ackDue with no acknowledgement', () => {
    expect(escalation({ complaintSentAt: c }, c + ACK_WINDOW)).toEqual({ state: 'unlocked', since: c + ACK_WINDOW, reason: 'no_ack' });
  });
  it('a tracking number keeps it locked until day 14', () => {
    expect(escalation({ complaintSentAt: c, trackingNumber: 'X1' }, c + 5 * DAY)).toEqual({
      state: 'locked',
      unlockAt: c + RESOLVE_WINDOW,
      reason: 'awaiting_resolution',
    });
  });
  it('a blank tracking number does not count', () => {
    expect(escalation({ complaintSentAt: c, trackingNumber: '   ' }, c + ACK_WINDOW).state).toBe('unlocked');
  });
  it('acknowledged one second before ackDue counts as in time', () => {
    expect(escalation({ complaintSentAt: c, acknowledgedAt: c + ACK_WINDOW - SECOND }, c + ACK_WINDOW).state).toBe('locked');
  });
  it('acknowledged late (at ackDue) does not', () => {
    expect(escalation({ complaintSentAt: c, acknowledgedAt: c + ACK_WINDOW }, c + ACK_WINDOW + SECOND)).toMatchObject({ reason: 'no_ack' });
  });
  it.each([
    [RESOLVE_WINDOW - SECOND, 'locked'],
    [RESOLVE_WINDOW, 'unlocked'],
    [RESOLVE_WINDOW + SECOND, 'unlocked'],
  ])('acknowledged, complaint + %i ms → %s', (offset, state) => {
    expect(escalation({ complaintSentAt: c, trackingNumber: 'X1' }, c + offset).state).toBe(state);
  });
  it('resolved overrides everything', () => {
    expect(escalation({ complaintSentAt: c, resolvedAt: c + DAY }, c + 30 * DAY)).toEqual({ state: 'resolved', at: c + DAY });
  });
  it('a resolution dated in the future is ignored until then', () => {
    expect(escalation({ complaintSentAt: c, resolvedAt: c + 20 * DAY }, c + 15 * DAY).state).toBe('unlocked');
  });
  it('adds ack and escalate deadlines to the case once complained', () => {
    const s = ok('sender', c + DAY, { complaintSentAt: c });
    expect(s.deadlines.map((d) => d.key)).toEqual(['reversal', 'ack', 'escalate']);
    expect(ok('recipient', c).deadlines.map((d) => d.key)).toEqual(['credit', 'pending']);
  });
});

describe('describe', () => {
  it('Case A overdue headline matches the brief', () => {
    const now = SENT + 24 * HOUR + 2 * DAY + 4 * HOUR;
    const lines = describeStatus(ok('sender', now), now, 'Moniepoint');
    expect(lines.headline).toBe('Overdue by 2 days 4 hours. The 24-hour reversal window closed Wed 16 Dec, 10:22.');
    expect(lines.next).toBe('Send the complaint to Moniepoint now.');
    expect(lines.overdue).toBe(true);
  });
  it('Case A inside 24 h says wait and do not send twice', () => {
    const now = SENT + 3 * HOUR;
    const lines = describeStatus(ok('sender', now), now);
    expect(lines.next).toMatch(/Wait until Wed 16 Dec, 10:22/);
    expect(lines.next).toMatch(/don't send the money again/);
    expect(lines.headline).toMatch(/21 hours left/);
    expect(lines.overdue).toBe(false);
  });
  it('Case B inside 4 min warns about releasing goods', () => {
    const lines = describeStatus(ok('recipient', SENT + MINUTE), SENT + MINUTE);
    expect(lines.next).toMatch(/Don't release goods/);
  });
  it.each([
    ['credit_overdue', SENT + HOUR, /4-minute credit window closed Tue 15 Dec, 10:26/],
    ['pending_limit_passed', SENT + 3 * DAY, /pending credit should have been settled by Wed 16 Dec, 10:22/],
  ])('Case B %s', (_p, now, re) => {
    const lines = describeStatus(ok('recipient', now), now);
    expect(lines.headline).toMatch(re);
    expect(lines.next).toMatch(/your own bank app/);
    expect(lines.overdue).toBe(true);
  });
  it('escalation lines', () => {
    const c = SENT;
    expect(describeEscalation(escalation({}, c), c)).toMatch(/try your bank first/);
    expect(describeEscalation(escalation({ complaintSentAt: c }, c), c)).toBe('Unlocks Fri 18 Dec, 10:22 if your bank hasn\'t given you a tracking number by then.');
    expect(describeEscalation(escalation({ complaintSentAt: c, trackingNumber: 'A' }, c), c)).toMatch(/Unlocks Tue 29 Dec, 10:22 if it still isn't resolved/);
    expect(describeEscalation(escalation({ complaintSentAt: c }, c + 4 * DAY), c + 4 * DAY)).toMatch(/no tracking number within 3 days/);
    expect(describeEscalation(escalation({ complaintSentAt: c, trackingNumber: 'A' }, c + 15 * DAY), c)).toMatch(/14 days without a fix/);
    expect(describeEscalation(escalation({ complaintSentAt: c, resolvedAt: c + DAY }, c + 2 * DAY), c)).toMatch(/Marked resolved/);
  });
});

describe('format', () => {
  it.each([
    [0, '0 seconds'],
    [SECOND, '1 second'],
    [45 * SECOND, '45 seconds'],
    [MINUTE, '1 minute'],
    [MINUTE + SECOND, '1 minute 1 second'],
    [2 * HOUR, '2 hours'],
    [3 * HOUR + 12 * MINUTE + 59 * SECOND, '3 hours 12 minutes'],
    [DAY, '1 day'],
    [2 * DAY + 4 * HOUR + 30 * MINUTE, '2 days 4 hours'],
    [-(2 * HOUR), '2 hours'],
    [999, '0 seconds'],
  ])('duration %i → %s', (ms, text) => expect(formatDuration(ms)).toBe(text));

  it('exact time carries seconds, year and WAT', () => expect(formatExact(SENT)).toBe('Tue 15 Dec 2026, 10:22:03 WAT'));
  it('formatWhen hides the year when it is the current year', () => expect(formatWhen(SENT, SENT)).toBe('Tue 15 Dec, 10:22'));

  it.each([
    [500000, '₦5,000.00'],
    [1, '₦0.01'],
    [123456789, '₦1,234,567.89'],
    [0, '₦0.00'],
    [-2500, '-₦25.00'],
  ])('naira %i → %s', (k, s) => expect(formatNaira(k)).toBe(s));

  it.each([
    ['₦5,000', 500000],
    ['5000.5', 500050],
    ['N 12,500.00', 1250000],
    ['NGN3000', 300000],
    ['5k', null],
    ['', null],
    ['1.234', null],
    ['-5', null],
  ])('parseNaira %s', (s, k) => expect(parseNaira(s)).toBe(k));
});

describe('properties', () => {
  it('status depends only on (side, now - sentAt, events offsets): shift invariance', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Side>('sender', 'recipient'),
        fc.integer({ min: 0, max: 40 * DAY }),
        fc.integer({ min: -1e12, max: 1e12 }),
        (side, elapsed, shift) => {
          const a = computeStatus(side, SENT, {}, SENT + elapsed);
          const b = computeStatus(side, SENT + shift, {}, SENT + shift + elapsed);
          return a.kind === 'ok' && b.kind === 'ok' && a.phase === b.phase && a.remaining === b.remaining;
        },
      ),
      { numRuns: runs(10_000) },
    );
  });
  it('phase is monotone in time', () => {
    const order = ['reversal_window_open', 'reversal_overdue', 'credit_window_open', 'credit_overdue', 'pending_limit_passed'];
    fc.assert(
      fc.property(fc.constantFrom<Side>('sender', 'recipient'), fc.nat(40 * DAY), fc.nat(40 * DAY), (side, x, y) => {
        const [lo, hi] = x <= y ? [x, y] : [y, x];
        const a = ok(side, SENT + lo);
        const b = ok(side, SENT + hi);
        return order.indexOf(a.phase) <= order.indexOf(b.phase);
      }),
      { numRuns: runs(10_000) },
    );
  });
});
