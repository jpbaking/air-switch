/**
 * Agent tests for omega-web/src/popup-app: logic.ts, ProxyNotControllableView.tsx,
 * RequestInfoView.tsx, AddRuleView.tsx, PopupMenuView.tsx, PopupApp.tsx and
 * main.tsx (entry). Main code is correct by definition: quirky behavior is
 * asserted as-is and noted in agentic-test-plan.md. Production code and user
 * tests are never modified; the read-only message helper is imported from
 * src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createFallbackOmegaTarget, OmegaTargetProvider } from '../../lib/omegaTarget';
import type { OmegaProfile, OmegaTargetApi, PageInfo, RequestInfo } from '../../lib/types';
import { testGetMessage } from '../options/utils';
import {
  CONDITION_TYPES,
  SHORTCUT_HELP_KEYS,
  generateConditionSuggestion,
  generateDomainInfos,
  getProfileTitle,
  openNetworkInspector,
  profilesByNames,
  shortcutForKey,
} from '../../popup-app/logic';
import { PopupApp, optionsHash, type PopupAppProps, type PopupData } from '../../popup-app/PopupApp';
import { PopupMenuView, isExternalNameValid } from '../../popup-app/PopupMenuView';
import { AddRuleView, type AddRuleDraft } from '../../popup-app/AddRuleView';
import { RequestInfoView } from '../../popup-app/RequestInfoView';
import { ProxyNotControllableView } from '../../popup-app/ProxyNotControllableView';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const direct: OmegaProfile = {
  name: 'direct',
  profileType: 'DirectProfile',
  builtin: true,
  color: '#aaa',
};
const system: OmegaProfile = {
  name: 'system',
  profileType: 'SystemProfile',
  builtin: true,
  color: '#000',
};
const work: OmegaProfile = { name: 'work', profileType: 'FixedProfile', color: '#47b', bypassList: [] };
const auto: OmegaProfile = {
  name: 'auto',
  profileType: 'SwitchProfile',
  color: '#9d9',
  defaultProfileName: 'direct',
  validResultProfiles: ['direct', 'work', '__ruleListOf_auto'] as unknown as OmegaProfile[],
};
const ruleListOfAuto: OmegaProfile = { name: '__ruleListOf_auto', profileType: 'RuleListProfile' };

const profiles: Record<string, OmegaProfile> = {
  '+direct': direct,
  '+system': system,
  '+work': work,
  '+auto': auto,
  '+__ruleListOf_auto': ruleListOfAuto,
};

const examplePage: PageInfo = {
  url: 'https://www.example.com/',
  domain: 'example.com',
  subdomain: 'www',
  tempRuleProfileName: undefined,
};

const requestInfo: RequestInfo = {
  errorCount: 8,
  domains: [],
  summary: {
    '*.a.example.com': { errorCount: 2, baseDomain: '*.example.com' },
    '*.b.example.com': { errorCount: 1, baseDomain: '*.example.com' },
    '*.cdn.net': { errorCount: 5, baseDomain: '*.cdn.net' },
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface PopupSetup {
  state?: Record<string, unknown>;
  pageInfo?: PageInfo | null;
  getMessage?: OmegaTargetApi['getMessage'];
}

function makePopupTarget(setup: PopupSetup = {}) {
  const store: Record<string, unknown> = {
    availableProfiles: profiles,
    currentProfileName: 'auto',
    isSystemProfile: false,
    validResultProfiles: ['direct', 'work'],
    refreshOnProfileChange: false,
    externalProfile: null,
    proxyNotControllable: null,
    lastProfileNameForCondition: undefined,
    currentProfileCanAddRule: true,
    customCss: '',
    ...setup.state,
  };
  let requestInfoCallback: ((info: RequestInfo) => void) | null = null;
  const target = createFallbackOmegaTarget();
  target.getMessage = setup.getMessage ?? testGetMessage;
  target.state = vi.fn((names: string | string[], value?: unknown) => {
    if (value !== undefined && typeof names === 'string') {
      store[names] = value;
      return Promise.resolve(value);
    }
    if (Array.isArray(names)) return Promise.resolve(names.map((n) => store[n]));
    return Promise.resolve(store[names]);
  }) as unknown as OmegaTargetApi['state'];
  target.applyProfile = vi.fn(() => Promise.resolve());
  target.applyProfileNoReply = vi.fn();
  target.addTempRule = vi.fn(() => Promise.resolve());
  target.addCondition = vi.fn(() => Promise.resolve());
  target.addProfile = vi.fn(() => Promise.resolve());
  target.setDefaultProfile = vi.fn(() => Promise.resolve());
  target.refreshActivePage = vi.fn(() => Promise.resolve());
  target.openOptions = vi.fn(() => Promise.resolve());
  target.openManage = vi.fn();
  target.getActivePageInfo = vi.fn(() => Promise.resolve(setup.pageInfo ?? null));
  target.setRequestInfoCallback = vi.fn((cb) => {
    requestInfoCallback = cb;
  });
  return {
    target,
    store,
    emitRequestInfo: (info: RequestInfo) => act(() => requestInfoCallback?.(info)),
  };
}

function renderPopup(target: OmegaTargetApi, hash = '', overrides: Partial<PopupAppProps> = {}) {
  const closeWindow = vi.fn();
  const navigate = vi.fn();
  const inspectNetwork = vi.fn();
  window.OmegaTargetWeb = target;
  const utils = render(
    <OmegaTargetProvider target={target}>
      <PopupApp
        hash={hash}
        closeWindow={closeWindow}
        navigate={navigate}
        inspectNetwork={inspectNetwork}
        {...overrides}
      />
    </OmegaTargetProvider>
  );
  return { ...utils, closeWindow, navigate, inspectNetwork };
}

/** Renders a standalone popup view with the target available to tr/dispName. */
function renderView(ui: React.ReactElement, target: OmegaTargetApi) {
  window.OmegaTargetWeb = target;
  return render(
    <OmegaTargetProvider target={target}>{ui}</OmegaTargetProvider>
  );
}

const waitMenu = () => screen.findByRole('button', { name: /popup_showOptions/ });

afterEach(() => {
  cleanup();
  delete window.OmegaTargetWeb;
  document.querySelectorAll('style.om-style').forEach((el) => el.remove());
});

// ---------------------------------------------------------------------------
// logic.ts
// ---------------------------------------------------------------------------

describe('logic.ts — profilesByNames', () => {
  it('lists existing profiles in name order, skipping unknown names', () => {
    expect(profilesByNames(undefined, profiles)).toEqual([]);
    expect(profilesByNames([], profiles)).toEqual([]);
    expect(profilesByNames(['work', 'missing', 'direct'], profiles)).toEqual([work, direct]);
  });

  it('hides both __-reserved and _-hidden names', () => {
    const staff: OmegaProfile = { name: '_staff', profileType: 'FixedProfile', color: '#123' };
    const map = { ...profiles, '+_staff': staff };
    expect(profilesByNames(['__ruleListOf_auto', '_staff', 'auto'], map)).toEqual([auto]);
  });
});

describe('logic.ts — getProfileTitle', () => {
  it('returns the description of the last profile in a virtual chain', () => {
    const virtualProfile: OmegaProfile = {
      name: 'virtual',
      profileType: 'VirtualProfile',
      defaultProfileName: 'work',
      desc: 'virtual desc',
    };
    const workWithDesc: OmegaProfile = { ...work, desc: 'work desc' };
    const map = { '+virtual': virtualProfile, '+work': workWithDesc };
    expect(getProfileTitle(virtualProfile, map)).toBe('work desc');
  });

  it('returns an empty title for null/undefined profiles', () => {
    expect(getProfileTitle(null, profiles)).toBe('');
    expect(getProfileTitle(undefined, {})).toBe('');
  });

  it('keeps the current description when the virtual target is missing', () => {
    const orphan: OmegaProfile = {
      name: 'orphan',
      profileType: 'VirtualProfile',
      defaultProfileName: 'nowhere',
      desc: 'orphan desc',
    };
    expect(getProfileTitle(orphan, profiles)).toBe('orphan desc');
  });

  it('breaks on virtual cycles instead of looping forever', () => {
    const a: OmegaProfile = { name: 'a', profileType: 'VirtualProfile', defaultProfileName: 'b', desc: 'a desc' };
    const b: OmegaProfile = { name: 'b', profileType: 'VirtualProfile', defaultProfileName: 'a', desc: 'b desc' };
    // The loop re-reads a's desc, then breaks on the visited set.
    expect(getProfileTitle(a, { '+a': a, '+b': b })).toBe('a desc');
  });
});

