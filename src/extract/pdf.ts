/**
 * PDF → text → session ID. Scripting off, eval never used, page cap, timeout. Scanned PDFs (no text
 * layer) are rendered and handed to the image reader.
 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import { extractFromText, type Extracted } from './text';
import { lookupInstitution } from '../data/institutions';
import type { ImageRead } from './image';

GlobalWorkerOptions.workerSrc = `${import.meta.env.BASE_URL}pdf/pdf.worker.min.mjs`;

export const MAX_PAGES = 5;
const TIMEOUT_MS = 30_000;

export interface PdfRead extends ImageRead {
  extracted: Extracted;
}

export async function readPdf(file: Blob, now: number, progress: (m: string) => void): Promise<PdfRead> {
  const data = new Uint8Array(await file.arrayBuffer());
  const task = getDocument({
    data,
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: true,
    maxImageSize: 25_000_000,
    isOffscreenCanvasSupported: false,
    disableAutoFetch: true,
    disableStream: true,
  });
  const timer = setTimeout(() => task.destroy(), TIMEOUT_MS);
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) throw new Error(`That PDF has ${doc.numPages} pages. A receipt has one or two: export just the receipt.`);
    let text = '';
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      let lastY: number | undefined;
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = item.transform[5] as number;
        text += (lastY !== undefined && Math.abs(y - lastY) > 2 ? '\n' : ' ') + item.str;
        lastY = y;
      }
      text += '\n';
    }
    const extracted = extractFromText(text, now, lookupInstitution);
    if (extracted.best || text.replace(/\s/g, '').length > 40) return { extracted };

    // No text layer: render page 1 and read it as an image.
    progress('This PDF is a scan. Reading it as an image…');
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas');
    c.width = Math.min(3000, Math.round(viewport.width));
    c.height = Math.min(4000, Math.round(viewport.height));
    const ctx = c.getContext('2d');
    if (!ctx) return { extracted };
    await page.render({ canvas: c, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (!blob) return { extracted };
    const { readImage } = await import('./image');
    return await readImage(blob, now, progress);
  } catch (e) {
    if (e instanceof Error && /pages\./.test(e.message)) throw e;
    throw new Error("We couldn't read that PDF. Take a screenshot of the receipt instead.", { cause: e });
  } finally {
    clearTimeout(timer);
    task.destroy().catch(() => undefined);
  }
}
