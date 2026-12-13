import { getOmegaTarget } from './omegaTarget';
import type { OmegaProfile, OmegaTargetApi } from './types';

export function tr(
  key: string,
  substitutions?: string | string[] | number | number[],
  target?: OmegaTargetApi
): string {
  const api = target ?? getOmegaTarget();
  const subs =
    substitutions === undefined
      ? undefined
      : Array.isArray(substitutions)
      ? substitutions.map(String)
      : String(substitutions);
  try {
    const msg = api.getMessage(key, subs);
    return msg || key;
  } catch {
    return key;
  }
}

export function dispName(
  profileOrName: OmegaProfile | string | null | undefined,
  target?: OmegaTargetApi
): string {
  if (!profileOrName) return '';
  const name = typeof profileOrName === 'string' ? profileOrName : profileOrName.name;
  if (!name) return '';
  const api = target ?? getOmegaTarget();
  try {
    const localized = api.getMessage('profile_' + name);
    return localized || name;
  } catch {
    return name;
  }
}
