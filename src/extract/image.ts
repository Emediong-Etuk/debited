/**
 * Image → session ID, entirely on the device.
 *
 * Pass 1 reads the whole receipt. The line that holds the chosen ID is cropped (that crop is the strip
 * shown above the digits). Pass 2 reads only that crop at 3× scale, digits only. Any index where the
 * two passes disagree is marked for the user to check. OCR is good enough to use and never good
 * enough to trust silently: the user confirms every digit before a complaint exists.
 */
import { createWorker, OEM, PSM, type Worker, type Line, type Word, type Bbox } from 'tesseract.js';
import { extractFromText, type Extracted } from './text';
import { lookupInstitution } from '../data/institutions';
import { normalize, SESSION_ID_LENGTH } from '../core/sessionId';

const BASE = `${import.meta.env.BASE_URL}ocr/`;
export const OCR_DOWNLOAD_MB = 6;
/** Decompression-bomb guard. A phone screenshot is ~3 MP; a 48 MP photo is the most we accept. */
export const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 2400;
const PASS_TIMEOUT_MS = 45_000;

export interface ImageRead {
  extracted: Extracted;
  strip?: string | undefined;
  doubt?: ReadonlySet<number> | undefined;
  fallbackDigits?: string | undefined;
  /** The second, digits-only pass could not confirm the reading. */
  unconfirmed?: boolean | undefined;
  /** Raw digits from the second pass, for the benchmark. */
  secondPass?: string | undefined;
}

let workerPromise: Promise<Worker> | null = null;

