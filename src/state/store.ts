/**
 * Cases in IndexedDB, on this device only. Receipt images are never stored.
 * Anyone with the unlocked phone can open them; the privacy page says so.
 */
import { RETENTION_MS, type CaseRecord } from './caseModel';

const DB = 'debited';
const VERSION = 1;
const CASES = 'cases';
const SETTINGS = 'settings';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CASES)) db.createObjectStore(CASES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export async function saveCase(c: CaseRecord): Promise<void> {
  if (c.sample) return; // samples never persist
  await tx(CASES, 'readwrite', (s) => s.put(c));
}

export async function deleteCase(id: string): Promise<void> {
  await tx(CASES, 'readwrite', (s) => s.delete(id));
}

/** All cases, newest first, after deleting any untouched for 60 days. */
export async function loadCases(now: number): Promise<CaseRecord[]> {
  const all = (await tx(CASES, 'readonly', (s) => s.getAll())) as CaseRecord[];
  const keep: CaseRecord[] = [];
  for (const c of all) {
    if (now - c.updatedAt > RETENTION_MS) await deleteCase(c.id);
    else keep.push(c);
  }
  return keep.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await tx(SETTINGS, 'readonly', (s) => s.get(key))) as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await tx(SETTINGS, 'readwrite', (s) => s.put(value, key));
}

/** One button wipes everything: cases, settings and cached files. */
export async function wipeEverything(): Promise<void> {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  if ('caches' in self) for (const k of await caches.keys()) await caches.delete(k);
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    /* storage may be disabled */
  }
}
