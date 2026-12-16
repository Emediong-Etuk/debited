/**
 * Receipt text → candidate session IDs and best-effort fields. Pure (no DOM), so OCR output and
 * pasted text go through the same code.
 *
 * Receipts often carry a second long number (transaction number, reference), so candidates are
 * ranked: labelled "Session" and valid beats valid beats labelled beats the rest.
 */
import { SESSION_ID_LENGTH, normalize, parseSessionId, type InstitutionLookup, type ParseResult } from '../core/sessionId';
import { parseNaira } from '../core/format';
import { redactSensitive, type Redaction } from '../core/sensitive';
import { LAGOS_OFFSET_MS } from '../core/sessionId';

export interface Candidate {
  digits: string;
  /** Text as it appeared (with spaces / line breaks). */
  raw: string;
  labelled: boolean;
  wrapped: boolean;
  result: ParseResult;
  score: number;
}

export interface Extracted {
  candidates: Candidate[];
  best: Candidate | undefined;
  amountKobo: number | undefined;
  /** Printed date/time on the receipt, as an instant (Lagos wall time assumed). */
  printedAt: number | undefined;
  removed: Redaction[];
  /** Text after redaction. Rendered as text only, never HTML. */
  text: string;
}

const MAX_TEXT = 20_000;
const SESSION_LABEL = /session\s*(?:id|identifier|no\.?|number)?|sess(?:ion)?\.?\s*id|nip\s*(?:session|ref)/i;

/** Digit runs that may contain single spaces or hyphens between groups. */
const RUN = /\d(?:[ \u00A0-]?\d)*/g;

/**
 * In two-column receipts the label wraps with the value: "Session 000013 240926201014 016825" then
 * "ID 216699". A continuation line may start with such a label fragment, and nothing longer.
 */
const LABEL_TAIL = /^\s*(?:id|no\.?|number|ref\.?)?\s*[:#]?\s*$/i;
function labelTail(line: string, firstDigitAt: number): boolean {
  return LABEL_TAIL.test(line.slice(0, firstDigitAt));
}

function labelledBefore(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 60), index);
  return SESSION_LABEL.test(before);
}

function scoreOf(c: Omit<Candidate, 'score'>): number {
  const valid = c.result.kind === 'ok' || c.result.kind === 'unknown_code' || c.result.kind === 'test_code';
  return (valid ? 10 : 0) + (c.labelled ? 5 : 0) + (c.result.kind === 'ok' ? 2 : 0) - (c.wrapped ? 1 : 0);
}

export function extractFromText(input: string, now: number, lookup: InstitutionLookup): Extracted {
  const capped = (input ?? '').slice(0, MAX_TEXT).normalize('NFKC');
  const { text, removed } = redactSensitive(capped);
  const seen = new Set<string>();
  const out: Candidate[] = [];
  const push = (raw: string, index: number, wrapped: boolean) => {
    const digits = normalize(raw);
    if (digits.length !== SESSION_ID_LENGTH || seen.has(digits)) return;
    seen.add(digits);
    const c = { digits, raw, labelled: labelledBefore(text, index), wrapped, result: parseSessionId(digits, now, lookup) };
    out.push({ ...c, score: scoreOf(c) });
  };

  // 1. Runs on one line.
  const lines = text.split(/\r\n|\r|\n/);
  let offset = 0;
  const lineOffsets: number[] = [];
  const lineRuns: { start: number; end: number; raw: string; lineEnd: boolean; lineStart: boolean }[][] = [];
  for (const line of lines) {
    lineOffsets.push(offset);
    const runs: { start: number; end: number; raw: string; lineEnd: boolean; lineStart: boolean }[] = [];
    for (const m of line.matchAll(RUN)) {
      const start = m.index ?? 0;
      const raw = m[0];
      runs.push({
        start: offset + start,
        end: offset + start + raw.length,
        raw,
        lineStart: line.slice(0, start).trim() === '',
        lineEnd: line.slice(start + raw.length).trim() === '',
      });
      push(raw, offset + start, false);
    }
    lineRuns.push(runs);
    offset += line.length + 1;
  }

  // 2. Neighbouring runs on one line separated only by whitespace ("090405  230626180003  067844645188").
  for (const runs of lineRuns) {
    for (let a = 0; a < runs.length; a++) {
      let joined = '';
      for (let b = a; b < runs.length; b++) {
        const gap = b > a ? text.slice(runs[b - 1]!.end, runs[b]!.start) : '';
        if (b > a && !/^\s{1,6}$/.test(gap)) break;
        joined += normalize(runs[b]!.raw);
        if (joined.length > SESSION_ID_LENGTH) break;
        if (b > a && joined.length === SESSION_ID_LENGTH) push(text.slice(runs[a]!.start, runs[b]!.end), runs[a]!.start, false);
      }
    }
  }

  // 3. Groups that end one line joined with groups that start the following lines (IDs wrap on narrow
  // receipts, sometimes in spaced groups). Blank lines in between are skipped: OCR often puts one there.
  type Run = (typeof lineRuns)[number][number];
  const wsBetween = (x: Run, y: Run) => /^\s{1,6}$/.test(text.slice(x.end, y.start));
  const nonEmpty = lineRuns.map((runs, i) => ({ runs, i })).filter((l) => l.runs.length > 0 || lines[l.i]!.trim() !== '');
  for (let k = 0; k + 1 < nonEmpty.length; k++) {
    const runs = nonEmpty[k]!.runs;
    const last = runs.at(-1);
    if (!last || !last.lineEnd) continue;
    // every suffix of whitespace-separated groups that reaches the end of the line
    for (let a = runs.length - 1; a >= 0; a--) {
      if (a < runs.length - 1 && !wsBetween(runs[a]!, runs[a + 1]!)) break;
      let joined = runs.slice(a).map((r) => normalize(r.raw)).join('');
      let raw = text.slice(runs[a]!.start, last.end);
      if (joined.length >= SESSION_ID_LENGTH) continue;
      for (let j = k + 1; j < Math.min(nonEmpty.length, k + 4); j++) {
        const next = nonEmpty[j]!.runs;
        if (!next[0] || !(next[0].lineStart || labelTail(lines[nonEmpty[j]!.i]!, next[0].start - lineOffsets[nonEmpty[j]!.i]!))) break;
        let b = 0;
        let added = '';
        for (; b < next.length; b++) {
          if (b > 0 && !wsBetween(next[b - 1]!, next[b]!)) break;
          added += normalize(next[b]!.raw);
          if ((joined + added).length === SESSION_ID_LENGTH) push(raw + '\n' + text.slice(next[0].start, next[b]!.end), runs[a]!.start, true);
          if ((joined + added).length >= SESSION_ID_LENGTH) break;
        }
        joined += added;
        raw += '\n' + text.slice(next[0].start, next[Math.min(b, next.length - 1)]!.end);
        if (joined.length >= SESSION_ID_LENGTH || b < next.length - 1 || !next.at(-1)!.lineEnd) break;
      }
    }
  }

  out.sort((a, b) => b.score - a.score);
  return {
    candidates: out,
    best: out[0],
    amountKobo: findAmount(text),
    printedAt: findPrintedTime(text),
    removed,
    text,
  };
}

