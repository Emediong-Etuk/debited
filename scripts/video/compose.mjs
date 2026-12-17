// Turns a recording from record.mjs into the finished 1080×1920 video: header, the app,
// burned-in captions, the narration and an end card. Also writes an .srt for platforms that take one.
//
//   node scripts/video/compose.mjs <rec-dir> <audio-dir> <fonts-dir> <out.mp4>
//
// <audio-dir> holds <line-id>.mp3 files (d1.mp3, o2.mp3, …). Lines without a file are silent, and
// their captions use estimated timings, which is only good for a preview.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadNarration, timing, LEAD, TAIL } from './timing.mjs';

const [recDir, audioDir, fontsDir, out] = process.argv.slice(2).map((p) => resolve(p));
const tl = JSON.parse(readFileSync(join(recDir, 'timeline.json'), 'utf8'));
const lines = loadNarration()[tl.which];
const T0 = tl.frames[0].t;
const REC = tl.end - T0; // seconds of app footage
const CARD = tl.which === 'demo' ? 6 : 5; // end card
const TOTAL = REC + CARD;
const rel = (t) => t - T0;

// ---- captions: chunks of whole words, ending at sentence breaks, about 34 characters each ----
const SPOKEN = [
  [['debited', 'dot', 'pages', 'dot', 'dev.'], 'debited.pages.dev'],
  [['twenty-four'], '24'],
  [['thirty-digit'], '30-digit'],
];
function tokens(seg) {
  const { words, starts } = timing(seg);
  const out = [];
  for (let i = 0; i < words.length; ) {
    const hit = SPOKEN.find(([seq]) => seq.every((w, k) => (words[i + k] ?? '').toLowerCase() === w));
    if (hit) {
      out.push({ w: hit[1], s: starts[i] });
      i += hit[0].length;
    } else {
      out.push({ w: words[i], s: starts[i] });
      i++;
    }
  }
  return out;
}
const chunks = [];
const WEAK = new Set(['a', 'an', 'the', 'to', 'in', 'of', 'and', 'or', 'so', 'it', 'is', 'your', 'with', 'on', 'at']);
// Split one sentence into pieces of at most two caption lines (about 54 characters), breaking
// after a comma or before a joining word where possible, never after a weak word.
const BEFORE = new Set(['with', 'in', 'so', 'or', 'and', 'to', 'on', 'at', 'for', 'from', 'but', 'then', 'word']);
const text = (ts) => ts.map((t) => t.w).join(' ');
function pieces(toks) {
  if (text(toks).length <= 54 || toks.length < 4) return [toks];
  const half = text(toks).length / 2;
  let best = -1, bestCost = Infinity;
  for (let i = 2; i <= toks.length - 2; i++) {
    const w = toks[i - 1].w;
    let cost = Math.abs(text(toks.slice(0, i)).length - half);
    if (/,$/.test(w)) cost -= 25;
    if (BEFORE.has(toks[i].w.toLowerCase())) cost -= 12;
    if (WEAK.has(w.toLowerCase())) cost += 30;
    if (cost < bestCost) [best, bestCost] = [i, cost];
  }
  return [...pieces(toks.slice(0, best)), ...pieces(toks.slice(best))];
}
for (const m of tl.marks) {
  const seg = lines.find((l) => l.id === m.id);
  const { duration } = timing(seg);
  const v = rel(m.t) + LEAD;
  const toks = tokens(seg);
  const sentences = [];
  let cur = [];
  toks.forEach((t) => {
    cur.push(t);
    if (/[.?!]$/.test(t.w)) {
      sentences.push(cur);
      cur = [];
    }
  });
  if (cur.length) sentences.push(cur);
  const all = sentences.flatMap(pieces);
  all.forEach((p, i) => {
    const next = all[i + 1];
    chunks.push({ start: v + p[0].s, end: next ? v + next[0].s : v + duration + Math.min(TAIL, 0.5), text: p.map((t) => t.w).join(' ') });
  });
}
// No gaps that flash: a chunk lasts until the next one starts if that is within 0.6 s.
chunks.forEach((c, i) => {
  const n = chunks[i + 1];
  if (n && n.start - c.end < 0.6) c.end = n.start;
});

