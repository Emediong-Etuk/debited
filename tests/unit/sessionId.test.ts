import { runs } from './runs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  buildSessionId,
  groupForDisplay,
  hasTime,
  normalize,
  parseSessionId,
  readStamp,
  toLagos,
  type InstitutionLookup,
  type LagosParts,
} from '../../src/core/sessionId';
import { lookupInstitution } from '../../src/data/institutions';

// A fixed "now" for every test: Wed 16 Dec 2026, 12:00:00 Lagos = 11:00:00 UTC.
const NOW = Date.UTC(2026, 11, 16, 11, 0, 0);
const parse = (s: string, now = NOW, lookup: InstitutionLookup = lookupInstitution) => parseSessionId(s, now, lookup);
const utc = (y: number, mo: number, d: number, h: number, mi: number, s: number) => Date.UTC(y, mo - 1, d, h, mi, s);

describe('public vectors (docs/GATES.md, section 4 of the brief)', () => {
  it('brief sample 1 (credited to Monnify docs): Moniepoint, 26 Jun 2023 18:00:03 Lagos', () => {
    const r = parse('090405230626180003067844645188');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.institution.name).toBe('Moniepoint Microfinance Bank');
    expect(r.code).toBe('090405');
    expect(r.serial).toBe('067844645188');
    expect(r.lagos).toEqual({ year: 2023, month: 6, day: 26, hour: 18, minute: 0, second: 3 });
    expect(r.sentAt).toBe(utc(2023, 6, 26, 17, 0, 3));
  });

  it('brief sample 2 (credited to Monnify docs): Moniepoint, 13 May 2024 21:18:16 (docs print 2023: same second, wrong year)', () => {
    const r = parse('090405240513211816637369129129');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.lagos).toEqual({ year: 2024, month: 5, day: 13, hour: 21, minute: 18, second: 16 });
  });

  it('9jaPay sample: NIP test code 999999, 26 Feb 2024 07:00:16', () => {
    const r = parse('999999240226070016257381097481');
    expect(r.kind).toBe('test_code');
    if (r.kind !== 'test_code') return;
    expect(r.lagos).toEqual({ year: 2024, month: 2, day: 26, hour: 7, minute: 0, second: 16 });
  });

  it('brief transaction reference (credited to Monnify docs) is rejected as not a NIP ID', () => {
    expect(parse('e6cV1smlpkwG38Cg6d5F9B2PRnIq5FqA').kind).toBe('not_numeric');
  });
});

describe('length and characters', () => {
  it('29 digits', () => {
    const r = parse('09040523062618000306784464518');
    expect(r).toMatchObject({ kind: 'wrong_length', length: 29 });
  });
  it('31 digits', () => {
    expect(parse('0904052306261800030678446451881')).toMatchObject({ kind: 'wrong_length', length: 31 });
  });
  it('empty and whitespace only', () => {
    expect(parse('').kind).toBe('empty');
    expect(parse('  \n\t - ').kind).toBe('empty');
  });
  it('one letter among digits', () => {
    expect(parse('09040523062618000306784464518O').kind).toBe('not_numeric');
  });
  it('non-string input never throws', () => {
    expect(parseSessionId(undefined as unknown as string, NOW, lookupInstitution).kind).toBe('empty');
  });
});

describe('normalising pasted input', () => {
  const id = '090405230626180003067844645188';
  it.each([
    ['spaced groups', '090405 230626180003 067844645188'],
    ['hyphens', '090405-230626180003-067844645188'],
    ['wrapped over two lines', '0904052306261800\n03067844645188'],
    ['CRLF wrap', '0904052306261800\r\n03067844645188'],
    ['non-breaking spaces', '090405 230626180003 067844645188'],
    ['en dash and minus sign', '090405–230626180003−067844645188'],
    ['full-width digits', '０９０４０５２３０６２６１８０００３０６７８４４６４５１８８'],
    ['leading and trailing space', '   090405230626180003067844645188  '],
    ['groups of four like a card', '0904 0523 0626 1800 0306 7844 6451 88'],
  ])('%s', (_label, input) => {
    expect(normalize(input)).toBe(id);
    expect(parse(input).kind).toBe('ok');
  });
});

describe('dates', () => {
  const at = (stamp: string, code = '090405') => parse(code + stamp + '000000000001');
  it('month 13', () => expect(at('231326180003').kind).toBe('bad_date'));
  it('month 00', () => expect(at('230026180003').kind).toBe('bad_date'));
  it('day 00', () => expect(at('230600180003').kind).toBe('bad_date'));
  it('30 February', () => expect(at('240230120000').kind).toBe('bad_date'));
  it('31 April', () => expect(at('240431120000').kind).toBe('bad_date'));
  it('hour 24', () => expect(at('230626240000').kind).toBe('bad_date'));
  it('minute 60', () => expect(at('230626186000').kind).toBe('bad_date'));
  it('second 60', () => expect(at('230626180060').kind).toBe('bad_date'));
  it('leap day 2024 is valid', () => {
    const r = at('240229235959');
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.sentAt).toBe(utc(2024, 2, 29, 22, 59, 59));
  });
  it('29 Feb 2023 is not', () => expect(at('230229120000').kind).toBe('bad_date'));
  it('29 Feb 2100 would be invalid, but yy=00 means 2000, which is a leap year, and too old', () => {
    expect(at('000229120000').kind).toBe('too_old');
  });
  it('midnight Lagos is 23:00 UTC the day before', () => {
    const r = at('260101000000');
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.sentAt).toBe(utc(2025, 12, 31, 23, 0, 0));
  });
  it('pre-2011 is too_old but still shows the time', () => {
    const r = at('101231235959');
    expect(r.kind).toBe('too_old');
    expect(hasTime(r)).toBe(true);
  });
  it('2011-01-01 00:00:00 is allowed', () => expect(at('110101000000').kind).toBe('ok'));
});

