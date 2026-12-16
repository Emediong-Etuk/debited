import data from './institutions.json';
import type { InstitutionLookup, InstitutionRef } from '../core/sessionId';

export type InstitutionKind = 'bank' | 'mfb' | 'mmo' | 'psb' | 'other';
export interface Institution extends InstitutionRef {
  short: string;
  kind: InstitutionKind;
  status: 'cross-checked' | 'single-source';
  sources: string[];
}

export const INSTITUTIONS: readonly Institution[] = data.institutions as Institution[];
export const INSTITUTIONS_CHECKED = data.checked;

const byCode = new Map(INSTITUTIONS.map((i) => [i.code, i]));

export const lookupInstitution: InstitutionLookup = (code) => byCode.get(code);
export const institutionByCode = (code: string): Institution | undefined => byCode.get(code);
