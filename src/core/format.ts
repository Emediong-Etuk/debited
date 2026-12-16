/**
 * Plain-English formatting in Lagos time. Pure and independent of the device's time zone:
 * never uses Intl or the local clock.
 */
import { toLagos } from './sessionId';
import { DAY, HOUR, MINUTE, SECOND } from './deadlines';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const p2 = (n: number) => String(n).padStart(2, '0');

function weekday(epochMs: number): string {
  // Lagos wall-clock weekday.
  return DAYS[new Date(epochMs + HOUR).getUTCDay()] as string;
}

/** "Tue 15 Dec, 10:22", adding the year when it differs from `now`'s Lagos year. */
export function formatWhen(epochMs: number, now: number): string {
  const l = toLagos(epochMs);
  const year = toLagos(now).year === l.year ? '' : ` ${l.year}`;
  return `${weekday(epochMs)} ${l.day} ${MONTHS[l.month - 1]}${year}, ${p2(l.hour)}:${p2(l.minute)}`;
}

/** "Tue 15 Dec 2026, 10:22:03 WAT" — the exact second, always with the year. For complaints. */
export function formatExact(epochMs: number): string {
  const l = toLagos(epochMs);
  return `${weekday(epochMs)} ${l.day} ${MONTHS[l.month - 1]} ${l.year}, ${p2(l.hour)}:${p2(l.minute)}:${p2(l.second)} WAT`;
}

/** "15 Dec 2026" */
export function formatDate(epochMs: number): string {
  const l = toLagos(epochMs);
  return `${l.day} ${MONTHS[l.month - 1]} ${l.year}`;
}

/** "10:22" */
export function formatClock(epochMs: number): string {
  const l = toLagos(epochMs);
  return `${p2(l.hour)}:${p2(l.minute)}`;
}

const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Two largest units, rounded down: "2 days 4 hours", "3 hours 12 minutes", "45 seconds". */
export function formatDuration(ms: number): string {
  const t = Math.max(0, Math.floor(Math.abs(ms) / SECOND) * SECOND);
  const d = Math.floor(t / DAY);
  const h = Math.floor((t % DAY) / HOUR);
  const m = Math.floor((t % HOUR) / MINUTE);
  const s = Math.floor((t % MINUTE) / SECOND);
  if (d > 0) return h > 0 ? `${unit(d, 'day')} ${unit(h, 'hour')}` : unit(d, 'day');
  if (h > 0) return m > 0 ? `${unit(h, 'hour')} ${unit(m, 'minute')}` : unit(h, 'hour');
  if (m > 0) return s > 0 ? `${unit(m, 'minute')} ${unit(s, 'second')}` : unit(m, 'minute');
  return unit(s, 'second');
}

/** "₦5,000.00" from kobo. */
export function formatNaira(kobo: number): string {
  const neg = kobo < 0;
  const abs = Math.abs(Math.round(kobo));
  const naira = Math.floor(abs / 100);
  const k = abs % 100;
  const withCommas = String(naira).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}₦${withCommas}.${p2(k)}`;
}

/** Parse "₦5,000", "5000.50" or "N 12,500.00" into kobo, or null. Shorthand like "5k" is rejected. */
export function parseNaira(input: string): number | null {
  const s = input.normalize('NFKC').replace(/^\s*(?:₦|NGN|N)\s*/i, '').replace(/,/g, '').trim();
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}
