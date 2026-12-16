/**
 * A case on this device. Pure helpers; persistence lives in store.ts.
 */
import type { CaseEvents, Side } from '../core/deadlines';
import { buildSessionId, toLagos, TEST_CODE, type ParseResult } from '../core/sessionId';
import { HOUR } from '../core/deadlines';

export type Source = 'paste' | 'image' | 'pdf' | 'manual' | 'sample';

export interface CaseRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  sample: boolean;
  source: Source;
  /** 30 digits, as last edited. */
  sessionId?: string | undefined;
  /** The digits the extractor read, before any edit. For showing what changed. */
  readDigits?: string | undefined;
  /** No complaint can be built until this is true. */
  confirmed: boolean;
  reference?: string | undefined;
  sentAt: number;
  sendingCode?: string | undefined;
  sendingName?: string | undefined;
  side?: Side | undefined;
  /** The bank the complaint goes to (the user's own bank). */
  complaintBankCode?: string | undefined;
  complaintBankName?: string | undefined;
  amountKobo?: number | undefined;
  counterpartyName?: string | undefined;
  accountNumber?: string | undefined;
  customerName?: string | undefined;
  printedAt?: number | undefined;
  events: CaseEvents;
}

/** Cases are deleted 60 days after their last change. */
export const RETENTION_MS = 60 * 24 * HOUR;

export function newId(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** A sample case: NIP test code 999999, sent 26 hours before now, so it is always "overdue by 2 hours". */
export function sampleCase(now: number): CaseRecord {
  const sentAt = Math.floor((now - 26 * HOUR) / 1000) * 1000;
  const id = buildSessionId(TEST_CODE, toLagos(sentAt), '000000000001');
  return {
    id: 'sample',
    createdAt: now,
    updatedAt: now,
    sample: true,
    source: 'sample',
    sessionId: id,
    readDigits: id,
    confirmed: false,
    sentAt,
    sendingCode: TEST_CODE,
    sendingName: 'NIP test institution (SAMPLE)',
    amountKobo: 500000,
    counterpartyName: 'SAMPLE RECIPIENT',
    events: {},
  };
}

/** Apply a parse of edited digits to a case. Only results with a time change sentAt. */
export function withDigits(c: CaseRecord, digits: string, r: ParseResult, now: number): CaseRecord {
  const next: CaseRecord = { ...c, sessionId: digits, confirmed: false, updatedAt: now };
  if (r.kind === 'ok' || r.kind === 'unknown_code' || r.kind === 'test_code') {
    next.sentAt = r.sentAt;
    next.sendingCode = r.code;
    next.sendingName = r.kind === 'ok' ? r.institution.name : r.kind === 'test_code' ? 'NIP test institution' : undefined;
  }
  return next;
}

export const canConfirm = (r: ParseResult) => r.kind === 'ok' || r.kind === 'unknown_code' || r.kind === 'test_code';
