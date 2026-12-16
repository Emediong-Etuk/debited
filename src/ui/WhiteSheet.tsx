import { motion, useReducedMotion } from 'motion/react';
import { DigitSplit } from './DigitSplit';
import { canConfirm, type CaseRecord } from '../state/caseModel';
import { computeStatus, type Side } from '../core/deadlines';
import { describeStatus } from '../core/describe';
import { formatExact, formatNaira, formatWhen } from '../core/format';
import type { ParseResult } from '../core/sessionId';
import { ruleById } from '../data/rules';
import { RuleLink } from './RuleLink';

const PRINTED_TOLERANCE_MS = 5 * 60 * 1000;

function CopyTag({ c, right }: { c: CaseRecord; right: string }) {
  return (
    <p className="copy-tag">
      <span>
        White copy · yours {c.sample && <span className="sample-tag">SAMPLE</span>}
      </span>
      <span>{right}</span>
    </p>
  );
}

function problem(r: ParseResult): string | null {
  switch (r.kind) {
    case 'empty':
      return 'We could not find any digits.';
    case 'not_numeric':
      return 'This is not a NIP session ID: it has letters in it. Some apps show their own reference instead. Enter the details yourself below.';
    case 'wrong_length':
      return `We have ${r.length} digits. A session ID has 30. Tap a group to fix it, or enter the details yourself.`;
    case 'bad_date':
      return `The middle 12 digits should be a date and time, but ${r.stamp} is not a real one. Check them against your receipt.`;
    case 'too_old':
      return `This reads as ${formatExact(r.sentAt)}, before 2011. Check the digits against your receipt.`;
    case 'in_future':
      return `This reads as ${formatExact(r.sentAt)}, which is in the future. Check the digits, or your phone's clock.`;
    default:
      return null;
  }
}

interface CheckProps {
  c: CaseRecord;
  result: ParseResult;
  strip?: string | undefined;
  doubt?: ReadonlySet<number> | undefined;
  unconfirmed?: boolean | undefined;
  onDigits: (d: string) => void;
  onConfirm: () => void;
  onRestart: () => void;
  onManual: () => void;
}

