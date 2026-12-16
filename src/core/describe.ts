/**
 * Status → one headline and one next step, in plain Nigerian English. Pure.
 */
import type { Escalation, Status } from './deadlines';
import { formatDuration, formatWhen } from './format';

export interface StatusLines {
  /** One sentence or two: where the user stands. */
  headline: string;
  /** One sentence: what to do next. */
  next: string;
  /** True when a deadline has passed: the UI lands the overdue stamp. */
  overdue: boolean;
}

export function describeStatus(status: Status, now: number, bankName?: string): StatusLines {
  if (status.kind === 'clock_wrong') {
    return {
      headline: "Your phone's clock is earlier than the transfer time, so the clock looks wrong.",
      next: 'Set the date and time to automatic, then open this again.',
      overdue: false,
    };
  }
  const due = formatWhen(status.primary.at, now);
  const bank = bankName ? bankName : 'your bank';
  const late = formatDuration(-status.remaining);
  const left = formatDuration(status.remaining);
  switch (status.phase) {
    case 'reversal_window_open':
      return {
        headline: `Sent ${formatDuration(status.elapsed)} ago. If it failed, ${bank} has until ${due} to reverse it (${left} left).`,
        next: `Wait until ${due} before you complain, and don't send the money again. You can prepare the complaint now.`,
        overdue: false,
      };
    case 'reversal_overdue':
      return {
        headline: `Overdue by ${late}. The 24-hour reversal window closed ${due}.`,
        next: `Send the complaint to ${bank} now.`,
        overdue: true,
      };
    case 'credit_window_open':
      return {
        headline: `Sent ${formatDuration(status.elapsed)} ago, going by the receipt. Transfers should land within 4 minutes.`,
        next: `Wait until ${due}, then check your own bank app. Don't release goods until you see the credit there.`,
        overdue: false,
      };
    case 'credit_overdue':
      return {
        headline: `Overdue by ${late}. The 4-minute credit window closed ${due}.`,
        next: `Check your own bank app first. If the money isn't there, send the complaint to ${bank}.`,
        overdue: true,
      };
    case 'pending_limit_passed':
      return {
        headline: `Overdue by ${late}. Even a pending credit should have been settled by ${due}.`,
        next: `Check your own bank app first. If the money isn't there, send the complaint to ${bank}.`,
        overdue: true,
      };
  }
}

export function describeEscalation(e: Escalation, now: number): string {
  switch (e.state) {
    case 'no_complaint':
      return 'The CBN copy unlocks 3 days after you complain if your bank gives no tracking number, or after 14 days without a fix. The CBN expects you to try your bank first.';
    case 'locked':
      return e.reason === 'awaiting_ack'
        ? `Unlocks ${formatWhen(e.unlockAt, now)} if your bank hasn't given you a tracking number by then.`
        : `Unlocks ${formatWhen(e.unlockAt, now)} if it still isn't resolved by then.`;
    case 'unlocked':
      return e.reason === 'no_ack'
        ? `Your bank gave no tracking number within 3 days (by ${formatWhen(e.since, now)}). You can now write to the CBN.`
        : `14 days without a fix (since ${formatWhen(e.since, now)}). You can now write to the CBN.`;
    case 'resolved':
      return `Marked resolved ${formatWhen(e.at, now)}.`;
  }
}
