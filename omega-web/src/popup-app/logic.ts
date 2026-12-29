import { getVirtualTarget, isProfileNameHidden, isProfileNameReserved } from '../lib/profiles';
import type { OmegaProfile, RequestDomainInfo, RequestInfo } from '../lib/types';

export type ProfileMap = Record<string, OmegaProfile>;

export const CONDITION_TYPES = [
  'HostWildcardCondition',
  'HostRegexCondition',
  'UrlWildcardCondition',
  'UrlRegexCondition',
  'KeywordCondition',
] as const;

export type SuggestedConditionType = (typeof CONDITION_TYPES)[number];
export type ConditionSuggestion = Record<SuggestedConditionType, string>;

/** Hidden ("_") and reserved ("__") names are never listed in the popup. */
export function profilesByNames(names: string[] | undefined, available: ProfileMap): OmegaProfile[] {
  const result: OmegaProfile[] = [];
  for (const name of names ?? []) {
    const shown = !isProfileNameReserved(name) && !isProfileNameHidden(name);
    const profile = available['+' + name];
    if (shown && profile) result.push(profile);
  }
  return result;
}

export function getProfileTitle(profile: OmegaProfile | null | undefined, available: ProfileMap): string {
  let desc = '';
  let current: OmegaProfile | undefined = profile ?? undefined;
  const visited = new Set<string>();
  while (current) {
    desc = (current.desc as string | undefined) ?? '';
    if (visited.has(current.name)) break;
    visited.add(current.name);
    current = getVirtualTarget(current, available);
  }
  return desc;
}

function escapeDots(s: string): string {
  return s.replace(/\./g, '\\.');
}

/**
 * Returns pattern suggestions for each condition type. `subdomainLevel` cycles
 * through `0..subdomains.length`; the normalized level is returned so callers
 * can keep incrementing it.
 */
export function generateConditionSuggestion(
  domain: string,
  subdomain: string | undefined,
  subdomainLevel: number
): { suggestion: ConditionSuggestion; level: number } {
  let currentDomain = domain;
  let currentDomainEscaped = escapeDots(currentDomain);
  let domainLooksLikeIp = false;
  let level = subdomainLevel;

  if (currentDomain.indexOf(':') >= 0) {
    domainLooksLikeIp = true;
    if (currentDomain[0] !== '[') {
      currentDomain = '[' + currentDomain + ']';
    }
    currentDomainEscaped = escapeDots(currentDomain).replace(/\[/g, '\\[').replace(/\]/g, '\\]');
  } else if (/^(\d{1,3}\.){3}\d{1,3}$/.test(currentDomain)) {
    domainLooksLikeIp = true;
  }

  if (domainLooksLikeIp) {
    return {
      level,
      suggestion: {
        HostWildcardCondition: currentDomain,
        HostRegexCondition: '^' + currentDomainEscaped + '$',
        UrlWildcardCondition: '*://' + currentDomain + '/*',
        UrlRegexCondition: '://' + currentDomainEscaped + '(:\\d+)?/',
        KeywordCondition: currentDomain,
      },
    };
  }

  if (subdomain) {
    const parts = subdomain.split('.');
    level = level % (parts.length + 1);
    if (level > 0) {
      const kept = parts.slice(level - 1);
      kept.push(currentDomain);
      currentDomain = kept.join('.');
      currentDomainEscaped = escapeDots(currentDomain);
    }
  }

  return {
    level,
    suggestion: {
      HostWildcardCondition: '*.' + currentDomain,
      HostRegexCondition: '(^|\\.)' + currentDomainEscaped + '$',
      UrlWildcardCondition: '*://*.' + currentDomain + '/*',
      UrlRegexCondition: '://([^/.]+\\.)*' + currentDomainEscaped + '(:\\d+)?/',
      KeywordCondition: currentDomain,
    },
  };
}

interface SummaryItem {
  errorCount: number;
  baseDomain?: string;
  [key: string]: unknown;
}

/**
 * Summary mode groups failed hosts by base domain; detail mode lists every host.
 * Sorted by descending error count.
 */
export function generateDomainInfos(info: RequestInfo, summaryDetail: boolean): RequestDomainInfo[] {
  const source = (info.summary ?? {}) as Record<string, SummaryItem>;
  let summary: Record<string, SummaryItem> = {};
  if (summaryDetail) {
    for (const key of Object.keys(source)) summary[key] = { ...source[key] };
  } else {
    for (const key of Object.keys(source)) {
      const domainInfo = source[key];
      const base = domainInfo.baseDomain ?? key;
      const existing = summary[base];
      if (!existing) {
        summary[base] = { errorCount: domainInfo.errorCount, domain: base, baseDomain: base };
      } else {
        existing.errorCount += domainInfo.errorCount;
      }
    }
  }
  const domains: RequestDomainInfo[] = Object.keys(summary).map((domain) => ({
    ...summary[domain],
    domain,
    errorCount: summary[domain].errorCount,
  }));
  domains.sort((a, b) => b.errorCount - a.errorCount);
  return domains;
}

export type ShortcutHandler =
  | { kind: 'move'; dir: -1 | 1 }
  | { kind: 'menu'; open: boolean }
  | { kind: 'shortcut'; name: string }
  | { kind: 'help' }
  | { kind: 'profile'; index: number };

/** Keyboard map mirroring the legacy popup.coffee `shortcutKeys`. */
export function shortcutForKey(key: string): ShortcutHandler | undefined {
  switch (key) {
    case 'ArrowUp':
    case 'k':
    case 'K':
      return { kind: 'move', dir: -1 };
    case 'ArrowDown':
    case 'j':
    case 'J':
      return { kind: 'move', dir: 1 };
    case 'ArrowRight':
    case 'l':
    case 'L':
      return { kind: 'menu', open: true };
    case 'ArrowLeft':
    case 'h':
    case 'H':
      return { kind: 'menu', open: false };
    case '0':
      return { kind: 'shortcut', name: '+direct' };
    case 's':
    case 'S':
      return { kind: 'shortcut', name: '+system' };
    case '/':
    case '?':
      return { kind: 'help' };
    case 'e':
    case 'E':
      return { kind: 'shortcut', name: 'external' };
    case 'a':
    case 'A':
    case '+':
    case '=':
      return { kind: 'shortcut', name: 'addRule' };
    case 't':
    case 'T':
      return { kind: 'shortcut', name: 'tempRule' };
    case 'o':
    case 'O':
      return { kind: 'shortcut', name: 'option' };
    case 'r':
    case 'R':
      return { kind: 'shortcut', name: 'requestInfo' };
    default:
      if (/^[1-9]$/.test(key)) return { kind: 'profile', index: Number(key) - 1 };
      return undefined;
  }
}

export const SHORTCUT_HELP_KEYS: Record<string, string> = {
  '+direct': '0',
  '+system': 'S',
  external: 'E',
  addRule: 'A',
  tempRule: 'T',
  option: 'O',
  requestInfo: 'R',
};

/** Opens the Network Monitor for the tab the popup belongs to. */
export async function openNetworkInspector(): Promise<void> {
  const chromeApi = (globalThis as { chrome?: any }).chrome;
  if (!chromeApi?.runtime?.getURL || !chromeApi?.tabs?.create) return;
  const [tab] = await chromeApi.tabs.query({ active: true, lastFocusedWindow: true });
  const search = tab?.id === undefined ? '' : `?tabId=${tab.id}`;
  chromeApi.tabs.create({ url: chromeApi.runtime.getURL('popup/network/index.html' + search) });
}
