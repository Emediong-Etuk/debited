// CI gate for src/data. Fails (exit 1) if:
//  - any contact lacks a source URL, a check date within 30 days, or a channel: an email whose domain is on
//    that institution's allowlist, an https form URL on that institution's own domain, or "inApp": true;
//    or its source URL is not on the institution's own domain;
//  - any rule lacks a source URL, section, check date or verification status;
//  - any institution code is malformed, duplicated, or has no source.
//
//   node scripts/check-data.mjs [--today YYYY-MM-DD] [--data dir]
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dataDir = args.includes('--data') ? args[args.indexOf('--data') + 1] : join(root, 'src/data');
const read = (f) => JSON.parse(readFileSync(join(dataDir, f), 'utf8'));
const todayArg = args.includes('--today') ? args[args.indexOf('--today') + 1] : undefined;
const today = todayArg ? new Date(todayArg + 'T00:00:00Z') : new Date();
const MAX_AGE_DAYS = 30;

const failures = [];
const passes = [];
const check = (ok, label) => (ok ? passes : failures).push(label);

const ageDays = (iso) => (today.getTime() - new Date(iso + 'T00:00:00Z').getTime()) / 86_400_000;
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const hostOf = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
};
const onDomain = (host, domain) => host === domain || host.endsWith('.' + domain);

// ---- contacts ----
const contacts = read('contacts.json');
const allow = contacts.allowlist ?? {};
for (const c of contacts.contacts ?? []) {
  const tag = `contact ${c.code} ${c.email ?? c.formUrl ?? (c.inApp ? 'in-app' : '(no channel)')}`;
  const domains = allow[c.code];
  const ours = (host) => !!host && !!domains && domains.some((d) => onDomain(host, d));
  check(Array.isArray(domains) && domains.length > 0, `${tag}: institution has an allowlist`);
  check(c.email !== undefined || c.formUrl !== undefined || c.inApp === true, `${tag}: has an email, a form URL or inApp`);
  check(c.inApp === undefined || c.inApp === true, `${tag}: inApp is true or absent`);
  if (c.email !== undefined) {
    const emailDomain = String(c.email).split('@')[1]?.toLowerCase() ?? '';
    check(/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(c.email), `${tag}: email is well-formed`);
    check(ours(emailDomain), `${tag}: email domain on allowlist`);
  }
  if (c.formUrl !== undefined) {
    const formHost = hostOf(c.formUrl);
    check(!!formHost, `${tag}: form URL is https`);
    check(ours(formHost), `${tag}: form URL on the institution's own domain`);
  }
  const host = hostOf(c.sourceUrl);
  check(!!host, `${tag}: source URL is https`);
  check(ours(host), `${tag}: source URL on the institution's own domain`);
  check(isDate(c.checked), `${tag}: has a check date`);
  check(isDate(c.checked) && ageDays(c.checked) >= 0 && ageDays(c.checked) <= MAX_AGE_DAYS, `${tag}: checked within ${MAX_AGE_DAYS} days`);
}
const codes = (contacts.contacts ?? []).map((c) => c.code);
check(new Set(codes).size === codes.length, 'contacts: one entry per institution');
check(Array.isArray(contacts.contacts), 'contacts: file parses');

// ---- rules ----
const rules = read('rules.json').rules;
for (const r of rules) {
  const tag = `rule ${r.id}`;
  check(!!hostOf(r.source), `${tag}: https source`);
  check(!!r.section, `${tag}: section`);
  check(isDate(r.checked), `${tag}: check date`);
  check(['primary', 'secondary'].includes(r.verification), `${tag}: verification status`);
  check(r.verification !== 'primary' || (typeof r.quote === 'string' && r.quote.trim().length > 0), `${tag}: a primary rule quotes its text`);
  check(!/exposure|draft/i.test(`${r.instrument} ${r.short}`), `${tag}: not a draft`);
}

// ---- institutions ----
const inst = read('institutions.json').institutions;
const seen = new Set();
for (const i of inst) {
  const tag = `institution ${i.code}`;
  check(/^\d{6}$/.test(i.code), `${tag}: 6-digit code`);
  check(!seen.has(i.code), `${tag}: unique`);
  seen.add(i.code);
  check(Array.isArray(i.sources) && i.sources.length > 0, `${tag}: has a source`);
  check(['cross-checked', 'single-source'].includes(i.status), `${tag}: status`);
  check(i.status !== 'cross-checked' || i.sources.length >= 1, `${tag}: cross-checked entries cite sources`);
  check(i.code !== '999999', `${tag}: test code is handled in code, not data`);
}

for (const p of passes) console.log('PASS', p);
for (const f of failures) console.log('FAIL', f);
console.log(`\n${passes.length} passed, ${failures.length} failed (${(contacts.contacts ?? []).length} contacts, ${rules.length} rules, ${inst.length} institutions)`);
process.exitCode = failures.length ? 1 : 0;