function getWorker(progress: (m: string) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${BASE}worker.min.js`,
      corePath: BASE,
      langPath: BASE,
      workerBlobURL: false,
      cacheMethod: 'none',
      gzip: true,
      logger: (m) => {
        if (m.status === 'loading language traineddata' || m.status === 'loading tesseract core') {
          progress(`First time only: downloading the reader… ${Math.round((m.progress ?? 0) * 100)}%`);
        }
      },
      errorHandler: () => undefined,
    }).catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

async function reset() {
  const w = workerPromise;
  workerPromise = null;
  if (w) (await w.catch(() => null))?.terminate().catch(() => undefined);
}

/** True when the OCR files are already in the offline cache. */
export async function ocrReady(): Promise<boolean> {
  if (!('caches' in self)) return false;
  try {
    return !!(await caches.match(`${BASE}eng.traineddata.gz`));
  } catch {
    return false;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      reset();
      reject(new Error('Reading took too long. Try a closer screenshot of the receipt.'));
    }, ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Width and height from the file header, before decoding. Null if the header can't be read. */
export function headerSize(b: Uint8Array): { w: number; h: number } | null {
  const u16be = (i: number) => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
  const u16le = (i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);
  const u32be = (i: number) => ((b[i] ?? 0) * 2 ** 24) + (((b[i + 1] ?? 0) << 16) | ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0));
  const i32le = (i: number) => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) | ((b[i + 2] ?? 0) << 16) | ((b[i + 3] ?? 0) << 24);
  // PNG: IHDR at 16
  if (b[0] === 0x89 && b[1] === 0x50) return { w: u32be(16), h: u32be(20) };
  // GIF
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { w: u16le(6), h: u16le(8) };
  // BMP
  if (b[0] === 0x42 && b[1] === 0x4d) return { w: Math.abs(i32le(18)), h: Math.abs(i32le(22)) };
  // WebP
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const chunk = String.fromCharCode(b[12] ?? 0, b[13] ?? 0, b[14] ?? 0, b[15] ?? 0);
    if (chunk === 'VP8X') return { w: 1 + ((b[24] ?? 0) | ((b[25] ?? 0) << 8) | ((b[26] ?? 0) << 16)), h: 1 + ((b[27] ?? 0) | ((b[28] ?? 0) << 8) | ((b[29] ?? 0) << 16)) };
    if (chunk === 'VP8 ') return { w: u16le(26) & 0x3fff, h: u16le(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = (b[21] ?? 0) | ((b[22] ?? 0) << 8) | ((b[23] ?? 0) << 16) | ((b[24] ?? 0) << 24);
      return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  // JPEG: walk segments to the first SOFn
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1] ?? 0;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: u16be(i + 5), w: u16be(i + 7) };
      }
      i += 2 + u16be(i + 2);
    }
    return null;
  }
  return null;
}

type Canvas = HTMLCanvasElement;

function canvas(w: number, h: number): Canvas {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Greyscale, stretch contrast, and invert dark-mode receipts so text is dark on light. */
function prepare(src: CanvasImageSource, w: number, h: number): Canvas {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = canvas(w * scale, h * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot read images. Paste the text or enter the details yourself.');
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let sum = 0;
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const y = (0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0)) | 0;
    d[i] = y;
    sum += y;
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  const mean = sum / (d.length / 4);
  const invert = mean < 110;
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    let y = (((d[i] ?? 0) - lo) * 255) / span;
    if (invert) y = 255 - y;
    d[i] = d[i + 1] = d[i + 2] = y;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function lines(page: { blocks: { paragraphs: { lines: Line[] }[] }[] | null }): Line[] {
  return (page.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));
}

/** Per line, the words that carry the chosen ID: digit-bearing words on lines whose digits appear in it. Top to bottom. */
export function idLines(all: Line[], id: string): Word[][] {
  const out: Word[][] = [];
  for (const line of all) {
    const words = line.words.filter((w) => (w.text.match(/\d/g)?.length ?? 0) >= 3);
    const digits = words.map((w) => w.text.replace(/\D/g, '')).join('');
    const wrapEnd = digits.length >= 3 && (id.endsWith(digits) || id.startsWith(digits));
    if (wrapEnd || (digits.length >= 6 && (id.includes(digits) || digits.includes(id) || overlap(id, digits) >= 10))) out.push(words);
  }
  return out.sort((a, b) => (a[0]?.bbox.y0 ?? 0) - (b[0]?.bbox.y0 ?? 0)).slice(0, 3);
}

function overlap(a: string, b: string): number {
  // longest common substring length (small strings: fine)
  let best = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      let k = 0;
      while (a[i + k] !== undefined && a[i + k] === b[j + k]) k++;
      if (k > best) best = k;
    }
  return best;
}

function union(boxes: Bbox[]): Bbox | null {
  if (!boxes.length) return null;
  return boxes.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) }));
}

function crop(src: Canvas, box: Bbox, scale: number): Canvas {
  const lineH = Math.max(8, box.y1 - box.y0);
  const padY = lineH * 0.35;
  const padX = lineH * 0.6;
  const x = Math.max(0, box.x0 - padX);
  const y = Math.max(0, box.y0 - padY);
  const w = Math.min(src.width - x, box.x1 - box.x0 + 2 * padX);
  const h = Math.min(src.height - y, box.y1 - box.y0 + 2 * padY);
  const c = canvas(w * scale, h * scale);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}

/** Index positions where two 30-digit readings disagree. */
export function disagreements(a: string, b: string): Set<number> {
  const s = new Set<number>();
  if (a.length !== SESSION_ID_LENGTH || b.length !== SESSION_ID_LENGTH) return s;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) s.add(i);
  return s;
}

export async function readImage(file: Blob, now: number, progress: (m: string) => void): Promise<ImageRead> {
  const head = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
  const size = headerSize(head);
  if (size && size.w * size.h > MAX_PIXELS) throw new Error('That image is too large to read safely. Take a screenshot instead.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error("We couldn't open that image. Try a screenshot, or enter the details yourself.");
  }
  if (bitmap.width * bitmap.height > MAX_PIXELS) {
    bitmap.close();
    throw new Error('That image is too large to read safely. Take a screenshot instead.');
  }
  const page = prepare(bitmap, bitmap.width, bitmap.height);
  bitmap.close();

  const worker = await withTimeout(getWorker(progress), 120_000);
  progress('Reading your receipt on your phone…');
  await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, tessedit_char_whitelist: '' });
  const first = await withTimeout(worker.recognize(page, {}, { text: true, blocks: true }), PASS_TIMEOUT_MS);
  const extracted = extractFromText(first.data.text, now, lookupInstitution);
  const allLines = lines(first.data);

  // Longest digit run, so a near-miss (29 or 31 digits) still opens the check sheet to be fixed.
  const runs = (first.data.text.match(/\d(?:[ -]?\d)*/g) ?? []).map(normalize).filter((r) => r.length >= 20 && r.length <= 40);
  const fallbackDigits = extracted.best ? undefined : runs.sort((a, b) => Math.abs(a.length - 30) - Math.abs(b.length - 30))[0];

  const target = extracted.best?.digits ?? fallbackDigits;
  if (!target) return { extracted };
  const parts = idLines(allLines, target);
  const box = union(parts.flat().map((w) => w.bbox));
  if (!box) return { extracted, fallbackDigits };

  const stripCanvas = crop(page, box, 1);
  const strip = stripCanvas.toDataURL('image/png');

  // Pass 2: each line of the ID on its own, at 3x, digits only, then joined in reading order.
  progress('Checking the digits a second time…');
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789' });
  let digits2 = '';
  for (const words of parts) {
    const lineBox = union(words.map((w) => w.bbox));
    if (!lineBox) continue;
    const second = await withTimeout(worker.recognize(crop(page, lineBox, 3), {}, { text: true }), PASS_TIMEOUT_MS);
    digits2 += second.data.text.replace(/\D/g, '');
  }
  const secondPass = digits2;

  if (extracted.best) {
    // If pass 2 could not read 30 digits it confirms nothing: say so rather than show "no doubts".
    if (digits2.length !== SESSION_ID_LENGTH) return { extracted, strip, fallbackDigits, unconfirmed: true, secondPass };
    return { extracted, strip, doubt: disagreements(extracted.best.digits, digits2), fallbackDigits, secondPass };
  }
  // Pass 1 found no valid 30; pass 2 did. Use it, but mark every digit that pass 1 read differently.
  if (digits2.length === SESSION_ID_LENGTH) {
    return { extracted, strip, doubt: fallbackDigits ? disagreements(fallbackDigits, digits2) : undefined, fallbackDigits: digits2, secondPass };
  }
  return { extracted, strip, fallbackDigits, unconfirmed: true, secondPass };
}
