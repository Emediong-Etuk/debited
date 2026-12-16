import data from './contacts.json';

export interface Contact {
  /** NIP institution code, or "CBN". */
  code: string;
  name: string;
  email: string;
  label: string;
  sourceUrl: string;
  checked: string;
}

export const CONTACTS: readonly Contact[] = data.contacts as Contact[];
export const ALLOWLIST: Readonly<Record<string, string[]>> = data.allowlist as Record<string, string[]>;
export const contactFor = (code: string | undefined): Contact | undefined =>
  code === undefined ? undefined : CONTACTS.find((c) => c.code === code);
