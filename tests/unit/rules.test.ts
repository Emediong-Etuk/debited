import { describe, expect, it } from 'vitest';
import { RULES, ruleById } from '../../src/data/rules';
import { buildComplaint, type CaseInput } from '../../src/core/complaint';

// The words below are copied from the CBN's PDF (evidence/cbn-regulation/, SHA-256 in its README), s.11 and s.5.3.
// If rules.json drifts from them, this fails.
const ORIGINAL = {
  'nip-reversal-24h': "A failed NIP transaction not reversed into customer's account within 24 hours",
  'nip-credit-4min': "Delayed application of inward NIP into beneficiary's accounts beyond 4 minutes.",
};

const base: CaseInput = { side: 'sender', sentAt: Date.UTC(2026, 11, 1, 9, 22, 3), complaintBank: 'Example Bank', sample: false };

describe('rules read in the CBN original', () => {
  it('every primary rule carries its own words, and the two NIP sanctions match the PDF exactly', () => {
    for (const r of RULES.filter((x) => x.verification === 'primary')) expect(r.quote?.trim()).toBeTruthy();
    for (const [id, words] of Object.entries(ORIGINAL)) expect(ruleById(id).quote).toBe(words);
  });

  it('the complaint quotes the rule, with its section, instead of paraphrasing it', () => {
    const now = base.sentAt + 3 * 86_400_000;
    const a = buildComplaint(base, ruleById('nip-reversal-24h'), now).body;
    expect(a).toContain(`s.11, item 1, lists this as an abuse: "A failed NIP transaction not reversed into customer's account within 24 hours". That time has passed.`);
    const b = buildComplaint({ ...base, side: 'recipient' }, ruleById('nip-credit-4min'), now).body;
    expect(b).toContain(`s.11, item 2, lists this as an abuse: "Delayed application of inward NIP into beneficiary's accounts beyond 4 minutes". That time has passed.`);
    expect(a).not.toContain('requires a failed NIP transfer');
  });

  it('never claims the customer is owed the sanction', () => {
    const now = base.sentAt + 3 * 86_400_000;
    for (const side of ['sender', 'recipient'] as const) {
      const body = buildComplaint({ ...base, side }, ruleById(side === 'sender' ? 'nip-reversal-24h' : 'nip-credit-4min'), now).body;
      expect(body).not.toMatch(/10,000|owed|compensat/i);
    }
  });
});
