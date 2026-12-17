import data from './rules.json';

export interface Rule {
  id: string;
  short: string;
  instrument: string;
  issuer: string;
  section: string;
  /** The circular that issued it. */
  circular?: string;
  effective?: string;
  /** The rule's own words, copied exactly. Required when verification is 'primary'. */
  quote?: string;
  summary: string;
  penaltyNote?: string;
  source: string;
  verification: 'primary' | 'secondary';
  secondarySources: string[];
  checked: string;
}

export const RULES: readonly Rule[] = data.rules as Rule[];
export const ruleById = (id: string): Rule => {
  const r = RULES.find((x) => x.id === id);
  if (!r) throw new Error(`unknown rule ${id}`);
  return r;
};