describe('logic.ts — generateConditionSuggestion', () => {
  it('suggests wildcard/regex patterns for plain domains', () => {
    const { suggestion, level } = generateConditionSuggestion('example.com', undefined, 0);
    expect(level).toBe(0);
    expect(suggestion).toEqual({
      HostWildcardCondition: '*.example.com',
      HostRegexCondition: '(^|\\.)example\\.com$',
      UrlWildcardCondition: '*://*.example.com/*',
      UrlRegexCondition: '://([^/.]+\\.)*example\\.com(:\\d+)?/',
      KeywordCondition: 'example.com',
    });
  });

  it('cycles subdomain levels and returns the normalized level', () => {
    expect(generateConditionSuggestion('example.com', 'a.b', 0).suggestion.HostWildcardCondition).toBe(
      '*.example.com'
    );
    expect(generateConditionSuggestion('example.com', 'a.b', 1).suggestion.HostWildcardCondition).toBe(
      '*.a.b.example.com'
    );
    expect(generateConditionSuggestion('example.com', 'a.b', 2).suggestion.HostWildcardCondition).toBe(
      '*.b.example.com'
    );
    expect(generateConditionSuggestion('example.com', 'a.b', 3).level).toBe(0);
    expect(generateConditionSuggestion('example.com', 'a.b', 4).level).toBe(1);
    expect(generateConditionSuggestion('example.com', 'a.b', 4).suggestion.HostWildcardCondition).toBe(
      '*.a.b.example.com'
    );
  });

  it('treats IPv4 addresses as IPs and hostnames ending in digits as normal hostnames', () => {
    const { suggestion, level } = generateConditionSuggestion('10.0.0.1', 'www', 3);
    expect(level).toBe(3);
    expect(suggestion.HostWildcardCondition).toBe('10.0.0.1');
    expect(suggestion.HostRegexCondition).toBe('^10\\.0\\.0\\.1$');
    expect(suggestion.UrlWildcardCondition).toBe('*://10.0.0.1/*');
    expect(suggestion.UrlRegexCondition).toBe('://10\\.0\\.0\\.1(:\\d+)?/');
    expect(suggestion.KeywordCondition).toBe('10.0.0.1');

    const host = generateConditionSuggestion('server1', undefined, 0);
    expect(host.suggestion.HostWildcardCondition).toBe('*.server1');
    expect(host.suggestion.HostRegexCondition).toBe('(^|\\.)server1$');
  });

  it('brackets IPv6-like hosts containing a colon and escapes the brackets', () => {
    const bare = generateConditionSuggestion('::1', undefined, 0);
    expect(bare.suggestion.HostWildcardCondition).toBe('[::1]');
    expect(bare.suggestion.HostRegexCondition).toBe('^\\[::1\\]$');
    expect(bare.suggestion.UrlWildcardCondition).toBe('*://[::1]/*');
    expect(bare.suggestion.UrlRegexCondition).toBe('://\\[::1\\](:\\d+)?/');
    expect(bare.suggestion.KeywordCondition).toBe('[::1]');
  });

  it('keeps already-bracketed IPv6 hosts wrapped and escapes brackets in regexes', () => {
    const bracketed = generateConditionSuggestion('[fe80::1]', undefined, 0);
    expect(bracketed.suggestion.HostWildcardCondition).toBe('[fe80::1]');
    expect(bracketed.suggestion.HostRegexCondition).toBe('^\\[fe80::1\\]$');
    expect(bracketed.suggestion.UrlWildcardCondition).toBe('*://[fe80::1]/*');
    expect(bracketed.suggestion.UrlRegexCondition).toBe('://\\[fe80::1\\](:\\d+)?/');
  });
});

describe('logic.ts — generateDomainInfos', () => {
  const info: RequestInfo = {
    errorCount: 12,
    domains: [],
    summary: {
      '*.a.example.com': { errorCount: 2, baseDomain: '*.example.com' },
      '*.b.example.com': { errorCount: 1, baseDomain: '*.example.com' },
      '*.cdn.net': { errorCount: 5, baseDomain: '*.cdn.net' },
      'plain.host': { errorCount: 4 },
    },
  };

  it('groups by base domain, summing counts, sorted by descending error count', () => {
    expect(generateDomainInfos(info, false).map((d) => [d.domain, d.errorCount])).toEqual([
      ['*.cdn.net', 5],
      ['plain.host', 4],
      ['*.example.com', 3],
    ]);
    // Entries without a baseDomain fall back to their own key.
    expect(generateDomainInfos(info, false)[1]).toEqual({
      errorCount: 4,
      domain: 'plain.host',
      baseDomain: 'plain.host',
    });
  });

  it('lists every host in detail mode, keeping the original fields', () => {
    const detail = generateDomainInfos(info, true);
    expect(detail.map((d) => [d.domain, d.errorCount])).toEqual([
      ['*.cdn.net', 5],
      ['plain.host', 4],
      ['*.a.example.com', 2],
      ['*.b.example.com', 1],
    ]);
    expect(detail[2]).toEqual({
      errorCount: 2,
      baseDomain: '*.example.com',
      domain: '*.a.example.com',
    });
  });

  it('returns an empty list when there is no summary', () => {
    expect(generateDomainInfos({ errorCount: 0, domains: [] }, false)).toEqual([]);
    expect(generateDomainInfos({ errorCount: 0, domains: [] }, true)).toEqual([]);
  });
});

describe('logic.ts — shortcutForKey', () => {
  it('maps movement, help and named shortcuts in both cases', () => {
    expect(shortcutForKey('ArrowUp')).toEqual({ kind: 'move', dir: -1 });
    expect(shortcutForKey('k')).toEqual({ kind: 'move', dir: -1 });
    expect(shortcutForKey('K')).toEqual({ kind: 'move', dir: -1 });
    expect(shortcutForKey('ArrowDown')).toEqual({ kind: 'move', dir: 1 });
    expect(shortcutForKey('j')).toEqual({ kind: 'move', dir: 1 });
    expect(shortcutForKey('J')).toEqual({ kind: 'move', dir: 1 });
    expect(shortcutForKey('/')).toEqual({ kind: 'help' });
    expect(shortcutForKey('?')).toEqual({ kind: 'help' });
    expect(shortcutForKey('0')).toEqual({ kind: 'shortcut', name: '+direct' });
    expect(shortcutForKey('s')).toEqual({ kind: 'shortcut', name: '+system' });
    expect(shortcutForKey('S')).toEqual({ kind: 'shortcut', name: '+system' });
    expect(shortcutForKey('e')).toEqual({ kind: 'shortcut', name: 'external' });
    expect(shortcutForKey('E')).toEqual({ kind: 'shortcut', name: 'external' });
    expect(shortcutForKey('a')).toEqual({ kind: 'shortcut', name: 'addRule' });
    expect(shortcutForKey('A')).toEqual({ kind: 'shortcut', name: 'addRule' });
    expect(shortcutForKey('+')).toEqual({ kind: 'shortcut', name: 'addRule' });
    expect(shortcutForKey('=')).toEqual({ kind: 'shortcut', name: 'addRule' });
    expect(shortcutForKey('t')).toEqual({ kind: 'shortcut', name: 'tempRule' });
    expect(shortcutForKey('T')).toEqual({ kind: 'shortcut', name: 'tempRule' });
    expect(shortcutForKey('o')).toEqual({ kind: 'shortcut', name: 'option' });
    expect(shortcutForKey('O')).toEqual({ kind: 'shortcut', name: 'option' });
    expect(shortcutForKey('r')).toEqual({ kind: 'shortcut', name: 'requestInfo' });
    expect(shortcutForKey('R')).toEqual({ kind: 'shortcut', name: 'requestInfo' });
  });

  it('maps digit keys to zero-based profile indexes and rejects everything else', () => {
    for (let i = 1; i <= 9; i++) {
      expect(shortcutForKey(String(i))).toEqual({ kind: 'profile', index: i - 1 });
    }
    expect(shortcutForKey('x')).toBeUndefined();
    expect(shortcutForKey('')).toBeUndefined();
    expect(shortcutForKey('01')).toBeUndefined();
    expect(shortcutForKey('10')).toBeUndefined();
  });
});

