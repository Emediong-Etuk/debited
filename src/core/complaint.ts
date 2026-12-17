/**
 * Case → complaint email (to, subject, body), CBN escalation letter, and a safe mailto: URL. Pure.
 *
 * Never claims the transfer is real, failed or owed. Never says the user is owed ₦10,000.
 * The user sends it from their own account; nothing here sends anything.
 */
import { CREDIT_WINDOW, REVERSAL_WINDOW, type Side } from './deadlines';
import { formatExact, formatNaira } from './format';
import { groupForDisplay } from './sessionId';

export const MAILTO_LIMIT = 1900;

export interface RuleRef {
  instrument: string;
  section: string;
  effective?: string;
  /** The rule's own words, when they have been read in the CBN original. */
  quote?: string;
}

export interface CaseInput {
  side: Side;
  /** Confirmed 30-digit session ID. Absent on the manual path. */
  sessionId?: string | undefined;
  /** Any other reference the user has, on the manual path. */
  reference?: string | undefined;
  sentAt: number;
  /** The institution that sent the money (from the session ID, or picked). */
  sendingBank?: string | undefined;
  /** Who the complaint goes to: A → the user's sending bank; B → the user's receiving bank. */
  complaintBank: string;
  /** Email for complaintBank from verified contacts, or undefined. */
  complaintEmail?: string | undefined;
  amountKobo?: number | undefined;
  /** A: who the user sent to. B: who says they sent it. */
  counterpartyName?: string | undefined;
  counterpartyBank?: string | undefined;
  /** The user's own account number. Masked to the last 4 digits unless showFullAccount. */
  accountNumber?: string | undefined;
  showFullAccount?: boolean | undefined;
  customerName?: string | undefined;
  trackingNumber?: string | undefined;
  /** When the complaint to the bank was sent (for the CBN letter). */
  complaintSentAt?: number | undefined;
  sample: boolean;
}

export interface Email {
  /** null when no verified address exists, or in sample mode. */
  to: string | null;
  subject: string;
  body: string;
}

