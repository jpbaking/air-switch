import { saveAs } from 'file-saver';
import { getOmegaPac } from '../lib/pac';
import { dispName } from '../lib/i18n';
import { isProfileNameHidden, isProfileNameReserved, profileOrder } from '../lib/profiles';
import type { OmegaOptions, OmegaProfile } from '../lib/types';

export const fallbackBuiltinProfiles: Record<string, OmegaProfile> = {
  '+direct': { name: 'direct', profileType: 'DirectProfile', color: '#aaaaaa', builtin: true },
  '+system': { name: 'system', profileType: 'SystemProfile', color: '#000000', builtin: true },
};

export function getBuiltinProfiles(): Record<string, OmegaProfile> {
  return getOmegaPac()?.Profiles.builtinProfiles ?? fallbackBuiltinProfiles;
}

export function deepClone<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function nameAsKey(name: string): string {
  return '+' + name;
}

export function profileByName(
  name: string | null | undefined,
  options: OmegaOptions | null | undefined
): OmegaProfile | undefined {
  if (!name) return undefined;
  const pac = getOmegaPac();
  if (pac) {
    try {
      return pac.Profiles.byName(name, options);
    } catch {
      // fall through to local lookup
    }
  }
  const key = nameAsKey(name);
  const builtin = getBuiltinProfiles()[key];
  if (builtin) return builtin;
  return options ? (options[key] as OmegaProfile | undefined) : undefined;
}

/** Equivalent of the legacy `profiles` filter. */
export function filterProfiles(
  options: OmegaOptions | null | undefined,
  filter: 'all' | 'sorted' | 'visible'
): OmegaProfile[] {
  if (!options) return [];
  let result: OmegaProfile[] = [];
  for (const key of Object.keys(options)) {
    if (key.charAt(0) === '+') result.push(options[key] as OmegaProfile);
  }
  result = result.filter((p) => p && typeof p.name === 'string');
  if (filter === 'all') {
    result = result.filter((p) => !isProfileNameHidden(p.name));
    result = result.concat(Object.values(getBuiltinProfiles()));
  } else {
    result = result.filter((p) => !isProfileNameReserved(p.name));
  }
  if (filter === 'sorted') result.sort(profileOrder);
  return result;
}

export function downloadFile(blob: Blob, filename: string): void {
  saveAs(blob, filename, { autoBom: false });
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** HTML snippet used as a substitution inside translated help strings. */
export function profileInlineHtml(profile: OmegaProfile | string | null | undefined): string {
  return `<span class="as-profile-inline">${escapeHtml(dispName(profile))}</span>`;
}

export function isExperimentalBrowser(): boolean {
  const b = (globalThis as { browser?: { proxy?: { register?: unknown; registerProxyScript?: unknown } } })
    .browser;
  return !!(b?.proxy?.register || b?.proxy?.registerProxyScript);
}

export function updateRevision(profile: OmegaProfile): void {
  const pac = getOmegaPac();
  if (pac) {
    pac.Profiles.updateRevision(profile);
  } else {
    profile.revision = Date.now().toString(16);
  }
}