describe('logic.ts — openNetworkInspector', () => {
  type ChromeGlobal = { chrome?: unknown };
  const originalChrome = (globalThis as ChromeGlobal).chrome;

  afterEach(() => {
    if (originalChrome === undefined) delete (globalThis as ChromeGlobal).chrome;
    else (globalThis as ChromeGlobal).chrome = originalChrome;
  });

  it('opens the network inspector for the active tab', () => {
    const create = vi.fn();
    (globalThis as ChromeGlobal).chrome = {
      runtime: { getURL: vi.fn((path: string) => 'chrome-extension://abc/' + path) },
      tabs: { create },
    };
    openNetworkInspector('?activeTabId=42');
    expect(create).toHaveBeenCalledWith({
      url: 'chrome-extension://abc/popup/network/index.html?tabId=42',
    });
  });

  it('omits tabId when activeTabId is missing', () => {
    const create = vi.fn();
    (globalThis as ChromeGlobal).chrome = {
      runtime: { getURL: (path: string) => path },
      tabs: { create },
    };
    openNetworkInspector('?other=1');
    expect(create).toHaveBeenCalledWith({ url: 'popup/network/index.html' });
  });

  it('does nothing without a usable chrome API', () => {
    delete (globalThis as ChromeGlobal).chrome;
    expect(() => openNetworkInspector('?activeTabId=1')).not.toThrow();
    (globalThis as ChromeGlobal).chrome = { runtime: {}, tabs: {} };
    expect(() => openNetworkInspector('?activeTabId=1')).not.toThrow();
    (globalThis as ChromeGlobal).chrome = { runtime: { getURL: () => '' } };
    expect(() => openNetworkInspector('?activeTabId=1')).not.toThrow();
    (globalThis as ChromeGlobal).chrome = { runtime: { getURL: () => '' }, tabs: {} };
    expect(() => openNetworkInspector('?activeTabId=1')).not.toThrow();
  });
});

describe('logic.ts — constants', () => {
  it('exposes the condition types and the shortcut help keys', () => {
    expect(CONDITION_TYPES).toEqual([
      'HostWildcardCondition',
      'HostRegexCondition',
      'UrlWildcardCondition',
      'UrlRegexCondition',
      'KeywordCondition',
    ]);
    expect(SHORTCUT_HELP_KEYS).toEqual({
      '+direct': '0',
      '+system': 'S',
      external: 'E',
      addRule: 'A',
      tempRule: 'T',
      option: 'O',
      requestInfo: 'R',
    });
  });
});

// ---------------------------------------------------------------------------
// ProxyNotControllableView
// ---------------------------------------------------------------------------

describe('ProxyNotControllableView', () => {
  it('shows the reason-specific title and details when available', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key: string) =>
      key === 'popup_proxyNotControllableDetails_policy' ? 'Policy details' : '';
    renderView(
      <ProxyNotControllableView reason="policy" onCancel={vi.fn()} onManage={vi.fn()} />,
      target
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('popup_proxyNotControllable_policy')).toBeInTheDocument();
    expect(screen.getByText('Policy details')).toBeInTheDocument();
  });

  it('falls back to the generic details when the specific message is empty', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = () => '';
    renderView(
      <ProxyNotControllableView reason="unknown" onCancel={vi.fn()} onManage={vi.fn()} />,
      target
    );
    expect(screen.getByText('popup_proxyNotControllable_unknown')).toBeInTheDocument();
    expect(screen.getByText('popup_proxyNotControllableDetails')).toBeInTheDocument();
  });

  it('falls back to the generic details when getMessage throws', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = () => {
      throw new Error('boom');
    };
    renderView(
      <ProxyNotControllableView reason="policy" onCancel={vi.fn()} onManage={vi.fn()} />,
      target
    );
    // detailsMessage swallows the error; tr() also falls back to the key.
    expect(screen.getByText('popup_proxyNotControllable_policy')).toBeInTheDocument();
    expect(screen.getByText('popup_proxyNotControllableDetails')).toBeInTheDocument();
  });

  it('fires the cancel and manage callbacks', () => {
    const onCancel = vi.fn();
    const onManage = vi.fn();
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(
      <ProxyNotControllableView reason="policy" onCancel={onCancel} onManage={onManage} />,
      target
    );
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onManage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'popup_proxyNotControllableManage' }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// RequestInfoView
// ---------------------------------------------------------------------------

const basePopupData: PopupData = {
  availableProfiles: profiles,
  currentProfileName: 'auto',
  currentProfile: auto,
  isSystemProfile: false,
  validResultProfiles: [direct, work],
  externalProfile: null,
  builtinProfiles: [direct, system],
  customProfiles: [work, auto],
  defaultChoices: { auto: [direct, work] },
};

function makeRequestInfoProps(overrides: Partial<Parameters<typeof RequestInfoView>[0]> = {}) {
  return {
    data: basePopupData,
    canAddRule: true,
    requestInfo: null,
    domainsForCondition: {},
    onToggleDomain: vi.fn(),
    profileForDomains: 'direct',
    onChangeProfile: vi.fn(),
    onToggleSummaryDetail: vi.fn(),
    onInspectNetwork: vi.fn(),
    onCancel: vi.fn(),
    onAddTempCondition: vi.fn(),
    onAddCondition: vi.fn(),
    onConfigureMonitor: vi.fn(),
    ...overrides,
  };
}

describe('RequestInfoView', () => {
  it('renders the add-condition heading with the current profile and an empty domain list', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<RequestInfoView {...makeRequestInfoProps()} />, target);
    expect(screen.getByText('popup_addConditionTo')).toBeInTheDocument();
    expect(screen.getByText('auto')).toBeInTheDocument();
    expect(screen.getByText('popup_requestErrorWarning')).toBeInTheDocument();
    expect(screen.getByText('popup_requestErrorWarningHelp')).toBeInTheDocument();
    expect(screen.getByText('popup_requestErrorAddCondition')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Add temp condition' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'popup_addCondition' })).toBeInTheDocument();
  });

  it('omits the current-profile chip and the add-condition hint when there is none', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(
      <RequestInfoView {...makeRequestInfoProps({ data: { ...basePopupData, currentProfile: undefined } })} />,
      target
    );
    expect(screen.getByText('popup_addConditionTo')).toBeInTheDocument();
    expect(screen.queryByText('auto')).not.toBeInTheDocument();
  });

  it('lists failed domains with badges, checked state and autoFocus on the first', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const info: RequestInfo = {
      errorCount: 3,
      domains: [
        { domain: '*.a.com', errorCount: 2 },
        { domain: '*.b.com', errorCount: 1 },
      ],
    };
    const props = makeRequestInfoProps({
      requestInfo: info,
      domainsForCondition: { '*.a.com': true },
    });
    renderView(<RequestInfoView {...props} />, target);
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).not.toBeChecked();
    // React applies autoFocus by focusing the first domain on mount (no DOM attribute).
    expect(document.activeElement).toBe(checkboxes[0]);
    expect(screen.getByText('2')).toHaveClass('as-badge-warning');
    expect(screen.getByText('*.b.com')).toBeInTheDocument();
  });

  it('reports domain toggles with the new checked state', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const onToggleDomain = vi.fn();
    const info: RequestInfo = {
      errorCount: 3,
      domains: [
        { domain: '*.a.com', errorCount: 2 },
        { domain: '*.b.com', errorCount: 1 },
      ],
    };
    renderView(
      <RequestInfoView
        {...makeRequestInfoProps({ requestInfo: info, domainsForCondition: { '*.a.com': true }, onToggleDomain })}
      />,
      target
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /\*\.a\.com/ }));
    expect(onToggleDomain).toHaveBeenCalledWith('*.a.com', false);
    fireEvent.click(screen.getByRole('checkbox', { name: /\*\.b\.com/ }));
    expect(onToggleDomain).toHaveBeenCalledWith('*.b.com', true);
  });

  it('fires the toolbar callbacks for summary/detail and network inspection', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeRequestInfoProps();
    renderView(<RequestInfoView {...props} />, target);
    fireEvent.click(screen.getByRole('button', { name: 'Toggle summary/detail' }));
    expect(props.onToggleSummaryDetail).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect network traffic' }));
    expect(props.onInspectNetwork).toHaveBeenCalledTimes(1);
  });

  it('changes the result profile through the select', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeRequestInfoProps();
    renderView(<RequestInfoView {...props} />, target);
    fireEvent.click(screen.getByRole('button', { name: 'options_resultProfileForSelectedDomains' }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).getAllByRole('button')).toHaveLength(2);
    fireEvent.click(within(listbox).getByRole('button', { name: /work/ }));
    expect(props.onChangeProfile).toHaveBeenCalledWith('work');
  });

  it('submits only when the current profile can take rules', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeRequestInfoProps();
    const { container } = renderView(<RequestInfoView {...props} />, target);
    const form = container.querySelector('form')!;
    fireEvent.submit(form);
    expect(props.onAddCondition).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();

    const blocked = makeRequestInfoProps({ canAddRule: false });
    const { container: blockedContainer } = renderView(<RequestInfoView {...blocked} />, target);
    fireEvent.submit(blockedContainer.querySelector('form')!);
    expect(blocked.onAddCondition).not.toHaveBeenCalled();
  });

  it('offers the monitor setting instead of rule actions when rules are not allowed', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeRequestInfoProps({ canAddRule: false });
    renderView(<RequestInfoView {...props} />, target);
    expect(screen.getByText('popup_requestErrorHeading')).toBeInTheDocument();
    expect(screen.getByText('popup_requestErrorCannotAddCondition')).toBeInTheDocument();
    expect(screen.queryByText('popup_requestErrorAddCondition')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add temp condition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'popup_addCondition' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'options_resultProfileForSelectedDomains' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'popup_configureMonitorWebRequests' }));
    expect(props.onConfigureMonitor).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// AddRuleView
