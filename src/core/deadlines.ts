/**
 * Deadlines for the two cases. Pure: `now` is always passed in.
 *
 * Case A (sender):    reversalDue  = sentAt + 24 h
 * Case B (recipient): creditDue    = sentAt + 4 min, pendingLimit = sentAt + 24 h
 * After a complaint at c: ackDue = c + 3 d, escalateAt = c + 14 d
 *
 * A deadline has passed when now >= due. Lagos has no DST, so a day is always 24 h.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const REVERSAL_WINDOW = 24 * HOUR;
export const CREDIT_WINDOW = 4 * MINUTE;
export const PENDING_LIMIT = 24 * HOUR;
export const ACK_WINDOW = 3 * DAY;
export const RESOLVE_WINDOW = 14 * DAY;

export type Side = 'sender' | 'recipient';

export interface CaseEvents {
  /** When the user says they sent the complaint to their bank. */
  complaintSentAt?: number | undefined;
  /** When the user recorded an acknowledgement from the bank. */
  acknowledgedAt?: number | undefined;
  /** A tracking number the bank gave. Counts as an acknowledgement. */
  trackingNumber?: string | undefined;
  /** When the user marked the case resolved. */
  resolvedAt?: number | undefined;
}

export type DeadlineKey = 'reversal' | 'credit' | 'pending' | 'ack' | 'escalate';

export interface Deadline {
  key: DeadlineKey;
  at: number;
  passed: boolean;
}

export type Phase =
  | 'reversal_window_open' // A: inside 24 h. Wait, don't send twice.
  | 'reversal_overdue' // A: 24 h passed.
  | 'credit_window_open' // B: inside 4 min.
  | 'credit_overdue' // B: past 4 min, inside the 24 h pending limit.
  | 'pending_limit_passed'; // B: past 24 h.

export type Escalation =
  | { state: 'no_complaint' }
  | { state: 'resolved'; at: number }
  | { state: 'locked'; unlockAt: number; reason: 'awaiting_ack' | 'awaiting_resolution' }
  | { state: 'unlocked'; since: number; reason: 'no_ack' | 'unresolved' };

export type Status =
  | { kind: 'clock_wrong'; sentAt: number; now: number }
  | {
      kind: 'ok';
      side: Side;
      phase: Phase;
      /** The deadline the headline talks about. */
      primary: Deadline;
      deadlines: Deadline[];
      /** now - sentAt, never negative. */
      elapsed: number;
      /** primary.at - now; negative when overdue. */
      remaining: number;
      escalation: Escalation;
    };

const mk = (key: DeadlineKey, at: number, now: number): Deadline => ({ key, at, passed: now >= at });

export function escalation(events: CaseEvents, now: number): Escalation {
  const c = events.complaintSentAt;
  if (c === undefined) return { state: 'no_complaint' };
  if (events.resolvedAt !== undefined && events.resolvedAt <= now) return { state: 'resolved', at: events.resolvedAt };
  const ackDue = c + ACK_WINDOW;
  const escalateAt = c + RESOLVE_WINDOW;
  const hasTracking = (events.trackingNumber ?? '').trim().length > 0;
  // Acknowledged in time: a tracking number (time unknown, so taken as in time), or an acknowledgement before ackDue.
  const ackInTime = hasTracking || (events.acknowledgedAt !== undefined && events.acknowledgedAt < ackDue);
  if (!ackInTime && now >= ackDue) return { state: 'unlocked', since: ackDue, reason: 'no_ack' };
  if (now >= escalateAt) return { state: 'unlocked', since: escalateAt, reason: 'unresolved' };
  return ackInTime
    ? { state: 'locked', unlockAt: escalateAt, reason: 'awaiting_resolution' }
    : { state: 'locked', unlockAt: ackDue, reason: 'awaiting_ack' };
}

export function caseDeadlines(side: Side, sentAt: number, events: CaseEvents, now: number): Deadline[] {
  const list =
    side === 'sender'
      ? [mk('reversal', sentAt + REVERSAL_WINDOW, now)]
      : [mk('credit', sentAt + CREDIT_WINDOW, now), mk('pending', sentAt + PENDING_LIMIT, now)];
  if (events.complaintSentAt !== undefined) {
    list.push(mk('ack', events.complaintSentAt + ACK_WINDOW, now), mk('escalate', events.complaintSentAt + RESOLVE_WINDOW, now));
  }
  return list;
}

export function computeStatus(side: Side, sentAt: number, events: CaseEvents, now: number): Status {
  if (!Number.isFinite(sentAt) || !Number.isFinite(now) || now < sentAt) return { kind: 'clock_wrong', sentAt, now };
  const deadlines = caseDeadlines(side, sentAt, events, now);
  const find = (k: DeadlineKey) => deadlines.find((d) => d.key === k) as Deadline;
  let phase: Phase;
  let primary: Deadline;
  if (side === 'sender') {
    primary = find('reversal');
    phase = primary.passed ? 'reversal_overdue' : 'reversal_window_open';
  } else {
    const credit = find('credit');
    const pending = find('pending');
    if (!credit.passed) {
      phase = 'credit_window_open';
      primary = credit;
    } else if (!pending.passed) {
      phase = 'credit_overdue';
      primary = credit;
    } else {
      phase = 'pending_limit_passed';
      primary = pending;
    }
  }
  return {
    kind: 'ok',
    side,
    phase,
    primary,
    deadlines,
    elapsed: now - sentAt,
    remaining: primary.at - now,
    escalation: escalation(events, now),
  };
}
