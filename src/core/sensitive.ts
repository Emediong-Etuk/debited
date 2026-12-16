/**
 * We never ask for a PIN, OTP, BVN, NIN, password or card number. If pasted text looks like one,
 * drop it and say why. Pure.
 */

export type SensitiveKind = 'pin' | 'otp' | 'password' | 'bvn' | 'nin' | 'cvv' | 'card';

export interface Redaction {
  kind: SensitiveKind;
}

export const SENSITIVE_LABEL: Record<SensitiveKind, string> = {
  pin: 'a PIN',
  otp: 'a one-time code (OTP)',
  password: 'a password',
  bvn: 'a BVN',
  nin: 'an NIN',
  cvv: 'a card security code',
  card: 'a card number',
};

const LABELLED: [SensitiveKind, RegExp][] = [
  // label, optional punctuation, then the value (up to the end of the token)
  ['otp', /\b(otp|one[\s-]?time\s?(?:pass(?:word)?|code)|token\s?code|verification\s?code)\b\s*(?:is|[:=#-])?\s*[A-Za-z0-9]{4,8}\b/gi],
  ['password', /\b(pass\s?word|passcode|pwd)\b\s*(?:is|[:=#-])?\s*\S+/gi],
  ['pin', /\b(pin|transaction\s?pin)\b\s*(?:is|[:=#-])?\s*\d{4,6}\b/gi],
  ['cvv', /\b(cvv2?|cvc2?|security\s?code)\b\s*(?:is|[:=#-])?\s*\d{3,4}\b/gi],
  ['bvn', /\b(bvn|bank\s?verification\s?number)\b\s*(?:is|no\.?|number)?\s*[:=#-]?\s*\d[\d\s]{9,13}\d/gi],
  ['nin', /\b(nin|national\s?identification\s?number)\b\s*(?:is|no\.?|number)?\s*[:=#-]?\s*\d[\d\s]{9,13}\d/gi],
  // 'no.' ends in a full stop, so a plain \b after it would never match: 'card no. 5399…' would slip through.
  ['card', /\b(card\s?(?:no\.|no\b|number\b)|pan\b)\s*[:=#-]?\s*\d[\d\s-]{11,22}\d/gi],
];

export function luhn(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return digits.length > 0 && sum % 10 === 0;
}

// Unlabelled card numbers: exactly 16 digits, unbroken or in four groups of four, with no other digits
// touching them, that pass Luhn and start like a Visa (4), Mastercard (2/5) or Verve (5061/650) card.
// Digits nearby (even across line breaks) or a 'Session' label just before mean it is part of a session
// ID, not a card. Anything looser eats pieces of spaced or wrapped session IDs.
const BARE_CARD = /(?<!\d[\s-]*)\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}(?![\s-]*\d)/g;

/** Returns the text with sensitive values replaced by "[removed]", and what was removed. */
export function redactSensitive(text: string): { text: string; removed: Redaction[] } {
  const removed: Redaction[] = [];
  let out = text;
  for (const [kind, re] of LABELLED) {
    out = out.replace(re, () => {
      removed.push({ kind });
      return '[removed]';
    });
  }
  out = out.replace(BARE_CARD, (m, _sep: string, offset: number, whole: string) => {
    if (/session/i.test(whole.slice(Math.max(0, offset - 80), offset))) return m;
    const d = m.replace(/\D/g, '');
    if (/^(4|5[1-5]|2[2-7]|5061|650)/.test(d) && luhn(d)) {
      removed.push({ kind: 'card' });
      return '[removed]';
    }
    return m;
  });
  return { text: out, removed };
}