// ---------------------------------------------------------------------------

function makeAddRuleProps(overrides: Partial<Parameters<typeof AddRuleView>[0]> = {}) {
  const rule: AddRuleDraft = {
    condition: { conditionType: 'HostWildcardCondition', pattern: '*.example.com' },
    profileName: 'direct',
  };
  return {
    data: basePopupData,
    rule,
    onChangeType: vi.fn(),
    onChangePattern: vi.fn(),
    onChangeProfile: vi.fn(),
    onToggleSubdomain: vi.fn(),
    onHelp: vi.fn(),
    onCancel: vi.fn(),
    onSubmit: vi.fn(),
    ...overrides,
  };
}

describe('AddRuleView', () => {
  it('renders the condition form with the current profile, type select and pattern', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<AddRuleView {...makeAddRuleProps()} />, target);
    expect(screen.getByText('popup_addConditionTo')).toBeInTheDocument();
    expect(screen.getByText('auto')).toBeInTheDocument();
    const select = screen.getByLabelText('options_conditionType') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual([...CONDITION_TYPES]);
    expect((screen.getByLabelText('options_conditionDetails') as HTMLInputElement).value).toBe('*.example.com');
    expect(screen.getByRole('button', { name: 'options_resultProfile' })).toHaveTextContent('direct');
  });

  it('omits the current-profile chip when there is no current profile', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(
      <AddRuleView {...makeAddRuleProps({ data: { ...basePopupData, currentProfile: undefined } })} />,
      target
    );
    expect(screen.getByText('popup_addConditionTo')).toBeInTheDocument();
    expect(screen.queryByText('auto')).not.toBeInTheDocument();
  });

  it('treats a missing pattern as empty: invalid input, disabled submit, no submit', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeAddRuleProps({
      rule: { condition: { conditionType: 'HostWildcardCondition' }, profileName: 'direct' },
    });
    const { container } = renderView(<AddRuleView {...props} />, target);
    const input = screen.getByLabelText('options_conditionDetails') as HTMLInputElement;
    expect(input.value).toBe('');
    expect(input).toHaveClass('is-invalid');
    expect(screen.getByRole('button', { name: 'popup_addCondition' })).toBeDisabled();
    fireEvent.submit(container.querySelector('form')!);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('forwards pattern edits and submits while the pattern is valid', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeAddRuleProps();
    renderView(<AddRuleView {...props} />, target);
    const input = screen.getByLabelText('options_conditionDetails');
    expect(input).not.toHaveClass('is-invalid');
    fireEvent.change(input, { target: { value: '*.corp' } });
    expect(props.onChangePattern).toHaveBeenCalledWith('*.corp');
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('wires every control to its callback', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeAddRuleProps();
    renderView(<AddRuleView {...props} />, target);

    fireEvent.change(screen.getByLabelText('options_conditionType'), {
      target: { value: 'UrlRegexCondition' },
    });
    expect(props.onChangeType).toHaveBeenCalledWith('UrlRegexCondition');

    fireEvent.change(screen.getByLabelText('options_conditionDetails'), { target: { value: 'x' } });
    expect(props.onChangePattern).toHaveBeenCalledWith('x');

    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(props.onToggleSubdomain).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /options_showConditionTypeHelp/ }));
    expect(props.onHelp).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'options_resultProfile' }));
    fireEvent.click(screen.getByRole('button', { name: /work/ }));
    expect(props.onChangeProfile).toHaveBeenCalledWith('work');

    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// PopupMenuView
// ---------------------------------------------------------------------------

function makeMenuData(overrides: Partial<typeof basePopupData> = {}) {
  return { ...basePopupData, ...overrides };
}

function makeMenuProps(overrides: Partial<Parameters<typeof PopupMenuView>[0]> = {}) {
  return {
    data: makeMenuData(),
    page: { canAddRule: true, currentDomain: 'example.com', subdomain: 'www' },
    requestInfo: null,
    requestInfoProvided: false,
    nameExternalOpen: false,
    onOpenNameExternal: vi.fn(),
    onSaveExternal: vi.fn(),
    onApplyProfile: vi.fn(),
    onSetDefaultProfile: vi.fn(),
    onAddRule: vi.fn(),
    onAddTempRule: vi.fn(),
    onShowRequestInfo: vi.fn(),
    onOpenOptions: vi.fn(),
    ...overrides,
  };
}

describe('PopupMenuView — isExternalNameValid', () => {
  it('accepts empty and free names, rejects taken and underscore names', () => {
    const data = makeMenuData();
    expect(isExternalNameValid('', data)).toBe(true);
    expect(isExternalNameValid('office', data)).toBe(true);
    expect(isExternalNameValid('work', data)).toBe(false);
    expect(isExternalNameValid('direct', data)).toBe(false);
    expect(isExternalNameValid('_staff', data)).toBe(false);
  });
});

