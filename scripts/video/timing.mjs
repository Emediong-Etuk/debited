// Word timings for one narration line. Lines with real audio carry the start of each word as the
// voice engine reported it; lines without audio yet get an estimate (2.6 words a second, spread by
// word length) so the recording and captions can be laid out before the audio exists.
import { readFileSync } from 'node:fs';

export const LEAD = 0.35; // seconds of picture before the voice starts
export const TAIL = 0.75; // seconds after the voice ends before the next line

export function loadNarration(path = 'docs/video/narration.json') {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function timing(seg) {
  const words = seg.text.split(' ');
  if (seg.starts) return { words, starts: seg.starts, duration: seg.duration, estimated: false };
  const duration = Math.max(1.5, words.length / 2.6);
  const weights = words.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  const starts = weights.map((w) => {
    const s = t;
    t += (w / total) * duration;
    return Math.round(s * 100) / 100;
  });
  return { words, starts, duration: Math.round(duration * 100) / 100, estimated: true };
}

/** Seconds from the line's audio start to the first word that begins with `prefix`. */
export function wordAt(seg, prefix, nth = 0) {
  const { words, starts } = timing(seg);
  let seen = 0;
  for (let i = 0; i < words.length; i++) {
    if (words[i].replace(/[^\w'-]/g, '').toLowerCase().startsWith(prefix.toLowerCase())) {
      if (seen++ === nth) return starts[i];
    }
  }
  throw new Error(`no word "${prefix}" in ${seg.id}`);
}
