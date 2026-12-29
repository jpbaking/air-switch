import { getOmegaPac, type ParsedIp } from '../../lib/pac';
import type { OmegaCondition, OmegaRule } from '../../lib/types';

const MATCHES_ALL = /^\*+$/;

function hostPatterns(condition: OmegaCondition): string[] {
  return (condition.pattern ?? '')
    .split('|')
    .filter(Boolean)
    .map((pattern) => (pattern.startsWith('.') ? '*' + pattern : pattern));
}

const NEEDS_PATTERN = /^(HostWildcard|HostRegex|UrlWildcard|UrlRegex|Keyword|Bypass)Condition$/;

/**
 * The condition as text, or undefined while a value is missing: a new rule has none yet, nor has one
 * whose type was just changed. OmegaPac expects complete conditions and can throw on others.
 */
export function conditionText(condition: OmegaCondition): string | undefined {
  // The other types can still hold the pattern of the type the rule had before.
  const needsPattern = NEEDS_PATTERN.test(condition.conditionType);
  if (needsPattern && !condition.pattern) return undefined;
  const conditions = getOmegaPac()?.Conditions;
  const text = conditions?.str(condition);
  // Typed halfway, or from a file made elsewhere.
  if (condition.conditionType === 'IpCondition' && !conditions?.parseIp(`${condition.ip}/${condition.prefixLength}`)) {
    return undefined;
  }
  // Like "HostLevels: undefined~undefined".
  return !needsPattern && /undefined|NaN/.test(text ?? '') ? undefined : text;
}

/** Remembers the host patterns of earlier rules, to find those that include a later pattern. */
class HostIndex {
  private exact = new Map<string, number[]>();
  /** "*.example.com": the domain and everything below it. */
  private domain = new Map<string, number[]>();
  /** "**.example.com": only what is below the domain. */
  private below = new Map<string, number[]>();

  add(pattern: string, index: number): void {
    const put = (map: Map<string, number[]>, key: string) => {
      const list = map.get(key);
      if (list) list.push(index);
      else map.set(key, [index]);
    };
    put(this.exact, pattern);
    const [, stars, rest] = /^(\*\*?)\.([^*?]+)$/.exec(pattern) ?? [];
    if (rest) put(stars === '*' ? this.domain : this.below, rest);
  }

  including(pattern: string): Set<number> {
    const found = new Set(this.exact.get(pattern));
    const collect = (list?: number[]) => list?.forEach((index) => found.add(index));
    collect(this.domain.get(pattern));
    for (let dot = pattern.indexOf('.'); dot >= 0; dot = pattern.indexOf('.', dot + 1)) {
      const parent = pattern.slice(dot + 1);
      collect(this.domain.get(parent));
      if (pattern !== '*.' + parent) collect(this.below.get(parent));
    }
    return found;
  }
}

function ipIncludes(outer: ParsedIp, inner: ParsedIp): boolean {
  return !!outer.v4 === !!inner.v4 && inner.isInSubnet(outer);
}

/**
 * Finds rules that can never match, because an earlier rule matches everything they do. Maps their
 * index to that of the earlier rule. Only reports certain cases; a missing entry proves nothing.
 */
export function findHiddenRules(rules: OmegaRule[]): Map<number, number> {
  const hidden = new Map<number, number>();
  const conditions = getOmegaPac()?.Conditions;
  if (!conditions) return hidden;
  const texts = new Map<string, number>();
  const hosts = new HostIndex();
  const ips: Array<[ParsedIp, number]> = [];
  let matchesAll: number | undefined;

  rules.forEach(({ condition }, index) => {
    const { conditionType } = condition;
    if (conditionType === 'FalseCondition' || conditionType === 'NeverCondition') return;
    const text = conditionText(condition);
    if (text === undefined) return;
    const candidates = [matchesAll, texts.get(text)];
    const isHost = conditionType === 'HostWildcardCondition';
    const patterns = isHost ? hostPatterns(condition) : [];
    const ip =
      conditionType === 'IpCondition'
        ? conditions.parseIp(`${condition.ip}/${condition.prefixLength}`)
        : null;

    if (patterns.length > 0) {
      const [first, ...others] = patterns.map((pattern) => hosts.including(pattern));
      candidates.push(...[...first].filter((i) => others.every((set) => set.has(i))));
    }
    if (ip) candidates.push(ips.find(([outer]) => ipIncludes(outer, ip))?.[1]);

    const by = candidates.filter((i) => i !== undefined);
    if (by.length > 0) {
      hidden.set(index, Math.min(...by));
      return; // Whatever this rule includes, the earlier one does too.
    }
    texts.set(text, index);
    patterns.forEach((pattern) => hosts.add(pattern, index));
    if (ip) ips.push([ip, index]);
    if (
      conditionType === 'TrueCondition' ||
      patterns.some((pattern) => MATCHES_ALL.test(pattern)) ||
      (conditionType === 'UrlWildcardCondition' && MATCHES_ALL.test(condition.pattern ?? ''))
    ) {
      matchesAll ??= index;
    }
  });
  return hidden;
}