describe('PopupMenuView — menu rendering', () => {
  it('lists builtin and custom profiles and marks the active one', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps()} />, target);
    expect(screen.getByRole('button', { name: /^direct$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^system$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^work$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^auto(?!:)/ })).toHaveClass('is-active');
    expect(screen.getByRole('button', { name: /popup_showOptions/ })).toBeInTheDocument();
    // Reserved attached profiles never appear.
    expect(screen.queryByText('__ruleListOf_auto')).not.toBeInTheDocument();
  });

  it('marks the system profile active and the effective profile with a check icon', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const data = makeMenuData({ isSystemProfile: true, currentProfileName: 'work' });
    renderView(<PopupMenuView {...makeMenuProps({ data })} />, target);
    expect(screen.getByRole('button', { name: /system/ })).toHaveClass('is-active');
    // The effective check icon carries aria-label="effective", so the button's
    // accessible name becomes "effective work".
    const workButton = screen.getByRole('button', { name: /work/ });
    expect(workButton).toHaveClass('is-effective');
    expect(within(workButton).getByLabelText('effective')).toBeInTheDocument();
    // The system profile itself shows no effective check.
    expect(within(screen.getByRole('button', { name: /system/ })).queryByLabelText('effective')).toBeNull();
  });

  it('hides the external entry while request info is being provided', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const external: OmegaProfile = { name: '', profileType: 'FixedProfile', color: '#fa8', bypassList: [] };
    const data = makeMenuData({ externalProfile: external });
    renderView(
      <PopupMenuView {...makeMenuProps({ data, requestInfoProvided: true, requestInfo })} />,
      target
    );
    expect(screen.queryByRole('button', { name: /popup_externalProfile/ })).not.toBeInTheDocument();
  });

  it('shows the external entry and opens the naming form on click', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const external: OmegaProfile = { name: '', profileType: 'FixedProfile', color: '#fa8', bypassList: [] };
    const props = makeMenuProps({ data: makeMenuData({ externalProfile: external }) });
    renderView(<PopupMenuView {...props} />, target);
    fireEvent.click(screen.getByRole('button', { name: /popup_externalProfile/ }));
    expect(props.onOpenNameExternal).toHaveBeenCalledTimes(1);
  });

  it('validates the external name and saves on submit or blur', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const external: OmegaProfile = { name: '', profileType: 'FixedProfile', color: '#fa8', bypassList: [] };
    const onSaveExternal = vi.fn();
    const { container } = renderView(
      <PopupMenuView
        {...makeMenuProps({
          data: makeMenuData({ externalProfile: external }),
          nameExternalOpen: true,
          onSaveExternal,
        })}
      />,
      target
    );
    const input = screen.getByLabelText('popup_externalProfileName') as HTMLInputElement;
    expect(input).toHaveValue('');

    fireEvent.change(input, { target: { value: 'work' } });
    expect(input).toHaveClass('is-invalid');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.submit(input.closest('form')!);
    expect(onSaveExternal).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '_staff' } });
    expect(input).toHaveClass('is-invalid');
    fireEvent.blur(input);
    expect(onSaveExternal).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'office' } });
    expect(input).not.toHaveClass('is-invalid');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    fireEvent.submit(input.closest('form')!);
    expect(onSaveExternal).toHaveBeenCalledWith('office');

    fireEvent.blur(input);
    expect(onSaveExternal).toHaveBeenCalledWith('office');
    expect(container.querySelector('.as-popup-external-form')).not.toBeNull();
  });

  it('shows the request-info banner with the error count and opens the details', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps({ requestInfoProvided: true, requestInfo });
    renderView(<PopupMenuView {...props} />, target);
    const banner = screen.getByRole('button', { name: 'popup_requestErrorCount 8' });
    expect(banner).toHaveClass('is-warning');
    fireEvent.click(banner);
    expect(props.onShowRequestInfo).toHaveBeenCalledTimes(1);
  });

  it('falls back to a zero error count when no request info exists yet', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps({ requestInfoProvided: true })} />, target);
    expect(screen.getByRole('button', { name: 'popup_requestErrorCount 0' })).toBeInTheDocument();
  });

  it('edits a custom profile default through the split menu', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    renderView(<PopupMenuView {...props} />, target);
    const toggle = screen.getByRole('button', { name: 'auto: options_resultProfile' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu');
    // The attached rule list profile is filtered out of the choices.
    expect(within(menu).queryByText('__ruleListOf_auto')).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /direct/ })).toHaveClass('is-active');
    fireEvent.click(within(menu).getByRole('menuitem', { name: /work/ }));
    expect(props.onSetDefaultProfile).toHaveBeenCalledWith('auto', 'work');
  });

  it('closes the default menu when toggled twice', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps()} />, target);
    const toggle = screen.getByRole('button', { name: 'auto: options_resultProfile' });
    fireEvent.click(toggle);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows an empty default label for a choice profile without a default name', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const nodefault: OmegaProfile = {
      name: 'nodefault',
      profileType: 'SwitchProfile',
      color: '#555',
      validResultProfiles: ['direct', 'work'] as unknown as OmegaProfile[],
    };
    const data = makeMenuData({
      customProfiles: [nodefault],
      defaultChoices: { nodefault: [direct, work] },
    });
    renderView(<PopupMenuView {...makeMenuProps({ data })} />, target);
    const splitButton = screen.getByRole('button', { name: /nodefault \[\]/ });
    // The meta chip falls back to the empty display name.
    expect(splitButton.textContent).toContain('[]');
  });

  it('applies the profile when clicking the split main button and a plain custom button', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    renderView(<PopupMenuView {...props} />, target);
    fireEvent.click(screen.getByRole('button', { name: /^auto(?!:)/ }));
    expect(props.onApplyProfile).toHaveBeenCalledWith(auto);
    // A custom profile without default choices applies on a plain click.
    fireEvent.click(screen.getByRole('button', { name: /^work$/ }));
    expect(props.onApplyProfile).toHaveBeenCalledWith(work);
  });

  it('filters temp-rule choices by the current profile, count and active temp rule', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    // No temp rule active and multiple choices: the current profile is excluded.
    renderView(
      <PopupMenuView
        {...makeMenuProps({
          data: makeMenuData({ currentProfileName: 'work' }),
          page: { canAddRule: true, currentDomain: 'example.com' },
        })}
      />,
      target
    );
    fireEvent.click(screen.getByRole('button', { name: /example\.com/ }));
    const menu = screen.getByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /work/ })).not.toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /direct/ })).toBeInTheDocument();

    cleanup();
    // With an active temp rule, every choice (including the current one) is listed.
    renderView(
      <PopupMenuView
        {...makeMenuProps({
          data: makeMenuData({ currentProfileName: 'work' }),
          page: { canAddRule: true, currentDomain: 'example.com', tempRuleProfileName: 'work' },
        })}
      />,
      target
    );
    const tempButton = screen.getByRole('button', { name: /example\.com/ });
    expect(tempButton).toHaveClass('is-temp-active');
    fireEvent.click(tempButton);
    const fullMenu = screen.getByRole('menu');
    expect(within(fullMenu).getByRole('menuitem', { name: /work/ })).toHaveClass('is-active');
    expect(within(fullMenu).getByRole('menuitem', { name: /direct/ })).toBeInTheDocument();
  });

  it('lists every choice when only one result profile exists', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(
      <PopupMenuView
        {...makeMenuProps({
          data: makeMenuData({ currentProfileName: 'work', validResultProfiles: [work] }),
          page: { canAddRule: true, currentDomain: 'example.com' },
        })}
      />,
      target
    );
    fireEvent.click(screen.getByRole('button', { name: /example\.com/ }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /work/ })).toBeInTheDocument();
  });

  it('adds a temp rule from the menu and closes it afterwards', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const onAddTempRule = vi.fn();
    renderView(<PopupMenuView {...makeMenuProps({ onAddTempRule })} />, target);
    fireEvent.click(screen.getByRole('button', { name: /example\.com/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /work/ }));
    expect(onAddTempRule).toHaveBeenCalledWith('example.com', 'work');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('hides the domain actions when there is no current domain or result profiles', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(
      <PopupMenuView {...makeMenuProps({ page: { canAddRule: true, currentDomain: undefined } })} />,
      target
    );
    expect(screen.queryByRole('button', { name: /popup_addCondition/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /example\.com/ })).not.toBeInTheDocument();

    cleanup();
    renderView(
      <PopupMenuView {...makeMenuProps({ page: { canAddRule: false, currentDomain: 'example.com' } })} />,
      target
    );
    expect(screen.queryByRole('button', { name: /popup_addCondition/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /example\.com/ })).toBeInTheDocument();
  });

  it('fires the add-rule and options callbacks', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    renderView(<PopupMenuView {...props} />, target);
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    expect(props.onAddRule).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /popup_showOptions/ }));
    expect(props.onOpenOptions).toHaveBeenCalledTimes(1);
  });
});

describe('PopupMenuView — keyboard shortcuts', () => {
  it('shows help hints for ? and hides them again on the next render state', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps()} />, target);
    expect(document.querySelectorAll('.as-shortcut-help')).toHaveLength(0);
    fireEvent.keyDown(document.body, { key: '?' });
    expect(document.querySelectorAll('.as-shortcut-help').length).toBeGreaterThanOrEqual(5);
    fireEvent.keyDown(document.body, { key: '/' });
    // Help stays on once enabled (no toggle-off path exists).
    expect(document.querySelectorAll('.as-shortcut-help').length).toBeGreaterThanOrEqual(5);
  });

  it('limits custom-profile hints to the first nine indexes', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const customs = Array.from({ length: 10 }, (_, i) => ({
      name: 'c' + i,
      profileType: 'FixedProfile' as const,
      color: '#123',
    }));
    renderView(
      <PopupMenuView {...makeMenuProps({ data: makeMenuData({ customProfiles: customs }) })} />,
      target
    );
    fireEvent.keyDown(document.body, { key: '?' });
    const labels = Array.from(document.querySelectorAll<HTMLElement>('.as-popup-item-label'));
    const firstLi = labels.find((el) => el.textContent === 'c0')!.closest('li')!;
    const tenthLi = labels.find((el) => el.textContent === 'c9')!.closest('li')!;
    expect(firstLi.querySelector('.as-shortcut-help')?.textContent).toBe('1');
    expect(tenthLi.querySelector('.as-shortcut-help')).toBeNull();
  });

  it('triggers named shortcuts by clicking the matching menu item', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    const external: OmegaProfile = { name: 'ext', profileType: 'FixedProfile', color: '#fa8' };
    renderView(
      <PopupMenuView {...props} data={makeMenuData({ externalProfile: external })} />,
      target
    );
    fireEvent.keyDown(document.body, { key: '0' });
    expect(props.onApplyProfile).toHaveBeenCalledWith(direct);
    fireEvent.keyDown(document.body, { key: 's' });
    expect(props.onApplyProfile).toHaveBeenCalledWith(system);
    fireEvent.keyDown(document.body, { key: 'e' });
    expect(props.onOpenNameExternal).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(props.onAddRule).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 't' });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'T' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'o' });
    expect(props.onOpenOptions).toHaveBeenCalledTimes(1);

    cleanup();
    // The request-info shortcut needs the banner, which only shows once info was provided.
    const secondProps = makeMenuProps({ requestInfoProvided: true, requestInfo });
    renderView(<PopupMenuView {...secondProps} />, target);
    fireEvent.keyDown(document.body, { key: 'r' });
    expect(secondProps.onShowRequestInfo).toHaveBeenCalledTimes(1);
  });

  it('applies the custom profile matching a digit key and ignores out-of-range digits', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    renderView(<PopupMenuView {...props} />, target);
    fireEvent.keyDown(document.body, { key: '1' });
    expect(props.onApplyProfile).toHaveBeenCalledWith(work);
    fireEvent.keyDown(document.body, { key: '9' });
    expect(props.onApplyProfile).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'x' });
    expect(props.onApplyProfile).toHaveBeenCalledTimes(1);
  });

  it('ignores shortcuts with modifiers and while typing in a field', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const props = makeMenuProps();
    const external: OmegaProfile = { name: '', profileType: 'FixedProfile', color: '#fa8' };
    renderView(
      <PopupMenuView
        {...props}
        data={makeMenuData({ externalProfile: external })}
        nameExternalOpen={true}
      />,
      target
    );
    fireEvent.keyDown(document.body, { key: '0', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: '0', metaKey: true });
    fireEvent.keyDown(document.body, { key: '0', altKey: true });
    expect(props.onApplyProfile).not.toHaveBeenCalled();

    const input = screen.getByLabelText('popup_externalProfileName');
    fireEvent.keyDown(input, { key: '0' });
    expect(props.onApplyProfile).not.toHaveBeenCalled();

    // The TEXTAREA guard applies to any textarea bubbling to the document.
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    try {
      fireEvent.keyDown(textarea, { key: '0' });
      expect(props.onApplyProfile).not.toHaveBeenCalled();
    } finally {
      textarea.remove();
    }
  });

  it('moves focus between nav items, starting from the active item', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps()} />, target);
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
    const activeIndex = items.findIndex((el) => el.classList.contains('is-active'));
    expect(activeIndex).toBeGreaterThanOrEqual(0);
    // From outside the nav, movement is anchored on the active item.
    fireEvent.keyDown(document.body, { key: 'j' });
    expect(document.activeElement).toBe(items[activeIndex + 1]);
    // From the focused item, moving up returns to the active item.
    fireEvent.keyDown(items[activeIndex + 1], { key: 'k' });
    expect(document.activeElement).toBe(items[activeIndex]);
  });

  it('moves focus relative to the focused item when it is inside the nav', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    renderView(<PopupMenuView {...makeMenuProps()} />, target);
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
    const workIndex = items.findIndex((el) => el.textContent?.includes('work'));
    fireEvent.keyDown(items[workIndex], { key: 'j' });
    expect(document.activeElement).toBe(items[workIndex + 1]);
    // Moving past the last item keeps the focus where it is.
    items[items.length - 1].focus();
    fireEvent.keyDown(items[items.length - 1], { key: 'j' });
    expect(document.activeElement).toBe(items[items.length - 1]);
  });

  it('focuses the first item when nothing is active', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    const data = makeMenuData({ currentProfileName: '' });
    renderView(<PopupMenuView {...makeMenuProps({ data })} />, target);
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
    expect(items.some((el) => el.classList.contains('is-active'))).toBe(false);
    fireEvent.keyDown(document.body, { key: 'j' });
    expect(document.activeElement).toBe(items[0]);
  });
});

