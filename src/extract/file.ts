/**
 * Hostile-file gate. Size cap, magic bytes (never the extension), then dispatch to the image or PDF
 * reader, which are loaded only when first needed.
 */

export const MAX_BYTES = 10 * 1024 * 1024;

export type FileKind = 'png' | 'jpeg' | 'webp' | 'gif' | 'bmp' | 'pdf' | 'text' | 'unknown';

/** Identify by the first bytes. */
export function sniff(head: Uint8Array): FileKind {
  const at = (i: number) => head[i] ?? -1;
  const ascii = (from: number, s: string) => s.split('').every((ch, i) => at(from + i) === ch.charCodeAt(0));
  if (at(0) === 0x89 && ascii(1, 'PNG') && at(4) === 0x0d && at(5) === 0x0a) return 'png';
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'jpeg';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'gif';
  if (ascii(0, 'BM')) return 'bmp';
  if (ascii(0, '%PDF-')) return 'pdf';
  // Plain text: no NUL or other control bytes (except tab, CR, LF) in the head.
  if (head.length > 0 && head.every((b) => b === 9 || b === 10 || b === 13 || b >= 32)) return 'text';
  return 'unknown';
}

export type Gate = { ok: true; kind: Exclude<FileKind, 'unknown'> } | { ok: false; reason: string };

export async function checkFile(file: Blob): Promise<Gate> {
  if (file.size === 0) return { ok: false, reason: 'That file is empty.' };
  if (file.size > MAX_BYTES) return { ok: false, reason: 'That file is over 10 MB. Take a screenshot of the receipt instead.' };
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const kind = sniff(head);
  if (kind === 'unknown') return { ok: false, reason: 'We can read screenshots, photos (PNG, JPEG, WebP) and PDFs. This file is none of those.' };
  return { ok: true, kind };
}
