import data from './contacts.json';

/**
 * A verified complaint channel for one institution. At least one of email, formUrl or inApp is set, and every
 * entry carries the page on the institution's own domain where it was read, and when (scripts/check-data.mjs).
 */
export interface Contact {
  /** NIP institution code, or "CBN". */
  code: string;
  name: string;
  /** A complaint email address published by the institution. */
  email?: string;
  /** A complaint web form on the institution's own domain. */
  formUrl?: string;
  /** The institution says it takes complaints only through its app. */
  inApp?: true;
  label: string;
  sourceUrl: string;
  checked: string;
}

export type Channel = 'email' | 'form' | 'in-app' | 'none';

export const CONTACTS: readonly Contact[] = data.contacts as Contact[];
export const ALLOWLIST: Readonly<Record<string, string[]>> = data.allowlist as Record<string, string[]>;
export const contactFor = (code: string | undefined, list: readonly Contact[] = CONTACTS): Contact | undefined =>
  code === undefined ? undefined : list.find((c) => c.code === code);

/** How the complaint goes: email first (the app can fill it in), then a form, then the institution's app. */
export function channelOf(c: Contact | undefined): Channel {
  if (!c) return 'none';
  if (c.email) return 'email';
  if (c.formUrl) return 'form';
  if (c.inApp) return 'in-app';
  return 'none';
}
