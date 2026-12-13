import { getOmegaPac } from '../../lib/pac';
import { isProfileNameReserved, profileOrder } from '../../lib/profiles';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { getBuiltinProfiles, nameAsKey } from '../helpers';

/** Applies a mutation to the profile currently being edited (revision is bumped by the caller). */
export type ProfileMutator = (profile: OmegaProfile) => void;

export interface ProfileEditorProps {
  profile: OmegaProfile;
  onChange: (mutator: ProfileMutator) => void;
}

export const ruleListFormats = ['Switchy', 'AutoProxy'];

export const formatByType: Record<string, string> = {
  SwitchyRuleListProfile: 'Switchy',
  AutoProxyRuleListProfile: 'AutoProxy',
};

const INCLUSIVE_TYPES = new Set([
  'SwitchProfile',
  'VirtualProfile',
  'RuleListProfile',
  'SwitchyRuleListProfile',
  'AutoProxyRuleListProfile',
]);

function isFileUrl(url: unknown): boolean {
  return typeof url === 'string' && url.slice(0, 5).toUpperCase() === 'FILE:';
}

function isIncludable(profile: OmegaProfile): boolean {
  switch (profile.profileType) {
    case 'DirectProfile':
    case 'FixedProfile':
      return true;
    case 'PacProfile':
    case 'AutoDetectProfile':
      return !isFileUrl(profile.pacUrl);
    default:
      return INCLUSIVE_TYPES.has(profile.profileType);
  }
}

function directReferenceSet(profile: OmegaProfile): Record<string, string> {
  const refs: Record<string, string> = {};
  if (!INCLUSIVE_TYPES.has(profile.profileType)) return refs;
  const add = (name: unknown) => {
    if (typeof name === 'string') refs[nameAsKey(name)] = name;
  };
  if (profile.profileType === 'SwitchProfile' || profile.profileType === 'VirtualProfile') {
    add(profile.defaultProfileName);
    const rules = (profile as { rules?: Array<{ profileName: string }> }).rules ?? [];
    for (const rule of rules) add(rule.profileName);
  } else {
    add(profile.matchProfileName);
    add(profile.defaultProfileName);
  }
  return refs;
}

function eachProfile(
  options: OmegaOptions | null | undefined,
  cb: (key: string, profile: OmegaProfile) => void
) {
  for (const key of Object.keys(options ?? {})) {
    if (key.charAt(0) === '+') cb(key, (options as Record<string, OmegaProfile>)[key]);
  }
  for (const [key, profile] of Object.entries(getBuiltinProfiles())) cb(key, profile);
}

function fallbackReferencedBySet(
  name: string,
  options: OmegaOptions | null | undefined,
  out: Record<string, string> = {}
): Record<string, string> {
  const key = nameAsKey(name);
  eachProfile(options, (profKey, prof) => {
    if (!prof || out[profKey]) return;
    if (directReferenceSet(prof)[key]) {
      out[profKey] = prof.name;
      fallbackReferencedBySet(prof.name, options, out);
    }
  });
  return out;
}

/** `OmegaPac.Profiles.referencedBySet`, with a local fallback when OmegaPac is not loaded. */
export function referencedBySet(
  profile: OmegaProfile,
  options: OmegaOptions | null | undefined
): Record<string, string> {
  const pac = getOmegaPac();
  if (pac && options) return pac.Profiles.referencedBySet(profile, options);
  return fallbackReferencedBySet(profile.name, options);
}

/**
 * Equivalent of the legacy `options | profiles:profile` filter: the profiles that can be
 * selected as a result of `profile` without creating a circular reference.
 */
export function validResultProfiles(
  profile: OmegaProfile,
  options: OmegaOptions | null | undefined
): OmegaProfile[] {
  const pac = getOmegaPac();
  let result: OmegaProfile[];
  if (pac && options) {
    result = pac.Profiles.validResultProfilesFor(profile, options);
  } else {
    result = [];
    if (INCLUSIVE_TYPES.has(profile.profileType)) {
      const refs = fallbackReferencedBySet(profile.name, options);
      refs[nameAsKey(profile.name)] = profile.name;
      eachProfile(options, (key, prof) => {
        if (prof && !refs[key] && isIncludable(prof)) result.push(prof);
      });
    }
  }
  return result.filter((p) => !isProfileNameReserved(p.name)).sort(profileOrder);
}
