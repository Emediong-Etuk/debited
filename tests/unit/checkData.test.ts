import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function run(contacts: unknown, today = '2026-12-16', rules?: unknown): { code: number; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'debited-data-'));
  if (rules) writeFileSync(join(dir, 'rules.json'), JSON.stringify(rules));
  else cpSync('src/data/rules.json', join(dir, 'rules.json'));
  cpSync('src/data/institutions.json', join(dir, 'institutions.json'));
  writeFileSync(join(dir, 'contacts.json'), JSON.stringify(contacts));
  try {
    return { code: 0, out: execFileSync('node', ['scripts/check-data.mjs', '--data', dir, '--today', today]).toString() };
  } catch (e) {
    const err = e as { status: number; stdout: Buffer };
    return { code: err.status, out: err.stdout.toString() };
  }
}

const good = {
  allowlist: { '000013': ['examplebank.ng'] },
  contacts: [{ code: '000013', name: 'Example', email: 'complaints@examplebank.ng', label: 'Complaints', sourceUrl: 'https://www.examplebank.ng/contact', checked: '2026-12-10' }],
};

describe('contacts gate (scripts/check-data.mjs)', () => {
  // Freshness against the real date is CI's job (npm run check:data). Here: the shipped data is well-formed, judged on
  // the day of its latest check.
  it('the shipped data passes', () => {
    const shipped = JSON.parse(execFileSync('cat', ['src/data/contacts.json']).toString()) as { contacts: { checked: string }[] };
    const latest = shipped.contacts.map((c) => c.checked).sort().at(-1) ?? '2026-12-16';
    expect(run(shipped, latest).code).toBe(0);
  });
  it('a verified, fresh, same-domain contact passes', () => expect(run(good).code).toBe(0));
  it('an address sourced from a blog fails', () => {
    const r = run({ ...good, contacts: [{ ...good.contacts[0], sourceUrl: 'https://someblog.com/bank-emails' }] });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL .*source URL on the institution's own domain/);
  });
  it('an email on a look-alike domain fails', () => {
    const r = run({ ...good, contacts: [{ ...good.contacts[0], email: 'complaints@examplebank-ng.com' }] });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL .*email domain on allowlist/);
  });
  it('a check older than 30 days fails', () => {
    expect(run(good, '2027-01-20').out).toMatch(/FAIL .*checked within 30 days/);
  });
  it('no source at all fails', () => {
    const { sourceUrl: _s, ...rest } = good.contacts[0]!;
    expect(run({ ...good, contacts: [rest] }).code).toBe(1);
  });
  it('an http (not https) source fails', () => {
    expect(run({ ...good, contacts: [{ ...good.contacts[0], sourceUrl: 'http://www.examplebank.ng/contact' }] }).code).toBe(1);
  });
  it('no allowlist for the institution fails', () => {
    expect(run({ allowlist: {}, contacts: good.contacts }).code).toBe(1);
  });
  const form = { code: '000013', name: 'Example', formUrl: 'https://www.examplebank.ng/complaints', label: 'Complaints', sourceUrl: 'https://www.examplebank.ng/contact', checked: '2026-12-10' };
  it('a form on the institution\'s own domain, with no email, passes', () => expect(run({ ...good, contacts: [form] }).code).toBe(0));
  it('a form on someone else\'s domain fails', () => {
    const r = run({ ...good, contacts: [{ ...form, formUrl: 'https://forms.example-host.com/examplebank' }] });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL .*form URL on the institution's own domain/);
  });
  it('a form on a look-alike domain fails', () => {
    expect(run({ ...good, contacts: [{ ...form, formUrl: 'https://examplebank.ng.complaints-help.com/' }] }).code).toBe(1);
  });
  it('an http (not https) form fails', () => {
    expect(run({ ...good, contacts: [{ ...form, formUrl: 'http://www.examplebank.ng/complaints' }] }).out).toMatch(/FAIL .*form URL is https/);
  });
  it('in-app only, with a source on the institution\'s domain, passes', () => {
    const { formUrl: _f, ...rest } = form;
    expect(run({ ...good, contacts: [{ ...rest, inApp: true }] }).code).toBe(0);
  });
  it('no email, no form and no inApp fails', () => {
    const { formUrl: _f, ...rest } = form;
    expect(run({ ...good, contacts: [rest] }).out).toMatch(/FAIL .*has an email, a form URL or inApp/);
  });
  it('inApp other than true fails', () => {
    const { formUrl: _f, ...rest } = form;
    expect(run({ ...good, contacts: [{ ...rest, inApp: 'yes' }] }).code).toBe(1);
  });
  it('a bad email fails even when a good form is there', () => {
    expect(run({ ...good, contacts: [{ ...form, email: 'complaints@examplebank-ng.com' }] }).out).toMatch(/FAIL .*email domain on allowlist/);
  });

  it('a rule marked primary without its own words fails', () => {
    const rules = JSON.parse(execFileSync('cat', ['src/data/rules.json']).toString()) as { rules: { quote?: string }[] };
    delete rules.rules[0]!.quote;
    expect(run({ allowlist: {}, contacts: [] }, '2026-12-17', rules).out).toMatch(/FAIL .*a primary rule quotes its text/);
  });
});
