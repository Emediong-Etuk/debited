import { useEffect, useRef, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { hasTime, type ParseResult } from '../core/sessionId';
import { formatExact } from '../core/format';

interface Props {
  digits: string;
  /** What the reader produced before any edit; changed digits are marked. */
  readDigits?: string | undefined;
  /** Indexes where two OCR passes disagreed. */
  doubt?: ReadonlySet<number> | undefined;
  result: ParseResult;
  onChange: (digits: string) => void;
}

const GROUPS = [
  { start: 0, len: 6, name: 'Sending institution code' },
  { start: 6, len: 12, name: 'Date and time' },
  { start: 18, len: 12, name: 'Serial number' },
] as const;

export function labelFor(i: number, r: ParseResult): string {
  if (i === 0) {
    if (r.kind === 'ok') return r.institution.name;
    if (r.kind === 'test_code') return 'NIP test code';
    if (r.kind === 'unknown_code') return 'Code not on our list';
    return 'Bank';
  }
  if (i === 1) return hasTime(r) ? formatExact(r.sentAt) : r.kind === 'bad_date' ? 'Not a real date' : 'Date and time';
  return 'Serial';
}

export function DigitSplit({ digits, readDigits, doubt, result, onChange }: Props) {
  const reduce = useReducedMotion() ?? false;
  const [split, setSplit] = useState(reduce);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setSplit(true), 380);
    return () => clearTimeout(t);
  }, [reduce]);

  useEffect(() => {
    if (editing !== null) inputRef.current?.focus();
  }, [editing]);

  const padded = digits.padEnd(30, ' ').slice(0, 30);

  const commit = (gi: number) => {
    const g = GROUPS[gi]!;
    const clean = draft.replace(/\D/g, '').slice(0, g.len);
    const next = padded.slice(0, g.start) + clean.padEnd(g.len, ' ') + padded.slice(g.start + g.len);
    setEditing(null);
    onChange(next.replace(/ /g, ''));
  };

  return (
    <LayoutGroup>
      <div className="digits" data-split={split} role="group" aria-label="Session ID digits. Tap a group to edit it.">
        {GROUPS.map((g, gi) => {
          const part = padded.slice(g.start, g.start + g.len);
          return (
            <motion.div
              className="group"
              key={gi}
              layout={!reduce}
              transition={{ type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }}
            >
              {editing === gi ? (
                <input
                  ref={inputRef}
                  className="group-edit"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={`${g.name}, ${g.len} digits`}
                  value={draft}
                  maxLength={g.len + 4}
                  size={g.len}
                  style={{ width: `calc(${g.len}ch + 14px)` }}
                  onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, '').slice(0, g.len))}
                  onBlur={() => commit(gi)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit(gi);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="group-btn"
                  aria-label={`${part.trim()} (${g.name}: ${part.trim().split('').join(' ')}). Edit`}
                  onClick={() => {
                    setDraft(part.trim());
                    setEditing(gi);
                  }}
                >
                  <span className="group-digits" aria-hidden="true">
                    {part.split('').map((ch, k) => {
                      const idx = g.start + k;
                      const changed = readDigits !== undefined && readDigits[idx] !== undefined && readDigits[idx] !== ch;
                      const unsure = doubt?.has(idx) ?? false;
                      return (
                        <span key={k} className={`d${changed ? ' changed' : unsure ? ' doubt' : ''}`}>
                          {ch === ' ' ? '·' : ch}
                        </span>
                      );
                    })}
                  </span>
                </button>
              )}
              <motion.span
                className="group-label"
                aria-hidden="true"
                initial={reduce ? false : { clipPath: 'inset(0 100% 0 0)', opacity: 0 }}
                animate={split ? { clipPath: 'inset(0 0% 0 0)', opacity: 1 } : { clipPath: 'inset(0 100% 0 0)', opacity: 0 }}
                transition={{ duration: reduce ? 0 : 0.42, delay: reduce ? 0 : 0.28 + gi * 0.16, ease: [0.2, 0.7, 0.2, 1] }}
              >
                {labelFor(gi, result)}
              </motion.span>
            </motion.div>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
