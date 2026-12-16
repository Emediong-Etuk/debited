// Serve dist/ with the headers from dist/_headers (Cloudflare Pages format), SPA fallback to index.html.
// Used for end-to-end tests and to check the CSP locally before deploying.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip', '.ics': 'text/calendar', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

function parseHeaders() {
  const p = join(root, '_headers');
  if (!existsSync(p)) return [];
  const rules = [];
  let cur = null;
  for (const raw of readFileSync(p, 'utf8').split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      cur = { pattern: raw.trim(), headers: {} };
      rules.push(cur);
    } else if (cur) {
      const i = raw.indexOf(':');
      cur.headers[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
    }
  }
  return rules;
}
const rules = parseHeaders();
// Test-only: DROP_HEADERS=Name,Name leaves those headers out (see playwright.config.ts for the one use).
const dropped = new Set((process.env.DROP_HEADERS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean));
if (dropped.size) console.error(`serve.mjs: NOT sending ${[...dropped].join(', ')} (test server on port ${port})`);
const matches = (pattern, path) => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(path);

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  // Like Cloudflare Pages: /index.html (and /x/index.html) redirect to the directory URL.
  if (/(^|\/)index\.html$/.test(url.pathname)) {
    return res.writeHead(308, { Location: url.pathname.replace(/index\.html$/, '') + url.search }).end();
  }
  let file = join(root, path);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (!existsSync(file) || statSync(file).isDirectory()) {
    const html = join(file, 'index.html');
    file = existsSync(html) ? html : join(root, 'index.html');
  }
  for (const r of rules) if (matches(r.pattern, url.pathname)) for (const [k, v] of Object.entries(r.headers)) if (!dropped.has(k.toLowerCase())) res.setHeader(k, v);
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  res.setHeader('Content-Type', type);
  let body = readFileSync(file);
  if (/gzip/.test(req.headers['accept-encoding'] ?? '') && /text|json|svg|manifest/.test(type)) {
    body = gzipSync(body);
    res.setHeader('Content-Encoding', 'gzip');
  }
  res.writeHead(200).end(req.method === 'HEAD' ? undefined : body);
}).listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