/** Stage 2: the digits under the receipt strip. One tap confirms. */
export function CheckSheet({ c, result, strip, doubt, unconfirmed, onDigits, onConfirm, onRestart, onManual }: CheckProps) {
  const issue = problem(result);
  const ok = canConfirm(result);
  const printedDiff = c.printedAt !== undefined && 'sentAt' in result ? Math.abs(c.printedAt - result.sentAt) : undefined;
  return (
    <section className="sheet white" aria-labelledby="check-title">
      <CopyTag c={c} right="Check the digits" />
      <h2 id="check-title">Do these match your receipt?</h2>
      {strip && <img className="strip" src={strip} alt="The session ID line, cut from your receipt" />}
      <DigitSplit digits={c.sessionId ?? ''} readDigits={c.readDigits} doubt={doubt} result={result} onChange={onDigits} />
      {doubt && doubt.size > 0 && (
        <p className="warn">
          {doubt.size === 1 ? 'One digit' : `${doubt.size} digits`} marked pink {doubt.size === 1 ? 'was' : 'were'} hard to read. Check{' '}
          {doubt.size === 1 ? 'it' : 'them'} closely.
        </p>
      )}
      {unconfirmed && (
        <p className="warn">A second, closer reading could not confirm these digits. Check every one against your receipt.</p>
      )}
      {issue && (
        <p className="warn" role="alert">
          {issue}
        </p>
      )}
      {result.kind === 'unknown_code' && (
        <p className="warn">
          Code {result.code} is not on our list yet. If it matches your receipt, carry on: you will pick your bank next.
        </p>
      )}
      {result.kind === 'test_code' && !c.sample && (
        <p className="warn">999999 is the NIP test code. Real transfers do not use it. Check the first 6 digits.</p>
      )}
      {ok && 'sentAt' in result && (
        <dl className="decoded">
          <dt>Sent by</dt>
          <dd>{result.kind === 'ok' ? result.institution.name : result.kind === 'test_code' ? 'NIP test code' : `Unknown (code ${result.code})`}</dd>
          <dt>When</dt>
          <dd>{formatExact(result.sentAt)}</dd>
          {c.amountKobo !== undefined && (
            <>
              <dt>Amount</dt>
              <dd>{formatNaira(c.amountKobo)}</dd>
            </>
          )}
        </dl>
      )}
      {printedDiff !== undefined && c.printedAt !== undefined && (
        <p className={printedDiff > PRINTED_TOLERANCE_MS ? 'warn' : 'fine'}>
          {printedDiff > PRINTED_TOLERANCE_MS
            ? `Your receipt prints ${formatExact(c.printedAt)}, which is more than 5 minutes from the time in the ID. Check the middle digits.`
            : 'The time in the ID matches the time printed on your receipt.'}
        </p>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        <button type="button" className="btn primary big" data-tour="confirm" disabled={!ok} onClick={onConfirm}>
          These match
        </button>
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <button type="button" className="btn quiet" onClick={onRestart}>
          Use another receipt
        </button>
        <button type="button" className="btn quiet" onClick={onManual}>
          Enter the details yourself
        </button>
      </div>
    </section>
  );
}

/** Stage 3: which side are you on? Two large buttons, nothing else. */
export function SideSheet({ c, onSide }: { c: CaseRecord; onSide: (s: Side) => void }) {
  return (
    <section className="sheet white" aria-labelledby="side-title">
      <CopyTag c={c} right={c.sessionId ? `Sent ${formatExact(c.sentAt)}` : 'Your transfer'} />
      <h2 id="side-title">Which side are you on?</h2>
      <div className="sides">
        <button type="button" className="btn big" onClick={() => onSide('sender')}>
          I sent it
          <small>My account was debited. They got nothing.</small>
        </button>
        <button type="button" className="btn big" onClick={() => onSide('recipient')}>
          I was expecting it
          <small>They say they sent it. I got nothing.</small>
        </button>
      </div>
    </section>
  );
}

/** Stage 4: one status line, one next step, the overdue stamp. */
export function StatusSheet({ c, now, onChangeSide }: { c: CaseRecord; now: number; onChangeSide: () => void }) {
  const reduce = useReducedMotion() ?? false;
  const side = c.side ?? 'sender';
  const status = computeStatus(side, c.sentAt, c.events, now);
  const bank = c.complaintBankName || undefined;
  const lines = describeStatus(status, now, bank);
  const rule = ruleById(side === 'sender' ? 'nip-reversal-24h' : 'nip-credit-4min');
  return (
    <section className="sheet white" aria-labelledby="status-title">
      <CopyTag c={c} right={side === 'sender' ? 'I sent it' : 'I was expecting it'} />
      <h2 id="status-title" className="sr-only">
        Where you stand
      </h2>
      {lines.overdue && (
        <motion.div
          className="stamp"
          aria-hidden="true"
          initial={reduce ? false : { scale: 1.9, opacity: 0, rotate: -22 }}
          animate={{ scale: 1, opacity: 1, rotate: -9 }}
          transition={{ duration: reduce ? 0 : 0.26, ease: [0.3, 1.4, 0.5, 1] }}
        >
          OVERDUE
        </motion.div>
      )}
      <p className="status" aria-live="polite">
        {lines.headline}
      </p>
      <p className="next">{lines.next}</p>
      {side === 'recipient' && (
        <p className="warn">
          <strong>This does not prove money was sent.</strong> Do not release goods until your own bank app shows the credit.
        </p>
      )}
      {status.kind === 'ok' && (
        <ul className="deadlines" aria-label="Deadlines">
          <li>
            <span>Transfer time</span>
            <span>{formatWhen(c.sentAt, now)}</span>
          </li>
          {status.deadlines.map((d) => (
            <li key={d.key}>
              <span>
                {
                  {
                    reversal: '24-hour reversal window',
                    credit: '4-minute credit window',
                    pending: '24-hour pending limit',
                    ack: 'Bank should acknowledge by',
                    escalate: 'Bank should resolve by',
                  }[d.key]
                }
              </span>
              <span>
                {formatWhen(d.at, now)} {d.passed ? '· passed' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="fine" style={{ marginTop: 10 }}>
        <RuleLink rule={rule} /> The ₦10,000 is a sanction on the bank, not money paid to you.
      </p>
      <button type="button" className="btn quiet" onClick={onChangeSide}>
        Change side
      </button>
    </section>
  );
}