// ---------------------------------------------------------------------------
// PopupApp
// ---------------------------------------------------------------------------

describe('PopupApp — helpers', () => {
  it('optionsHash prefixes the options path with #', () => {
    expect(optionsHash('/general')).toBe('#/general');
    expect(optionsHash('/profile/auto')).toBe('#/profile/auto');
  });
});

describe('PopupApp — loading and data building', () => {
  it('shows a loading placeholder until the state resolves', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    target.state = vi.fn(() => new Promise(() => {})) as unknown as OmegaTargetApi['state'];
    target.getActivePageInfo = vi.fn(() => new Promise<PageInfo>(() => {}));
    window.OmegaTargetWeb = target;
    const { container } = render(
      <OmegaTargetProvider target={target}>
        <PopupApp hash="" closeWindow={vi.fn()} />
      </OmegaTargetProvider>
    );
    const loading = container.querySelector('.as-popup-loading');
    expect(loading).not.toBeNull();
    expect(loading).toHaveAttribute('aria-busy', 'true');
  });

  it('splits builtin/custom profiles, hides hidden and nameless ones, and builds default choices', async () => {
    const pac: OmegaProfile = { name: 'middle-pac', profileType: 'PacProfile', color: '#abc' };
    const fixed: OmegaProfile = { name: 'aaa-fixed', profileType: 'FixedProfile', color: '#111' };
    const switcher: OmegaProfile = {
      name: 'zzz-switch',
      profileType: 'SwitchProfile',
      color: '#222',
      defaultProfileName: 'direct',
      validResultProfiles: ['direct', 'aaa-fixed'] as unknown as OmegaProfile[],
    };
    const hidden: OmegaProfile = { name: '_staff', profileType: 'FixedProfile', color: '#333' };
    const nameless: OmegaProfile = { profileType: 'FixedProfile' } as unknown as OmegaProfile;
    const { target } = makePopupTarget({
      state: {
        availableProfiles: {
          ...profiles,
          '+middle-pac': pac,
          '+aaa-fixed': fixed,
          '+zzz-switch': switcher,
          '+_staff': hidden,
          '+nameless': nameless,
        },
        currentProfileName: 'aaa-fixed',
      },
    });
    renderPopup(target);
    await waitMenu();
    // Sorted by profile type order: Fixed < Pac < Switch.
    const labels = Array.from(document.querySelectorAll('.as-popup-item-label')).map((el) => el.textContent);
    expect(labels.indexOf('aaa-fixed')).toBeLessThan(labels.indexOf('middle-pac'));
    expect(labels.indexOf('middle-pac')).toBeLessThan(labels.indexOf('zzz-switch'));
    expect(labels).not.toContain('_staff');
    expect(labels).not.toContain('__ruleListOf_auto');
    expect(screen.getByRole('button', { name: 'zzz-switch: options_resultProfile' })).toBeInTheDocument();
  });

  it('applies the custom CSS from state', async () => {
    const { target } = makePopupTarget({ state: { customCss: 'body { color: red; }' } });
    renderPopup(target);
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toBe('body { color: red; }')
    );
  });

  it('ignores state and request-info updates after unmount', async () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    let resolveState: ((values: unknown[]) => void) | null = null;
    let requestInfoCallback: ((info: RequestInfo) => void) | null = null;
    target.state = vi.fn((names: unknown) => {
      if (Array.isArray(names)) {
        return new Promise<unknown[]>((resolve) => {
          resolveState = resolve;
        });
      }
      return Promise.resolve(undefined);
    }) as unknown as OmegaTargetApi['state'];
    target.getActivePageInfo = vi.fn(() => Promise.resolve(null));
    target.setRequestInfoCallback = vi.fn((cb) => {
      requestInfoCallback = cb;
    });
    window.OmegaTargetWeb = target;
    const { unmount, container } = render(
      <OmegaTargetProvider target={target}>
        <PopupApp hash="" closeWindow={vi.fn()} />
      </OmegaTargetProvider>
    );
    expect(container.querySelector('.as-popup-loading')).not.toBeNull();
    unmount();
    await act(async () => {
      resolveState?.([profiles, 'auto', false, ['direct', 'work'], false, null, null, undefined]);
    });
    act(() => requestInfoCallback?.(requestInfo));
    // Nothing crashed and the detached container stays empty.
    expect(container.innerHTML).toBe('');
  });

  it('ignores page-info updates that resolve after unmount', async () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = testGetMessage;
    let resolveState: ((values: unknown[]) => void) | null = null;
    let resolvePage: ((info: PageInfo | null) => void) | null = null;
    target.state = vi.fn((names: unknown) => {
      if (Array.isArray(names)) {
        return new Promise<unknown[]>((resolve) => {
          resolveState = resolve;
        });
      }
      return Promise.resolve(undefined);
    }) as unknown as OmegaTargetApi['state'];
    target.getActivePageInfo = vi.fn(
      () =>
        new Promise<PageInfo | null>((resolve) => {
          resolvePage = resolve;
        })
    );
    window.OmegaTargetWeb = target;
    const { unmount, container } = render(
      <OmegaTargetProvider target={target}>
        <PopupApp hash="" closeWindow={vi.fn()} />
      </OmegaTargetProvider>
    );
    await act(async () => {
      resolveState?.([profiles, 'auto', false, ['direct', 'work'], false, null, null, undefined]);
    });
    // The menu rendered from the resolved state while still mounted.
    expect(container.querySelector('.as-popup-loading')).toBeNull();
    expect(container.querySelector('.as-popup')).not.toBeNull();
    unmount();
    await act(async () => {
      resolvePage?.(examplePage);
    });
    // The cancelled guard swallowed the late page info; the container stays cleared.
    expect(container.innerHTML).toBe('');
  });
});

