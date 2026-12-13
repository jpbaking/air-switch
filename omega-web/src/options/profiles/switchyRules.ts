import { tr } from '../../lib/i18n';
import { getOmegaPac } from '../../lib/pac';
import type { OmegaOptions, OmegaRule } from '../../lib/types';
import { profileByName } from '../helpers';

export interface SwitchyRuleList {
  detect(text: string): boolean | undefined;
  directReferenceSet(profile: { ruleList: string }): Record<string, string> | undefined;
  parseOmega(
    text: string,
    matchProfileName: string | null,
    defaultProfileName: string | null,
    args: { strict?: boolean; source?: boolean }
  ): OmegaRule[];
  compose(
    profile: { rules: OmegaRule[]; defaultProfileName: string },
    args?: { withResult?: boolean }
  ): string;
}

/** `OmegaPac.RuleList.Switchy` when OmegaPac is loaded. */
export function getSwitchyRuleList(): SwitchyRuleList | undefined {
  return getOmegaPac()?.RuleList.Switchy as unknown as SwitchyRuleList | undefined;
}

export interface RuleParseError {
  reason?: string;
  message: string;
}

export interface RuleParseResult {
  rules?: OmegaRule[];
  error?: RuleParseError;
}

interface RawParseError {
  reason?: string;
  args?: unknown[];
  sourceLineNo?: number;
  source?: string;
  message?: string;
}

function toParseError(raw: RawParseError): RuleParseError {
  let message = raw.message ?? String(raw.reason ?? raw);
  if (raw.reason) {
    const args = (raw.args ?? [raw.sourceLineNo, raw.source]).map((a) => String(a ?? ''));
    const key = 'ruleList_error_' + raw.reason;
    const translated = tr(key, args);
    if (translated && translated !== key) message = translated;
    else if (!raw.message) message = raw.reason;
  }
  return { reason: raw.reason, message };
}

/** Port of legacy `parseOmegaRules` from switch_profile.coffee. */
export function parseOmegaRules(
  code: string,
  options: OmegaOptions | null | undefined,
  { detect = false, requireResult = false }: { detect?: boolean; requireResult?: boolean } = {}
): RuleParseResult {
  const switchy = getSwitchyRuleList();
  if (!switchy) return { error: { reason: 'unavailable', message: 'OmegaPac is not loaded.' } };
  if (detect && !switchy.detect(code)) {
    return { error: { reason: 'notSwitchy', message: 'notSwitchy' } };
  }
  const refs = switchy.directReferenceSet({ ruleList: code });
  if (requireResult && !refs) return { error: toParseError({ reason: 'resultNotEnabled' }) };
  for (const name of Object.values(refs ?? {})) {
    if (!profileByName(name, options)) {
      return { error: toParseError({ reason: 'unknownProfile', args: [name] }) };
    }
  }
  try {
    return { rules: switchy.parseOmega(code, null, null, { strict: true, source: false }) };
  } catch (err) {
    return { error: toParseError(err as RawParseError) };
  }
}