// ---- ASS subtitles: header, chapter labels, captions, badges, end card ----
const ts = (s) => {
  s = Math.max(0, s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${sec.toFixed(2).padStart(5, '0')}`;
};
const esc = (t) => t.replace(/[{}]/g, '').replace(/\n/g, '\\N');
const ass = [
  '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Title,Schibsted Grotesk ExtraBold,72,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,56,56,0,1',
  'Style: Small,Schibsted Grotesk,32,&H00FFD1C9,&H00FFD1C9,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,9,56,56,0,1',
  'Style: Chapter,Schibsted Grotesk ExtraBold,60,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,56,56,0,1',
  'Style: Caption,Schibsted Grotesk,56,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,60,60,0,1',
  'Style: Badge,Schibsted Grotesk,34,&H00FFFFFF,&H00FFFFFF,&H003D26D7,&H003D26D7,-1,0,0,0,100,100,1,0,3,10,0,9,56,56,0,1',
  'Style: Card,Schibsted Grotesk,48,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,80,80,0,1',
  '',
  '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
];
const ev = (start, end, style, text) => ass.push(`Dialogue: 0,${ts(start)},${ts(end)},${style},,0,0,0,,${text}`);
ev(0, REC, 'Small', '{\\an7\\pos(58,34)}DEBITED  ·  debited.pages.dev');
tl.marks.forEach((m, i) => {
  const seg = lines.find((l) => l.id === m.id);
  const end = i + 1 < tl.marks.length ? rel(tl.marks[i + 1].t) : REC;
  ev(rel(m.t), end, 'Chapter', `{\\pos(56,84)}${esc(seg.chapter)}`);
});
for (const c of chunks) ev(c.start, c.end, 'Caption', `{\\pos(540,1780)}${esc(c.text)}`);
const offline = tl.events.find((e) => e.type === 'offline');
if (offline) ev(rel(offline.t), REC, 'Badge', '{\\pos(1024,36)}NETWORK OFF');

const card = (y, size, text, colour = '&H00FFFFFF', bold = 0) =>
  ev(REC, TOTAL, 'Card', `{\\pos(540,${y})\\fs${size}\\b${bold}\\c${colour}\\fad(300,0)}${text}`);
card(640, 120, '{\\fnSchibsted Grotesk ExtraBold}Debited', '&H00FFFFFF');
card(790, 64, 'debited.pages.dev', '&H00FFFFFF', 1);
card(880, 40, 'github.com/Emediong-Etuk/debited', '&H00FFD1C9');
card(990, 52, '#zurahack   @zura_hack', '&H00C9B8F6', 1);
const small =
  tl.which === 'demo'
    ? 'A screen recording of the real app (commit {COMMIT}),\\Nusing Monnify\'s public test ID and a typed PIN.\\NAI voiceover (ElevenLabs). Independent tool. Not affiliated\\Nwith any bank, NIBSS or the CBN. Not legal advice.'
    : 'Network switched off in a test browser (Playwright).\\NThe receipt is synthetic and marked SAMPLE.\\NThe same check runs on every push: tests/e2e/offline.spec.ts\\NAI voiceover (ElevenLabs). Not legal advice.';
const commit = (() => {
  try {
    return JSON.parse(readFileSync('dist/build-info.json', 'utf8')).commit.slice(0, 7);
  } catch {
    return 'unknown';
  }
})();
card(1420, 32, small.replace('{COMMIT}', commit), '&H00FFD1C9');
const assPath = out.replace(/\.mp4$/, '.ass');
writeFileSync(assPath, ass.join('\n') + '\n');

// ---- SRT ----
const srtTs = (s) => ts(s).replace(/^(\d):/, '0$1:').replace('.', ',') + '0';
writeFileSync(
  out.replace(/\.mp4$/, '.srt'),
  chunks.map((c, i) => `${i + 1}\n${srtTs(c.start)} --> ${srtTs(c.end)}\n${c.text}\n`).join('\n'),
);

// ---- frames to a constant-rate video, via the concat demuxer ----
const list = [];
tl.frames.forEach((f, i) => {
  const next = i + 1 < tl.frames.length ? tl.frames[i + 1].t : tl.end;
  list.push(`file '${join(recDir, 'frames', f.name)}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
});
list.push(`file '${join(recDir, 'frames', tl.frames.at(-1).name)}'`);
const listPath = join(recDir, 'frames.txt');
writeFileSync(listPath, list.join('\n') + '\n');

