/**
 * NIP session ID: 30 digits.
 *
 *   090405 230626180003 067844645188
 *   │      │            └ 12-digit serial
 *   │      └ yyMMddHHmmss, Lagos time (UTC+1, no DST)
 *   └ 6-digit NIP code of the institution that sent it
 *
 * Pure: no clock, no DOM, no network. `now` is always passed in. Never throws.
 */

export const SESSION_ID_LENGTH = 30;
export const TEST_CODE = '999999';
/** Lagos is UTC+1 all year. */
export const LAGOS_OFFSET_MS = 60 * 60 * 1000;
/** How far ahead of `now` a timestamp may be before we call it "in the future". */
export const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
/** NIP session IDs in this format are not expected before 2011. */
export const EARLIEST_YEAR = 2011;
/** Anything longer than this is not worth normalising: it cannot be one ID. */
const MAX_INPUT = 400;

export interface InstitutionRef {
  code: string;
  name: string;
}

export interface LagosParts {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface Decoded {
  id: string;
  code: string;
  stamp: string;
  serial: string;
  lagos: LagosParts;
  /** Epoch milliseconds (UTC instant). */
  sentAt: number;
}

export type ParseResult =
  | { kind: 'empty' }
  | { kind: 'not_numeric'; normalized: string }
  | { kind: 'wrong_length'; normalized: string; length: number }
  | { kind: 'bad_date'; normalized: string; code: string; stamp: string; serial: string }
  | ({ kind: 'too_old' } & Decoded)
  | ({ kind: 'in_future' } & Decoded)
  | ({ kind: 'test_code' } & Decoded)
  | ({ kind: 'unknown_code' } & Decoded)
  | ({ kind: 'ok'; institution: InstitutionRef } & Decoded);

export type ParseKind = ParseResult['kind'];

/** Every result kind that carries a usable decoded time. */
export function hasTime(r: ParseResult): r is Extract<ParseResult, Decoded> {
  return r.kind === 'ok' || r.kind === 'unknown_code' || r.kind === 'test_code' || r.kind === 'too_old' || r.kind === 'in_future';
}

// Whitespace of any kind, plus every dash-like character people paste.
/** Code points treated as separators, besides ASCII whitespace, hyphen, underscore and dot. */
const SEPARATOR_CODE_POINTS: readonly (number | readonly [number, number])[] = [
  0x00a0, // no-break space
  [0x2000, 0x200b], // en quad .. zero-width space
  0x2028, // line separator
  0x2029, // paragraph separator
  0x202f, // narrow no-break space
  0x205f, // medium mathematical space
  0x3000, // ideographic space
  0xfeff, // byte order mark
  [0x2010, 0x2015], // hyphen .. horizontal bar (includes en and em dash)
  0x2212, // minus sign
  0xfe58, // small em dash
  0xfe63, // small hyphen-minus
  0xff0d, // full-width hyphen-minus
];
const ch = (n: number) => String.fromCodePoint(n);
const SEPARATORS = new RegExp(
  '[\\s\\-_.' +
    SEPARATOR_CODE_POINTS.map((c) => (typeof c === 'number' ? ch(c) : ch(c[0]) + "-" + ch(c[1]))).join('') +
    ']',
  'gu',
);

/** NFKC (turns full-width digits into ASCII), then drop spaces, hyphens, line breaks, dots, underscores. */
export function normalize(input: string): string {
  const capped = input.length > MAX_INPUT ? input.slice(0, MAX_INPUT) : input;
  return capped.normalize('NFKC').replace(SEPARATORS, '');
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');

/** Split 30 digits into the three groups. Caller guarantees length. */
export function split(id: string): { code: string; stamp: string; serial: string } {
  return { code: id.slice(0, 6), stamp: id.slice(6, 18), serial: id.slice(18, 30) };
}

/** Read yyMMddHHmmss as Lagos wall time. Returns null for impossible dates (month 13, 30 Feb, hour 24…). */
export function readStamp(stamp: string): { lagos: LagosParts; sentAt: number } | null {
  if (!/^\d{12}$/.test(stamp)) return null;
  const n = (i: number) => Number(stamp.slice(i, i + 2));
  const lagos: LagosParts = {
    year: 2000 + n(0),
    month: n(2),
    day: n(4),
    hour: n(6),
    minute: n(8),
    second: n(10),
  };
  if (lagos.month < 1 || lagos.month > 12) return null;
  if (lagos.day < 1 || lagos.hour > 23 || lagos.minute > 59 || lagos.second > 59) return null;
  const wall = Date.UTC(lagos.year, lagos.month - 1, lagos.day, lagos.hour, lagos.minute, lagos.second);
  const check = new Date(wall);
  if (check.getUTCMonth() !== lagos.month - 1 || check.getUTCDate() !== lagos.day) return null;
  return { lagos, sentAt: wall - LAGOS_OFFSET_MS };
}

/** Lagos wall-clock parts of an instant. */
export function toLagos(epochMs: number): LagosParts {
  const d = new Date(epochMs + LAGOS_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/** Inverse of parse, for tests and sample mode. Year must be 2000–2099. */
export function buildSessionId(code: string, lagos: LagosParts, serial: string): string {
  return (
    code +
    pad(lagos.year % 100, 2) +
    pad(lagos.month, 2) +
    pad(lagos.day, 2) +
    pad(lagos.hour, 2) +
    pad(lagos.minute, 2) +
    pad(lagos.second, 2) +
    serial
  );
}

export type InstitutionLookup = (code: string) => InstitutionRef | undefined;

/**
 * Parse anything a user might paste. Always the current 6-digit reading of the code: the old
 * 3-digit-sender + 3-digit-receiver reading collides (100033 is PalmPay, not bank 100 → bank 033).
 */
export function parseSessionId(input: string, now: number, lookup: InstitutionLookup): ParseResult {
  if (typeof input !== 'string') return { kind: 'empty' };
  const normalized = normalize(input);
  if (normalized.length === 0) return { kind: 'empty' };
  if (!/^\d+$/.test(normalized)) return { kind: 'not_numeric', normalized };
  if (normalized.length !== SESSION_ID_LENGTH) {
    return { kind: 'wrong_length', normalized, length: normalized.length };
  }
  const { code, stamp, serial } = split(normalized);
  const time = readStamp(stamp);
  if (!time) return { kind: 'bad_date', normalized, code, stamp, serial };

  const decoded: Decoded = { id: normalized, code, stamp, serial, lagos: time.lagos, sentAt: time.sentAt };
  if (time.lagos.year < EARLIEST_YEAR) return { kind: 'too_old', ...decoded };
  if (time.sentAt > now + FUTURE_TOLERANCE_MS) return { kind: 'in_future', ...decoded };
  if (code === TEST_CODE) return { kind: 'test_code', ...decoded };
  const institution = lookup(code);
  if (!institution) return { kind: 'unknown_code', ...decoded };
  return { kind: 'ok', institution: { code: institution.code, name: institution.name }, ...decoded };
}

/** "090405 230626180003 067844645188" for display and screen readers. */
export function groupForDisplay(id: string): string {
  if (id.length !== SESSION_ID_LENGTH) return id;
  const { code, stamp, serial } = split(id);
  return `${code} ${stamp} ${serial}`;
}