describe('future', () => {
  // NOW = 16 Dec 2026 12:00:00 Lagos.
  const at = (stamp: string) => parse('090405' + stamp + '000000000001');
  it('exactly 5 minutes ahead is allowed (phone clocks drift)', () => expect(at('261216120500').kind).toBe('ok'));
  it('5 minutes and 1 second ahead is in_future', () => expect(at('261216120501').kind).toBe('in_future'));
  it('tomorrow is in_future', () => expect(at('261217120000').kind).toBe('in_future'));
  it('one second ago is fine', () => expect(at('261216115959').kind).toBe('ok'));
});

describe('codes', () => {
  it('080405 (the OCR miss in the feasibility test) is unknown, but still has a time', () => {
    const r = parse('080405230626180003067844645188');
    expect(r.kind).toBe('unknown_code');
    if (r.kind === 'unknown_code') expect(r.lagos.hour).toBe(18);
  });
  it('100033 reads as PalmPay, never as bank 100 → bank 033', () => {
    const r = parse('100033240101120000123456789012');
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.institution.name).toBe('PalmPay');
  });
  it.each([
    ['000003', 'First City Monument Bank'],
    ['000004', 'United Bank for Africa'],
    ['000013', 'Guaranty Trust Bank'],
    ['000014', 'Access Bank'],
    ['090267', 'Kuda Microfinance Bank'],
    ['100004', 'OPay Digital Services'],
  ])('%s → %s', (code, name) => {
    const r = parse(code + '240101120000123456789012');
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') expect(r.institution.name).toBe(name);
  });
});

describe('display', () => {
  it('groups 6 / 12 / 12', () => {
    expect(groupForDisplay('090405230626180003067844645188')).toBe('090405 230626180003 067844645188');
  });
  it('leaves anything else alone', () => expect(groupForDisplay('123')).toBe('123'));
  it('readStamp rejects non-digits', () => expect(readStamp('2306261800ab')).toBeNull());
});

// ---------- properties ----------

const lagosArb: fc.Arbitrary<LagosParts> = fc
  .date({ min: new Date(Date.UTC(2011, 0, 1, 0, 0, 0)), max: new Date(Date.UTC(2099, 11, 31, 21, 0, 0)), noInvalidDate: true })
  .map((d) => toLagos(Math.floor(d.getTime() / 1000) * 1000));
const digits = (n: number) => fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: n, maxLength: n });

describe('properties (10,000 runs each)', () => {
  it('build then parse returns the same parts', () => {
    fc.assert(
      fc.property(digits(6), lagosArb, digits(12), (code, lagos, serial) => {
        const id = buildSessionId(code, lagos, serial);
        const r = parseSessionId(id, Date.UTC(2100, 0, 1), () => ({ code, name: 'X' }));
        if (!hasTime(r)) return false;
        return r.code === code && r.serial === serial && JSON.stringify(r.lagos) === JSON.stringify(lagos) && r.id === id;
      }),
      { numRuns: runs(10_000) },
    );
  });

  it('sentAt is exactly one hour before Lagos wall time, for every valid instant', () => {
    fc.assert(
      fc.property(lagosArb, (lagos) => {
        const r = readStamp(buildSessionId('000000', lagos, '000000000000').slice(6, 18));
        return r !== null && JSON.stringify(toLagos(r.sentAt)) === JSON.stringify(lagos);
      }),
      { numRuns: runs(10_000) },
    );
  });

  it('any string gives a typed result, never an exception', () => {
    const kinds = new Set(['empty', 'not_numeric', 'wrong_length', 'bad_date', 'too_old', 'in_future', 'test_code', 'unknown_code', 'ok']);
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: 'grapheme' }), fc.string({ unit: 'binary' }), digits(30)), fc.integer(), (s, now) => {
        const r = parseSessionId(s, now, lookupInstitution);
        return kinds.has(r.kind);
      }),
      { numRuns: runs(10_000) },
    );
  });

  it('inserting separators anywhere does not change the result', () => {
    fc.assert(
      fc.property(digits(30), fc.array(fc.tuple(fc.nat(30), fc.constantFrom(' ', '-', '\n', ' ', '\r\n')), { maxLength: 8 }), (id, cuts) => {
        let s = id;
        for (const [pos, sep] of [...cuts].sort((a, b) => b[0] - a[0])) s = s.slice(0, pos) + sep + s.slice(pos);
        return JSON.stringify(parse(s)) === JSON.stringify(parse(id));
      }),
      { numRuns: runs(10_000) },
    );
  });
});