const args = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listPath];
const audio = [];
for (const m of tl.marks) {
  const f = join(audioDir, `${m.id}.mp3`);
  if (existsSync(f)) {
    args.push('-i', f);
    audio.push({ idx: audio.length + 1, delay: Math.round((rel(m.t) + LEAD) * 1000) });
  }
}
const receipt = tl.events.find((e) => e.type === 'receipt');
let receiptIdx = -1;
if (receipt) {
  args.push('-loop', '1', '-t', String(TOTAL), '-i', resolve('tests/fixtures/receipt-sample.png'));
  receiptIdx = audio.length + 1;
}
const f = [];
f.push(`color=c=0x1c2b80:s=1080x1920:r=30:d=${TOTAL.toFixed(3)}[bg]`);
f.push('[0:v]fps=30,scale=1080:1440:flags=lanczos,setsar=1,format=yuv420p[app]');
f.push(`[bg][app]overlay=0:200:eof_action=pass:enable='lte(t,${REC.toFixed(3)})'[v1]`);
let vlast = 'v1';
if (receiptIdx > 0) {
  // The receipt being dropped: shown over the drop zone until the digits appear.
  const decoded = tl.events.find((e) => e.type === 'decoded');
  const a = rel(receipt.t), b = decoded ? rel(decoded.t) + 0.15 : a + 2.5;
  f.push(`[${receiptIdx}:v]scale=600:-1,pad=iw+16:ih+16:8:8:color=0xe5486f,format=yuva420p,fade=in:st=${a.toFixed(2)}:d=0.25:alpha=1[rc]`);
  f.push(`[v1][rc]overlay=(W-w)/2:430:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})'[v2]`);
  vlast = 'v2';
}
const fontsEsc = fontsDir.replace(/:/g, '\\:');
f.push(`[${vlast}]ass='${assPath}':fontsdir='${fontsEsc}',fade=t=in:st=0:d=0.4,fade=t=out:st=${(TOTAL - 0.5).toFixed(2)}:d=0.5[v]`);
if (audio.length) {
  audio.forEach((a) => f.push(`[${a.idx}:a]aresample=48000,adelay=${a.delay}|${a.delay}[a${a.idx}]`));
  f.push(`${audio.map((a) => `[a${a.idx}]`).join('')}amix=inputs=${audio.length}:normalize=0:duration=longest,apad,atrim=0:${TOTAL.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`);
} else {
  f.push(`anullsrc=r=48000:cl=stereo,atrim=0:${TOTAL.toFixed(3)}[a]`);
}
args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]', '-t', TOTAL.toFixed(3));
args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', '30');
args.push('-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', out);
execFileSync('ffmpeg', args, { stdio: 'inherit' });

const missing = tl.marks.filter((m) => !existsSync(join(audioDir, `${m.id}.mp3`))).map((m) => m.id);
console.log(`${out}: ${TOTAL.toFixed(1)} s, ${chunks.length} captions${missing.length ? `, NO AUDIO YET for ${missing.join(', ')}` : ''}`);