/** Remove CR, LF and other control characters; collapse whitespace. For subjects, names, addresses. */
export function oneLine(s: string | undefined): string {
  if (!s) return '';
  let out = '';
  for (const c of s) {
    const code = c.codePointAt(0) as number;
    // C0, DEL, C1 controls, line and paragraph separators all become a space.
    out += code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029 ? ' ' : c;
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** "******1234". Anything that isn't a 10-digit account number is masked the same way. */
export function maskAccount(acct: string | undefined, full = false): string {
  const digits = (acct ?? '').replace(/\D/g, '');
  if (digits.length < 4) return '';
  if (full) return digits;
  return '*'.repeat(Math.max(0, digits.length - 4)) + digits.slice(-4);
}

/** A deliberately strict address check. Only verified contacts reach here, but we check anyway. */
export function isSafeEmail(s: string | null | undefined): s is string {
  return typeof s === 'string' && s.length <= 254 && /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(s);
}

const SAMPLE_BANNER = 'SAMPLE. NOT A REAL COMPLAINT. DO NOT SEND.';

function refLine(c: CaseInput): string {
  if (c.sessionId) return `Session ID: ${groupForDisplay(c.sessionId)}`;
  if (c.reference) return `Reference: ${oneLine(c.reference)}`;
  return 'Reference: not shown on my receipt';
}

function detailLines(c: CaseInput): string[] {
  const lines = [refLine(c), `Date and time: ${formatExact(c.sentAt)}`];
  if (c.amountKobo !== undefined) lines.push(`Amount: ${formatNaira(c.amountKobo)}`);
  const acct = maskAccount(c.accountNumber, c.showFullAccount);
  if (c.side === 'sender') {
    if (acct) lines.push(`From my account: ${acct}`);
    const to = [oneLine(c.counterpartyName), oneLine(c.counterpartyBank)].filter(Boolean).join(', ');
    if (to) lines.push(`To: ${to}`);
  } else {
    if (acct) lines.push(`To my account: ${acct}`);
    const from = [oneLine(c.counterpartyName), oneLine(c.counterpartyBank ?? c.sendingBank)].filter(Boolean).join(', ');
    if (from) lines.push(`From: ${from}`);
  }
  return lines;
}

function ruleCite(r: RuleRef): string {
  const year = r.effective ? ` (${r.effective.slice(0, 4)})` : '';
  return `${r.instrument}${year}, ${r.section}`;
}

/**
 * The complaint to the user's own bank. `now` decides one sentence: the letter says the rule's time
 * "has passed" only once it has, and otherwise names when it ends, so it never states something false.
 */
export function buildComplaint(c: CaseInput, rule: RuleRef, now: number): Email {
  const bank = oneLine(c.complaintBank) || 'my bank';
  const amount = c.amountKobo !== undefined ? ` of ${formatNaira(c.amountKobo)}` : '';
  const idShort = c.sessionId ? ` – session ID ${c.sessionId}` : '';
  const date = formatExact(c.sentAt).replace(/,.*$/, '');
  const subject =
    c.side === 'sender'
      ? `Complaint: failed transfer not reversed${idShort}`
      : `Complaint: incoming transfer not credited${idShort}`;

  const intro =
    c.side === 'sender'
      ? [
          `I am writing to complain about a transfer${amount} from my account on ${date}. My account was debited, but the beneficiary says the money did not arrive, and it has not been reversed to me.`,
        ]
      : [
          `I am writing to complain about an incoming transfer${amount} to my account on ${date}. The sender's receipt shows it was sent, but it has not been credited to my account.`,
        ];

  const due = c.sentAt + (c.side === 'sender' ? REVERSAL_WINDOW : CREDIT_WINDOW);
  const timing = now >= due ? 'That time has passed.' : `That time ends ${formatExact(due)}.`;
  // With the rule's own words, quote them; without, describe it.
  const rulePara = rule.quote
    ? `The CBN's ${ruleCite(rule)}, lists this as an abuse: "${rule.quote.replace(/\.$/, '')}". ${timing}`
    : c.side === 'sender'
      ? `The ${ruleCite(rule)} requires a failed NIP transfer to be reversed to the customer within 24 hours. ${timing}`
      : `The ${ruleCite(rule)} requires an inward NIP transfer to be applied to the beneficiary's account within 4 minutes. ${timing}`;

  const asks =
    c.side === 'sender'
      ? [
          '1. Trace this transfer using the session ID above.',
          '2. Either complete it to the beneficiary or reverse it to my account.',
          '3. Send me a complaint tracking number.',
        ]
      : [
          '1. Confirm whether you received this credit through NIP.',
          '2. If you did, apply it to my account. If you did not, please state that in writing so I can follow up with the sender.',
          '3. Send me a complaint tracking number.',
        ];

  const sign = oneLine(c.customerName);
  const body = [
    ...(c.sample ? [SAMPLE_BANNER, ''] : []),
    `Dear ${bank} Customer Care,`,
    '',
    ...intro,
    '',
    ...detailLines(c),
    '',
    rulePara,
    '',
    'Please:',
    ...asks,
    '',
    'I have attached the transfer receipt.',
    '',
    'Thank you.',
    ...(sign ? [sign] : []),
  ].join('\n');

  const to = c.sample || !isSafeEmail(c.complaintEmail) ? null : c.complaintEmail;
  return { to, subject: oneLine((c.sample ? '[SAMPLE] ' : '') + subject), body };
}

export function buildCbnLetter(c: CaseInput, rule: RuleRef, cbnEmail: string | undefined): Email {
  const bank = oneLine(c.complaintBank) || 'my bank';
  const sentOn = c.complaintSentAt !== undefined ? formatExact(c.complaintSentAt) : 'the date shown in my attached email';
  const tracking = oneLine(c.trackingNumber);
  const what =
    c.side === 'sender'
      ? 'a failed transfer from my account that has not been reversed'
      : 'an incoming transfer that has not been credited to my account';
  const sign = oneLine(c.customerName);
  const body = [
    ...(c.sample ? [SAMPLE_BANNER, ''] : []),
    'Dear Sir/Madam,',
    '',
    `I am escalating a complaint against ${bank} about ${what}.`,
    '',
    ...detailLines(c),
    `Complaint sent to ${bank}: ${sentOn}`,
    `Bank tracking number: ${tracking || 'none given'}`,
    '',
    `I complained to ${bank} first, as the CBN asks. ${
      tracking ? 'It has not been resolved.' : 'I have not received an acknowledgement or tracking number.'
    } The rule that applies is the ${ruleCite(rule)}.`,
    '',
    'I have attached the transfer receipt and my complaint to the bank. Please help me get this resolved.',
    '',
    'Thank you.',
    ...(sign ? [sign] : []),
  ].join('\n');
  const subject = `Escalation: unresolved complaint against ${bank}${c.sessionId ? ` – session ID ${c.sessionId}` : ''}`;
  const to = c.sample || !isSafeEmail(cbnEmail) ? null : cbnEmail;
  return { to, subject: oneLine((c.sample ? '[SAMPLE] ' : '') + subject), body };
}

const enc = (s: string) => encodeURIComponent(s).replace(/%0A/g, '%0D%0A');

/**
 * mailto: URL under MAILTO_LIMIT characters. If the body does not fit, it is cut at a line boundary and a
 * note asks the user to paste the full text (which Copy and Share always carry).
 */
export function buildMailto(email: Email): { url: string; shortened: boolean } {
  const to = email.to && isSafeEmail(email.to) ? email.to : '';
  const head = `mailto:${to}?subject=${enc(oneLine(email.subject))}&body=`;
  const full = head + enc(email.body);
  if (full.length <= MAILTO_LIMIT) return { url: full, shortened: false };
  const note = '\n\n[Shortened to fit an email link. Paste the full text from Debited.]';
  const lines = email.body.split('\n');
  for (let n = lines.length - 1; n > 0; n--) {
    const url = head + enc(lines.slice(0, n).join('\n') + note);
    if (url.length <= MAILTO_LIMIT) return { url, shortened: true };
  }
  return { url: head + enc(note.trim()), shortened: true };
}

/** Plain text for Copy / Share. */
export function emailAsText(e: Email): string {
  return [e.to ? `To: ${e.to}` : 'To: (your bank, through its app or website)', `Subject: ${e.subject}`, '', e.body].join('\n');
}
