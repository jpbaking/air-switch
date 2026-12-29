import type { OmegaOptions, ProxyAuth } from '../lib/types';
import { deepClone } from './helpers';

export interface BackupSummary {
  profiles: number;
  rules: number;
  /** A proxy has a user name but no password, as in a backup made without passwords. */
  missingPasswords: boolean;
}

/** The settings from before the last restore. They never leave this device. */
export interface RestorePoint {
  date: string;
  content: string;
}

interface IdbKeyval {
  createStore(db: string, store: string): unknown;
  get<T>(key: string, store: unknown): Promise<T | undefined>;
  set(key: string, value: unknown, store: unknown): Promise<void>;
}

type ProfileLike = { auth?: Record<string, ProxyAuth | undefined>; rules?: unknown[] };

function profilesOf(options: OmegaOptions): ProfileLike[] {
  return Object.keys(options)
    .filter((key) => key.startsWith('+'))
    .map((key) => options[key] as ProfileLike)
    .filter((profile) => !!profile && typeof profile === 'object');
}

function logins(options: OmegaOptions): ProxyAuth[] {
  return profilesOf(options)
    .flatMap((profile) => Object.values(profile.auth ?? {}))
    .filter((auth): auth is ProxyAuth => !!auth);
}

export function hasPasswords(options: OmegaOptions): boolean {
  return logins(options).some((auth) => !!auth.password);
}

/** A copy without any proxy password. The user names stay, to show which proxies need one. */
export function withoutPasswords(options: OmegaOptions): OmegaOptions {
  const copy = deepClone(options);
  for (const auth of logins(copy)) auth.password = '';
  return copy;
}

/** Backups are JSON; very old ones are JSON in base64. */
function parseBackup(text: string): OmegaOptions | undefined {
  try {
    const json = text.startsWith('{')
      ? text
      : new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
    const value = JSON.parse(json) as OmegaOptions | null;
    return value && typeof value === 'object' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** What restoring the text would bring, or undefined if it is not a backup. */
export function summarizeBackup(text: string): BackupSummary | undefined {
  const options = parseBackup(text);
  if (options?.schemaVersion !== 1 && options?.schemaVersion !== 2) return undefined;
  const profiles = profilesOf(options);
  return {
    profiles: profiles.length,
    rules: profiles.reduce((sum, profile) => sum + (profile.rules?.length ?? 0), 0),
    missingPasswords: logins(options).some((auth) => !!auth.username && !auth.password),
  };
}

// Not in chrome.storage.local: everything there is part of the options.
function restoreStore(): [IdbKeyval, unknown] {
  const idb = (globalThis as { idbKeyval?: IdbKeyval }).idbKeyval;
  if (!idb) throw new Error('IndexedDB is not available');
  return [idb, idb.createStore('restore-store', 'restore-store')];
}

export async function saveRestorePoint(point: RestorePoint): Promise<void> {
  const [idb, store] = restoreStore();
  await idb.set('last', point, store);
}

export async function loadRestorePoint(): Promise<RestorePoint | undefined> {
  try {
    const [idb, store] = restoreStore();
    return await idb.get<RestorePoint>('last', store);
  } catch {
    return undefined;
  }
}
