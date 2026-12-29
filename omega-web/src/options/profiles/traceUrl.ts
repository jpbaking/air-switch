import { getOmegaPac } from '../../lib/pac';
import type { OmegaCondition, OmegaOptions, OmegaProfile, OmegaRule, SwitchProfile } from '../../lib/types';
import { deepClone } from '../helpers';
import { conditionText } from './hiddenRules';

export interface TraceStep {
  profileName: string;
  /** Position in the profile's own rules, starting at 0. Rule lists have only `condition`. */
  ruleIndex?: number;
  condition?: string;
}

export interface UrlTrace {
  /** The address the rules see. */
  url: string;
  /** Chromium hides the path of encrypted addresses from the rules. */
  pathHidden: boolean;
  steps: TraceStep[];
  /** Like "PROXY host:port" or "DIRECT", or undefined if the profile's own PAC script decides. */
  result?: string;
}

type MatchResult = OmegaRule | [string, unknown?] | undefined;

/** Accepts what people type: "example.com" as well as a full address. */
export function parseTestUrl(input: string): URL | undefined {
  const text = input.trim();
  if (!text) return undefined;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : 'https://' + text);
    return /^(https?|wss?|ftp):$/.test(url.protocol) && url.hostname ? url : undefined;
  } catch {
    return undefined;
  }
}

/** Follows an address through the profiles, with the same code that switches the toolbar icon. */
export function traceUrl(
  input: string,
  profileName: string,
  options: OmegaOptions,
  seesFullUrl: boolean
): UrlTrace | undefined {
  const pac = getOmegaPac();
  const url = parseTestUrl(input);
  if (!pac || !url) return undefined;
  const pathHidden =
    !seesFullUrl && /^(https|wss):$/.test(url.protocol) && url.pathname + url.search !== '/';
  const seen = pathHidden ? `${url.protocol}//${url.host}/` : url.href;
  const request = pac.Conditions.requestFromUrl(seen);
  const trace: UrlTrace = { url: seen, pathHidden, steps: [] };
  // OmegaPac caches by revision, which edits that aren't saved yet don't change.
  const draft = deepClone(options);
  let profile: OmegaProfile | undefined = pac.Profiles.byName(profileName, draft);
  const visited = new Set<string>();
  while (profile && !visited.has(profile.name)) {
    visited.add(profile.name);
    if (profile.profileType === 'DirectProfile') return { ...trace, result: 'DIRECT' };
    // A rule without a value can't match yet, and OmegaPac can't read it.
    for (const rule of (profile as SwitchProfile).rules ?? []) {
      if (conditionText(rule.condition) === undefined) {
        rule.condition = { conditionType: 'FalseCondition' };
      }
    }
    const match = pac.Profiles.match(profile, request) as MatchResult;
    if (!match) return trace;
    if (!Array.isArray(match)) {
      const ruleIndex = ((profile as SwitchProfile).rules ?? []).indexOf(match);
      trace.steps.push({
        profileName: profile.name,
        ruleIndex: ruleIndex < 0 ? undefined : ruleIndex,
        condition: pac.Conditions.str(match.condition as OmegaCondition),
      });
      profile = pac.Profiles.byName(match.profileName, draft);
    } else if (match[0].startsWith('+')) {
      trace.steps.push({ profileName: profile.name });
      profile = pac.Profiles.byName(match[0].slice(1), draft);
    } else {
      trace.steps.push({ profileName: profile.name });
      return { ...trace, result: match[0] };
    }
  }
  return trace;
}
