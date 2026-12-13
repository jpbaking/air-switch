import type { OmegaOptions, OmegaProfile } from './types';

export const profileColors: string[] = [
  '#9ce',
  '#9d9',
  '#fa8',
  '#fe9',
  '#d497ee',
  '#47b',
  '#5b5',
  '#d63',
  '#ca0',
];

export const profileColorPalette: string[][] = [
  ['#9ce', '#9d9', '#fa8'],
  ['#fe9', '#d497ee', '#47b'],
  ['#5b5', '#d63', '#ca0'],
];

const ORDER_FOR_TYPE: Record<string, number> = {
  FixedProfile: -2000,
  PacProfile: -1000,
  VirtualProfile: 1000,
  SwitchProfile: 2000,
  RuleListProfile: 3000,
};

export const ATTACHED_PREFIX = '__ruleListOf_';

export function getAttachedName(name: string): string {
  return ATTACHED_PREFIX + name;
}

export function getParentName(name: string): string | undefined {
  if (name.startsWith(ATTACHED_PREFIX)) {
    return name.slice(ATTACHED_PREFIX.length);
  }
  return undefined;
}

export function isProfileNameHidden(name: string): boolean {
  return name.startsWith('_');
}

export function isProfileNameReserved(name: string): boolean {
  return name.startsWith('__');
}

export function profileOrder(a: OmegaProfile, b: OmegaProfile): number {
  const diff = (ORDER_FOR_TYPE[a.profileType] | 0) - (ORDER_FOR_TYPE[b.profileType] | 0);
  if (diff !== 0) return diff;
  if (a.name === b.name) return 0;
  return a.name < b.name ? -1 : 1;
}

export function getVirtualTarget(
  profile: OmegaProfile | null | undefined,
  options?: OmegaOptions | Record<string, OmegaProfile> | null
): OmegaProfile | undefined {
  if (!profile || profile.profileType !== 'VirtualProfile' || !options) {
    return undefined;
  }
  const targetName = profile.defaultProfileName;
  if (!targetName) return undefined;
  const candidate = (options as Record<string, unknown>)['+' + targetName];
  return candidate as OmegaProfile | undefined;
}

export function getProfileColor(
  profile: OmegaProfile | null | undefined,
  options?: OmegaOptions | Record<string, OmegaProfile> | null
): string | undefined {
  let current = profile ?? undefined;
  let color: string | undefined;
  const visited = new Set<string>();
  while (current) {
    color = color ?? current.color;
    if (current.name && visited.has(current.name)) break;
    if (current.name) visited.add(current.name);
    current = getVirtualTarget(current, options);
  }
  return color;
}

export function getSortedCustomProfiles(
  options: OmegaOptions | null | undefined,
  includeHidden = false
): OmegaProfile[] {
  if (!options) return [];
  const result: OmegaProfile[] = [];
  for (const key of Object.keys(options)) {
    if (!key.startsWith('+')) continue;
    const profile = options[key] as OmegaProfile | undefined;
    if (!profile || !profile.name) continue;
    if (!includeHidden && isProfileNameHidden(profile.name)) continue;
    result.push(profile);
  }
  return result.sort(profileOrder);
}

export function isValidNewProfileName(
  name: string,
  options: OmegaOptions | null | undefined
): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (isProfileNameReserved(trimmed) || isProfileNameHidden(trimmed)) return false;
  if (trimmed === 'direct' || trimmed === 'system') return false;
  if (options && Object.prototype.hasOwnProperty.call(options, '+' + trimmed)) {
    return false;
  }
  return true;
}
