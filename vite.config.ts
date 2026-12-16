import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

function commit(): string {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'unknown';
  }
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const sha256 = (buf: Buffer | string) => createHash('sha256').update(buf).digest('hex');

/** Must match the tesseract.js-core version, so a new core gets a fresh cache. */
const OCR_CACHE = 'debited-ocr-7.0.0';

function swSource(version: string, precache: string[]): string {
  return `// Generated at build time. Offline-first; never talks to any origin but this one.
const VERSION = ${JSON.stringify(version)};
const SHELL = 'debited-shell-' + VERSION;
const OCR = ${JSON.stringify(OCR_CACHE)};
const PRECACHE = ${JSON.stringify(precache)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== OCR).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The shell is cached under '/', never '/index.html': Cloudflare Pages answers /index.html with a 308 to '/',
// and a redirected response cannot be used to answer a navigation, so offline loads would fail.
async function networkFirst(request) {
  try {
    const res = await fetch(request);
    if (res.ok && !res.redirected) (await caches.open(SHELL)).put('/', res.clone());
    return res;
  } catch {
    return (await caches.match('/')) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) (await caches.open(cacheName)).put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === '/build-info.json' || url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') return event.respondWith(networkFirst(req));
  if (url.pathname.startsWith('/ocr/') || url.pathname.startsWith('/pdf/')) return event.respondWith(cacheFirst(req, OCR));
  event.respondWith(cacheFirst(req, SHELL));
});
`;
}

/**
 * After the build: write sw.js (precache list = every file except the large on-demand OCR/PDF
 * workers) and build-info.json (commit + SHA-256 of every served file), which `npm run verify`
 * compares against the live site.
 */
function buildArtifacts(): Plugin {
  let outDir = 'dist';
  return {
    name: 'debited-build-artifacts',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const files = () =>
        walk(outDir)
          .map((p) => '/' + relative(outDir, p).split(sep).join('/'))
          .filter((p) => p !== '/build-info.json')
          .sort();
      // The reader must ship with the site: a build without these would load, then fail on the first image.
      const required = [
        '/ocr/worker.min.js',
        '/ocr/tesseract-core-lstm.wasm.js',
        '/ocr/tesseract-core-simd-lstm.wasm.js',
        '/ocr/tesseract-core-relaxedsimd-lstm.wasm.js',
        '/ocr/eng.traineddata.gz',
        '/pdf/pdf.worker.min.mjs',
      ];
      const missing = required.filter((f) => !files().includes(f));
      if (missing.length) throw new Error(`build is missing ${missing.join(', ')}: run node scripts/copy-assets.mjs`);
      const precache = files().filter(
        (p) => !p.startsWith('/ocr/') && !p.startsWith('/pdf/') && p !== '/sw.js' && p !== '/_headers' && p !== '/_redirects' && !p.endsWith('.map') && !p.endsWith('.woff'),
      );
      const version = sha256(precache.map((p) => p + sha256(readFileSync(join(outDir, p)))).join('\n')).slice(0, 16);
      writeFileSync(join(outDir, 'sw.js'), swSource(version, precache.map((p) => (p === '/index.html' ? '/' : p))));
      const hashes: Record<string, string> = {};
      for (const p of files()) hashes[p] = sha256(readFileSync(join(outDir, p)));
      writeFileSync(join(outDir, 'build-info.json'), JSON.stringify({ commit: commit(), version, files: hashes }, null, 2) + '\n');
    },
  };
}

export default defineConfig({
  plugins: [react(), buildArtifacts()],
  define: { __COMMIT__: JSON.stringify(commit()) },
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0, // no data: URLs for fonts or images; everything is a real, hashed file
    chunkSizeWarningLimit: 600,
  },
  worker: { format: 'es' },
});
