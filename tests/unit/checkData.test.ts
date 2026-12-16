import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function run(contacts: unknown, today = '2026-12-16'): { code: number; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'debited-data-'));
  cpSync('src/data/rules.json', join(dir, 'rules.json'));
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
  it('the shipped data passes', () => expect(run(JSON.parse(execFileSync('cat', ['src/data/contacts.json']).toString())).code).toBe(0));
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
});