/** "Amount: ₦5,000.00", "NGN 5,000", "₦5,000.00" — the labelled one first, else the first ₦ figure. */
export function findAmount(text: string): number | undefined {
  const labelled = /\bamount\b[^\d₦\n]{0,20}((?:₦|NGN|N)?\s?[\d,]+(?:\.\d{1,2})?)/i.exec(text);
  const naira = /(?:₦|NGN)\s?([\d,]+(?:\.\d{1,2})?)/.exec(text);
  const raw = labelled?.[1] ?? naira?.[1];
  if (!raw) return undefined;
  const k = parseNaira(raw);
  return k === null || k === 0 ? undefined : k;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function lagosInstant(y: number, mo: number, d: number, h: number, mi: number, s: number): number | undefined {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return undefined;
  const t = Date.UTC(y, mo - 1, d, h, mi, s);
  const c = new Date(t);
  if (c.getUTCDate() !== d) return undefined;
  return t - LAGOS_OFFSET_MS;
}

function to24(h: number, ampm: string | undefined): number {
  if (!ampm) return h;
  const pm = /p/i.test(ampm);
  if (h === 12) return pm ? 12 : 0;
  return pm ? h + 12 : h;
}

/**
 * Printed date and time, assumed Lagos time. Handles:
 *  "15 Dec 2026, 10:22:03", "Dec 15th, 2026 10:22 AM", "2026-12-15 10:22:03", "15/12/2026 10:22 PM".
 * dd/mm/yyyy is read day-first (Nigerian convention).
 */
export function findPrintedTime(text: string): number | undefined {
  const time = String.raw`(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?[Mm]\.?)?`;
  const tries: [RegExp, (m: RegExpExecArray) => number | undefined][] = [
    [
      new RegExp(String.raw`(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})[,\s|at-]*` + time),
      (m) => lagosInstant(+m[3]!, MONTHS[m[2]!.slice(0, 3).toLowerCase()] ?? 0, +m[1]!, to24(+m[4]!, m[7]), +m[5]!, +(m[6] ?? 0)),
    ],
    [
      new RegExp(String.raw`([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})[,\s|at-]*` + time),
      (m) => lagosInstant(+m[3]!, MONTHS[m[1]!.slice(0, 3).toLowerCase()] ?? 0, +m[2]!, to24(+m[4]!, m[7]), +m[5]!, +(m[6] ?? 0)),
    ],
    [
      new RegExp(String.raw`(\d{4})-(\d{2})-(\d{2})[T\s,]+` + time),
      (m) => lagosInstant(+m[1]!, +m[2]!, +m[3]!, to24(+m[4]!, m[7]), +m[5]!, +(m[6] ?? 0)),
    ],
    [
      new RegExp(String.raw`(\d{1,2})/(\d{1,2})/(\d{4})[,\s|at-]*` + time),
      (m) => lagosInstant(+m[3]!, +m[2]!, +m[1]!, to24(+m[4]!, m[7]), +m[5]!, +(m[6] ?? 0)),
    ],
  ];
  for (const [re, f] of tries) {
    const m = re.exec(text);
    if (m) {
      const t = f(m);
      if (t !== undefined) return t;
    }
  }
  return undefined;
}