describe('PopupApp — profile menu flows', () => {
  it('switches profiles without reply when refreshOnProfileChange is off', async () => {
    const { target } = makePopupTarget();
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /^direct$/ }));
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('direct');
    expect(target.applyProfile).not.toHaveBeenCalled();
    expect(closeWindow).toHaveBeenCalled();
  });

  it('applies and refreshes the page when refreshOnProfileChange is on', async () => {
    const { target } = makePopupTarget({ state: { refreshOnProfileChange: true } });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /^direct$/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.applyProfile).toHaveBeenCalledWith('direct');
    expect(target.refreshActivePage).toHaveBeenCalled();
  });

  it('opens the switch guide only on first use of a SwitchProfile', async () => {
    const { target } = makePopupTarget({ state: { 'web.switchGuide': 'showOnFirstUse' } });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /^auto(?!:)/ }));
    await waitFor(() => {
      expect(target.openOptions).toHaveBeenCalledWith('#/profile/auto');
      expect(closeWindow).toHaveBeenCalled();
    });
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('auto');

    cleanup();
    const second = makePopupTarget({ state: { 'web.switchGuide': 'shown' } });
    renderPopup(second.target);
    fireEvent.click(await screen.findByRole('button', { name: /^auto(?!:)/ }));
    await waitFor(() => expect(second.target.applyProfileNoReply).toHaveBeenCalledWith('auto'));
    expect(second.target.openOptions).not.toHaveBeenCalled();
  });

  it('refreshes the page after adding a temp rule when configured', async () => {
    const { target, store } = makePopupTarget({
      pageInfo: examplePage,
      state: { refreshOnProfileChange: true },
    });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /example\.com/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /work/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).toHaveBeenCalledWith('example.com', 'work');
    expect(store.lastProfileNameForCondition).toBe('work');
    expect(target.refreshActivePage).toHaveBeenCalled();
  });

  it('adds a temp rule and remembers the profile without refreshing', async () => {
    const { target, store } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /example\.com/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /work/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).toHaveBeenCalledWith('example.com', 'work');
    expect(store.lastProfileNameForCondition).toBe('work');
    expect(target.refreshActivePage).not.toHaveBeenCalled();
  });

  it('sets a new default profile from the split menu', async () => {
    const { target } = makePopupTarget();
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: 'auto: options_resultProfile' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /work/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.setDefaultProfile).toHaveBeenCalledWith('auto', 'work');
  });

  it('opens the options page and closes the popup', async () => {
    const { target } = makePopupTarget();
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /popup_showOptions/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.openOptions).toHaveBeenCalled();
  });

  it('applies profiles via keyboard shortcuts', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target);
    await waitMenu();
    fireEvent.keyDown(document.body, { key: '0' });
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('direct');
    fireEvent.keyDown(document.body, { key: '1' });
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('work');
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(await screen.findByLabelText('options_conditionDetails')).toBeInTheDocument();
  });

  it('closes the window via the default close implementation', async () => {
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => {});
    try {
      const { target } = makePopupTarget();
      renderPopup(target, '', { closeWindow: undefined });
      fireEvent.click(await screen.findByRole('button', { name: /^direct$/ }));
      await waitFor(() => expect(closeSpy).toHaveBeenCalled());
    } finally {
      closeSpy.mockRestore();
    }
  });
});

describe('PopupApp — add rule view', () => {
  it('prefills the suggestion, cycles the subdomain level and submits', async () => {
    const { target, store } = makePopupTarget({
      pageInfo: examplePage,
      state: { lastProfileNameForCondition: 'work' },
    });
    const { closeWindow } = renderPopup(target, '#!addRule');
    const input = (await screen.findByLabelText('options_conditionDetails')) as HTMLInputElement;
    expect(input.value).toBe('*.example.com');
    expect(screen.getByRole('button', { name: 'options_resultProfile' })).toHaveTextContent('work');

    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(input.value).toBe('*.www.example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(input.value).toBe('*.example.com');

    fireEvent.change(screen.getByLabelText('options_conditionType'), {
      target: { value: 'UrlWildcardCondition' },
    });
    expect(input.value).toBe('*://*.example.com/*');

    fireEvent.change(input, { target: { value: '*.corp' } });
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalledWith(
      { conditionType: 'UrlWildcardCondition', pattern: '*.corp' },
      'work'
    );
    expect(store.lastProfileNameForCondition).toBe('work');
  });

  it('preselects the direct profile when no condition profile was remembered', async () => {
    const { target } = makePopupTarget({
      pageInfo: examplePage,
      state: { lastProfileNameForCondition: 'nonexistent' },
    });
    renderPopup(target, '#!addRule');
    await screen.findByLabelText('options_conditionDetails');
    expect(screen.getByRole('button', { name: 'options_resultProfile' })).toHaveTextContent('direct');
  });

  it('changes the result profile inside the form', async () => {
    const { target, store } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target, '#!addRule');
    await screen.findByLabelText('options_conditionDetails');
    fireEvent.click(screen.getByRole('button', { name: 'options_resultProfile' }));
    fireEvent.click(screen.getByRole('button', { name: /work/ }));
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalled();
    expect(store.lastProfileNameForCondition).toBe('work');
  });

  it('preselects the temp-rule profile from the active page info', async () => {
    const { target } = makePopupTarget({
      pageInfo: {
        url: 'https://www.example.com/',
        domain: 'example.com',
        subdomain: 'www',
        tempRuleProfileName: 'work',
      },
    });
    renderPopup(target, '#!addRule');
    await screen.findByLabelText('options_conditionDetails');
    expect(screen.getByRole('button', { name: 'options_resultProfile' })).toHaveTextContent('work');
  });

  it('disables submit on an empty pattern and returns to the quick popup on cancel', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    const { navigate } = renderPopup(target, '#!addRule');
    const input = await screen.findByLabelText('options_conditionDetails');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'popup_addCondition' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(navigate).toHaveBeenCalledWith('popup/index.html');
  });

  it('returns to the menu view when the popup has no hash', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    const { navigate } = renderPopup(target);
    await waitMenu();
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await screen.findByLabelText('options_conditionDetails');
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(navigate).not.toHaveBeenCalled();
    await waitMenu();
  });

  it('opens the condition help on the options profile page', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!addRule');
    fireEvent.click(await screen.findByRole('button', { name: /options_showConditionTypeHelp/ }));
    await waitFor(() => expect(target.openOptions).toHaveBeenCalledWith('#/profile/auto'));
  });

  it('stays on the menu when #!addRule has no active page info', async () => {
    const { target } = makePopupTarget({ pageInfo: null });
    renderPopup(target, '#!addRule');
    await waitMenu();
    expect(screen.queryByLabelText('options_conditionDetails')).not.toBeInTheDocument();
  });

  it('keeps the previous pattern when the condition type has no suggestion', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!addRule');
    const select = (await screen.findByLabelText('options_conditionType')) as HTMLSelectElement;
    const input = screen.getByLabelText('options_conditionDetails') as HTMLInputElement;
    expect(input.value).toBe('*.example.com');
    // A value outside the five known types has no suggestion; the pattern
    // must be kept as-is (the ?? fallback of the suggestion lookup).
    fireEvent.change(select, { target: { value: 'BogusCondition' } });
    expect(input.value).toBe('*.example.com');
    // Toggling the subdomain level then has no suggestion for the unknown
    // type either, so the pattern falls back to the empty string.
    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(input.value).toBe('');
    // A subsequent valid type change still applies its (now level-1) suggestion.
    fireEvent.change(select, { target: { value: 'UrlWildcardCondition' } });
    expect(input.value).toBe('*://*.www.example.com/*');
  });
});

