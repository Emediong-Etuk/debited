/**
 * .ics calendar file with the 3-day and 14-day marks, so reminders work with no account. Pure.
 * RFC 5545: CRLF line endings, lines folded at 75 octets, TEXT values escaped.
 */
import { ACK_WINDOW, RESOLVE_WINDOW } from './deadlines';

export interface IcsEvent {
  uid: string;
  at: number;
  title: string;
  description: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export function icsDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
}

export function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Fold to 75 octets per line without splitting a UTF-8 character. */
export function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) {
      out.push(cur);
      cur = ' ';
      curBytes = 1;
      limit = 75;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}

export function buildIcs(events: IcsEvent[], now: number): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Debited//Complaint reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid.replace(/[^A-Za-z0-9@._-]/g, '')}`,
      `DTSTAMP:${icsDate(now)}`,
      `DTSTART:${icsDate(e.at)}`,
      'DURATION:PT15M',
      `SUMMARY:${escapeText(e.title)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0M',
      `DESCRIPTION:${escapeText(e.title)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** The two follow-up marks after a complaint sent at `complaintSentAt`. */
export function complaintReminders(caseId: string, bank: string, complaintSentAt: number): IcsEvent[] {
  const safeBank = bank.replace(/[\r\n]+/g, ' ').slice(0, 80);
  return [
    {
      uid: `${caseId}-ack@debited`,
      at: complaintSentAt + ACK_WINDOW,
      title: `Debited: has ${safeBank} acknowledged your complaint?`,
      description: `3 days since you complained. If ${safeBank} has given you no tracking number, open Debited: the CBN letter is now unlocked.`,
    },
    {
      uid: `${caseId}-escalate@debited`,
      at: complaintSentAt + RESOLVE_WINDOW,
      title: `Debited: is your ${safeBank} complaint resolved?`,
      description: `14 days since you complained. If it is not resolved, open Debited to write to the CBN.`,
    },
  ];
}