describe('PopupApp — request info flows', () => {
  it('lists failed domains, toggles selection and adds permanent conditions', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    emitRequestInfo(requestInfo);

    const cdn = screen.getByRole('checkbox', { name: /\*\.cdn\.net/ });
    const example = screen.getByRole('checkbox', { name: /\*\.example\.com/ });
    expect(cdn).toBeChecked();
    expect(example).toBeChecked();
    expect(screen.getByText('5')).toHaveClass('as-badge-warning');

    fireEvent.click(cdn);
    expect(cdn).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalledWith(
      [{ conditionType: 'HostWildcardCondition', pattern: '*.example.com' }],
      'direct'
    );
  });

  it('switches to the detailed host list and adds temporary conditions', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow, inspectNetwork } = renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    emitRequestInfo(requestInfo);

    fireEvent.click(screen.getByRole('button', { name: 'Toggle summary/detail' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: /\*\.a\.example\.com/ })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Inspect network traffic' }));
    expect(inspectNetwork).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: /\*\.cdn\.net/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add temp condition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).toHaveBeenCalledTimes(2);
    expect(target.addTempRule).toHaveBeenCalledWith('a.example.com', 'direct', 1);
    expect(target.addTempRule).toHaveBeenCalledWith('b.example.com', 'direct', 1);
  });

  it('resets domain selection when toggling summary/detail', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    emitRequestInfo(requestInfo);
    const example = screen.getByRole('checkbox', { name: /\*\.example\.com/ });
    fireEvent.click(example);
    expect(example).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle summary/detail' }));
    // Detail mode resets the selection: every host is checked again.
    expect(screen.getByRole('checkbox', { name: /\*\.a\.example\.com/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /\*\.b\.example\.com/ })).toBeChecked();
  });

  it('tolerates toggling summary/detail before any request info arrives', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle summary/detail' }));
    emitRequestInfo(requestInfo);
    // The toggle happened before the info, so the first list is already detailed.
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('keeps existing selections and adds new domains on later updates', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    emitRequestInfo(requestInfo);
    fireEvent.click(screen.getByRole('checkbox', { name: /\*\.example\.com/ }));
    const later: RequestInfo = {
      errorCount: 10,
      domains: [],
      summary: {
        '*.a.example.com': { errorCount: 2, baseDomain: '*.example.com' },
        '*.b.example.com': { errorCount: 1, baseDomain: '*.example.com' },
        '*.cdn.net': { errorCount: 5, baseDomain: '*.cdn.net' },
        '*.new.org': { errorCount: 2, baseDomain: '*.new.org' },
      },
    };
    emitRequestInfo(later);
    expect(screen.getByRole('checkbox', { name: /\*\.example\.com/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /\*\.new\.org/ })).toBeChecked();
  });

  it('uses the selected profile for the added conditions', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    emitRequestInfo(requestInfo);
    fireEvent.click(screen.getByRole('button', { name: 'options_resultProfileForSelectedDomains' }));
    const listbox = screen.getByRole('listbox');
    fireEvent.click(within(listbox).getByRole('button', { name: /work/ }));
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalledWith(
      [
        { conditionType: 'HostWildcardCondition', pattern: '*.cdn.net' },
        { conditionType: 'HostWildcardCondition', pattern: '*.example.com' },
      ],
      'work'
    );
  });

  it('offers the monitor setting when the current profile cannot take rules', async () => {
    const { target, emitRequestInfo } = makePopupTarget({
      pageInfo: examplePage,
      state: { currentProfileCanAddRule: false },
    });
    renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorHeading');
    emitRequestInfo(requestInfo);
    expect(screen.getByText('popup_requestErrorCannotAddCondition')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add temp condition' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'popup_configureMonitorWebRequests' }));
    await waitFor(() => expect(target.openOptions).toHaveBeenCalledWith('#/general'));
  });

  it('submits empty conditions when no request info was emitted yet', async () => {
    const { target, store } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    // No domains were ever provided: the selection is empty.
    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalledWith([], 'direct');
    expect(store.lastProfileNameForCondition).toBe('direct');
  });

  it('adds no temporary conditions when no request info was emitted yet', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target, '#!requestInfo');
    await screen.findByText('popup_requestErrorWarning');
    fireEvent.click(screen.getByRole('button', { name: 'Add temp condition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).not.toHaveBeenCalled();
  });

  it('shows the failed request banner in the menu and opens the details view', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target);
    await waitMenu();
    emitRequestInfo(requestInfo);
    const banner = screen.getByRole('button', { name: /popup_requestErrorCount 8/ });
    fireEvent.click(banner);
    expect(screen.getByText('popup_requestErrorWarning')).toBeInTheDocument();
  });

  it('keeps the banner once request info was provided, even for empty updates', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target);
    await waitMenu();
    emitRequestInfo(requestInfo);
    expect(screen.getByRole('button', { name: /popup_requestErrorCount 8/ })).toBeInTheDocument();
    emitRequestInfo({ errorCount: 0, domains: [], summary: {} });
    expect(screen.getByRole('button', { name: /popup_requestErrorCount 0/ })).toBeInTheDocument();
  });

  it('navigates to the quick popup via the default navigate implementation', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'location')!;
    Object.defineProperty(window, 'location', {
      value: { href: '', hash: '#!requestInfo', search: '' },
      configurable: true,
      writable: true,
    });
    try {
      const { target } = makePopupTarget({ pageInfo: examplePage });
      window.OmegaTargetWeb = target;
      render(
        <OmegaTargetProvider target={target}>
          <PopupApp hash="#!requestInfo" closeWindow={vi.fn()} />
        </OmegaTargetProvider>
      );
      fireEvent.click(await screen.findByRole('button', { name: 'dialog_cancel' }));
      expect((window.location as unknown as { href: string }).href).toBe('popup/index.html');
    } finally {
      Object.defineProperty(window, 'location', originalDescriptor);
    }
  });
});

describe('PopupApp — external profile', () => {
  const externalProfile: OmegaProfile = {
    name: '',
    profileType: 'FixedProfile',
    color: '#fa8',
    bypassList: [],
  };

  it('names and saves the external profile', async () => {
    const { target } = makePopupTarget({
      state: { externalProfile, currentProfileName: '' },
    });
    const { closeWindow } = renderPopup(target, '#!external');
    const input = await screen.findByLabelText('popup_externalProfileName');
    fireEvent.change(input, { target: { value: 'office' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addProfile).toHaveBeenCalledWith({ ...externalProfile, name: 'office' });
    expect(target.applyProfile).toHaveBeenCalledWith('office');
  });

  it('closes the naming form without saving an empty name', async () => {
    const { target } = makePopupTarget({
      state: { externalProfile, currentProfileName: '' },
    });
    renderPopup(target, '#!external');
    const input = await screen.findByLabelText('popup_externalProfileName');
    fireEvent.submit(input.closest('form')!);
    expect(target.addProfile).not.toHaveBeenCalled();
    // The form closed and the external entry button is back.
    const externalButton = screen.getByRole('button', { name: /popup_externalProfile/ });
    expect(externalButton).toBeInTheDocument();
    // Clicking it re-opens the naming form (onOpenNameExternal handler).
    fireEvent.click(externalButton);
    expect(screen.getByLabelText('popup_externalProfileName')).toBeInTheDocument();
  });

  it('rejects conflicting or hidden names', async () => {
    const { target } = makePopupTarget({
      state: { externalProfile, currentProfileName: '' },
    });
    renderPopup(target, '#!external');
    const input = await screen.findByLabelText('popup_externalProfileName');
    fireEvent.change(input, { target: { value: 'work' } });
    expect(input).toHaveClass('is-invalid');
    fireEvent.submit(input.closest('form')!);
    fireEvent.change(input, { target: { value: '_hidden' } });
    expect(input).toHaveClass('is-invalid');
    fireEvent.blur(input);
    expect(target.addProfile).not.toHaveBeenCalled();
  });

  it('hides the external entry once request info is provided', async () => {
    const { target, emitRequestInfo } = makePopupTarget({
      state: { externalProfile, currentProfileName: '' },
      pageInfo: examplePage,
    });
    renderPopup(target);
    expect(await screen.findByRole('button', { name: /popup_externalProfile/ })).toBeInTheDocument();
    emitRequestInfo(requestInfo);
    expect(screen.queryByRole('button', { name: /popup_externalProfile/ })).not.toBeInTheDocument();
  });
});

describe('PopupApp — proxyNotControllable', () => {
  it('explains the problem and offers cancel and manage actions', async () => {
    const { target } = makePopupTarget({ state: { proxyNotControllable: 'policy' } });
    const { closeWindow } = renderPopup(target);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('popup_proxyNotControllable_policy')).toBeInTheDocument();
    expect(screen.getByText('popup_proxyNotControllableDetails_policy')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /work/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(closeWindow).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'popup_proxyNotControllableManage' }));
    expect(target.openManage).toHaveBeenCalled();
    expect(closeWindow).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// main.tsx entry (kept last: it mocks modules and resets the module registry)
// ---------------------------------------------------------------------------

describe('main.tsx entry', () => {
  afterEach(() => {
    vi.doUnmock('../../popup-app/PopupApp');
    vi.resetModules();
    document.body.innerHTML = '';
  });

  it('titles the document and renders the popup app into #root', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    window.OmegaTargetWeb = makePopupTarget().target;
    vi.resetModules();
    vi.doMock('../../popup-app/PopupApp', () => ({
      PopupApp: () => <div data-testid="popup-mounted" />,
    }));

    await act(async () => {
      await import('../../popup-app/main');
    });
    await act(async () => {});

    expect(document.title).toBe('popup_title (AirSwitch)');
    expect(document.querySelector('#root [data-testid="popup-mounted"]')).not.toBeNull();
  });

  it('only sets the title when #root is absent', async () => {
    document.body.innerHTML = '';
    window.OmegaTargetWeb = makePopupTarget().target;
    vi.resetModules();
    vi.doMock('../../popup-app/PopupApp', () => ({
      PopupApp: () => <div data-testid="popup-mounted" />,
    }));

    await act(async () => {
      await import('../../popup-app/main');
    });
    await act(async () => {});

    expect(document.title).toBe('popup_title (AirSwitch)');
    expect(document.querySelector('[data-testid="popup-mounted"]')).toBeNull();
  });
});