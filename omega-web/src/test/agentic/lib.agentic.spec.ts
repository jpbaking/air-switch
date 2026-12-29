/**
 * Agent tests for omega-web/src/lib/* (i18n, omegaTarget, pac, profiles, theme).
 * Main code is correct by definition: quirky behavior is asserted as-is and noted
 * in agentic-test-plan.md. No production code or user tests are modified.
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import {
  createFallbackOmegaTarget,
  getOmegaTarget,
  OmegaTargetProvider,
  useOmegaTarget,
} from '../../lib/omegaTarget';
import { tr, dispName } from '../../lib/i18n';
import { getOmegaPac, type OmegaPacGlobal } from '../../lib/pac';
import {
  ATTACHED_PREFIX,
  getAttachedName,
  getParentName,
  isProfileNameHidden,
  isProfileNameReserved,
  profileOrder,
  getVirtualTarget,
  getProfileColor,
  getSortedCustomProfiles,
  isValidNewProfileName,
} from '../../lib/profiles';
import {
  loadThemesList,
  THEME_MODE_PREFIX,
  detectBuiltInThemeMode,
  buildThemeCss,
  applyCustomCss,
} from '../../lib/theme';
import type { OmegaOptions, OmegaProfile, OmegaTargetApi } from '../../lib/types';

/**
 * Some Node versions expose a non-functional global `localStorage` that shadows
 * jsdom's. Install a deterministic in-memory shim for this test file (same
 * pattern as src/test/options/utils.tsx, defined locally so no user file is
 * touched).
 */
class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
}

const memoryStorage = new MemoryStorage();
for (const owner of [globalThis, window] as Array<object>) {
  try {
    Object.defineProperty(owner, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  } catch {
    // keep whatever storage implementation is already in place
  }
}

function installBrokenStorage(): void {
  const broken = {
    setItem() {
      throw new Error('storage full');
    },
    getItem() {
      throw new Error('storage broken');
    },
  } as unknown as Storage;
  for (const owner of [globalThis, window] as Array<object>) {
    Object.defineProperty(owner, 'localStorage', {
      value: broken,
      configurable: true,
      writable: true,
    });
  }
}

function restoreMemoryStorage(): void {
  for (const owner of [globalThis, window] as Array<object>) {
    Object.defineProperty(owner, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  }
}

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  vi.unstubAllGlobals();
  restoreMemoryStorage();
  document.querySelectorAll('style.om-style').forEach((el) => el.remove());
});

describe('localStorage shim sanity', () => {
  it('provides a functional storage for this file', () => {
    localStorage.setItem('probe', '1');
    expect(localStorage.getItem('probe')).toBe('1');
    expect(localStorage.length).toBe(1);
    localStorage.clear();
    expect(localStorage.getItem('probe')).toBeNull();
  });
});

describe('omegaTarget fallback adapter', () => {
  it('stores and reads single state values (set overload)', async () => {
    const target = createFallbackOmegaTarget();
    await expect(target.state('customCss', 'body { color: red; }')).resolves.toBe(
      'body { color: red; }'
    );
    await expect(target.state('customCss')).resolves.toBe('body { color: red; }');
    await expect(target.state('missingKey')).resolves.toBeUndefined();
  });

  it('reads batches of state keys, mapping missing keys to undefined', async () => {
    const target = createFallbackOmegaTarget();
    await target.state('a', 1);
    await expect(target.state(['a', 'b'])).resolves.toEqual([1, undefined]);
  });

  it('ignores the value argument when called with an array plus a value (quirky but harmless)', async () => {
    const target = createFallbackOmegaTarget();
    await target.state('a', 'kept');
    // Not a public overload; the implementation only sets state for string names.
    const stateAsPlainFn = target.state as unknown as (
      nameOrNames: string | string[],
      value?: unknown
    ) => Promise<unknown>;
    await expect(stateAsPlainFn(['a'], 'ignored')).resolves.toEqual(['kept']);
    await expect(target.state('a')).resolves.toBe('kept');
  });

  it('persists lastUrl through localStorage and tolerates broken storage', () => {
    const target = createFallbackOmegaTarget();
    localStorage.clear();
    expect(target.lastUrl('https://example.com/path')).toBe('https://example.com/path');
    expect(localStorage.getItem('omega.local.web.last_url')).toBe('"https://example.com/path"');
    expect(target.lastUrl()).toBe('https://example.com/path');

    // Legacy raw (non-JSON) values still fall back cleanly on read.
    localStorage.setItem('omega.local.web.last_url', 'https://legacy.example/');
    expect(target.lastUrl()).toBe('https://legacy.example/');

    localStorage.removeItem('omega.local.web.last_url');
    expect(target.lastUrl()).toBeUndefined();

    installBrokenStorage();
    // setItem throws: the error is swallowed and the url is still returned.
    expect(target.lastUrl('https://broken.example')).toBe('https://broken.example');
    // getItem throws: reading returns undefined instead of crashing.
    expect(target.lastUrl()).toBeUndefined();
  });

  it('notifies callbacks on refresh only when options exist, and unsubscribes cleanly', async () => {
    const target = createFallbackOmegaTarget();
    const cb1 = vi.fn();
    const cb2 = vi.fn();
    const unsubscribe1 = target.addOptionsChangeCallback(cb1);
    target.addOptionsChangeCallback(cb2);

    target.options = { '-confirmDeletion': true };
    await expect(target.refresh('payload')).resolves.toBe('payload');
    expect(cb1).toHaveBeenCalledWith({ '-confirmDeletion': true });
    expect(cb2).toHaveBeenCalledWith({ '-confirmDeletion': true });

    if (unsubscribe1) unsubscribe1();
    await target.refresh();
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(2);

    // Unsubscribing twice must not remove other callbacks (indexOf < 0 branch).
    if (unsubscribe1) unsubscribe1();
    await target.refresh();
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(3);
  });

  it('does not notify callbacks on refresh when options are null', async () => {
    const target = createFallbackOmegaTarget();
    const cb = vi.fn();
    target.addOptionsChangeCallback(cb);
    await target.refresh();
    expect(cb).not.toHaveBeenCalled();
  });

  it('exposes no-op fallbacks for the remaining OmegaTargetApi surface', async () => {
    const target = createFallbackOmegaTarget();
    expect(target.options).toBeNull();
    expect(target.getMessage('anything')).toBe('');
    await expect(target.renameProfile('a', 'b')).resolves.toBeUndefined();
    await expect(target.replaceRef('a', 'b')).resolves.toBeUndefined();
    await expect(target.optionsPatch({})).resolves.toBeUndefined();
    await expect(target.resetOptions()).resolves.toBeUndefined();
    await expect(target.openOptions('#/ui')).resolves.toBeUndefined();
    await expect(target.applyProfile('direct')).resolves.toBeUndefined();
    expect(target.applyProfileNoReply('direct')).toBeUndefined();
    await expect(target.addTempRule('example.com', 'direct', 1)).resolves.toBeUndefined();
    await expect(
      target.addCondition({ conditionType: 'HostWildcardCondition', pattern: '*.corp' }, 'direct')
    ).resolves.toBeUndefined();
    await expect(
      target.addProfile({ name: 'p', profileType: 'FixedProfile', bypassList: [] })
    ).resolves.toBeUndefined();
    await expect(target.setDefaultProfile('a', 'b')).resolves.toBeUndefined();
    await expect(target.getActivePageInfo()).resolves.toBeNull();
    await expect(target.refreshActivePage()).resolves.toBeUndefined();
    expect(target.openManage()).toBeUndefined();
    expect(target.openShortcutConfig()).toBeUndefined();
    expect(target.setRequestInfoCallback(() => undefined)).toBeUndefined();
  });
});

describe('getOmegaTarget', () => {
  it('prefers window.OmegaTargetWeb when present', () => {
    const fake = createFallbackOmegaTarget();
    window.OmegaTargetWeb = fake;
    expect(getOmegaTarget()).toBe(fake);
    delete window.OmegaTargetWeb;
  });

  it('returns a stable cached fallback when window.OmegaTargetWeb is absent', () => {
    const first = getOmegaTarget();
    const second = getOmegaTarget();
    expect(first).toBe(second);
    expect(first).not.toBe(createFallbackOmegaTarget());
  });

  it('falls back to the cached fallback when window itself is unavailable', () => {
    const before = getOmegaTarget();
    vi.stubGlobal('window', undefined);
    try {
      expect(getOmegaTarget()).toBe(before);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('OmegaTargetProvider / useOmegaTarget', () => {
  let seen: OmegaTargetApi | null = null;
  function Probe(): null {
    seen = useOmegaTarget();
    return null;
  }

  it('provides the given target through context', () => {
    const custom = createFallbackOmegaTarget();
    seen = null;
    render(
      React.createElement(OmegaTargetProvider, {
        target: custom,
        children: React.createElement(Probe),
      })
    );
    expect(seen).toBe(custom);
  });

  it('falls back to getOmegaTarget when the provider gets no target', () => {
    seen = null;
    render(
      React.createElement(OmegaTargetProvider, {
        children: React.createElement(Probe),
      })
    );
    expect(seen).toBe(getOmegaTarget());
  });

  it('useOmegaTarget without any provider returns the global target', () => {
    seen = null;
    render(React.createElement(Probe));
    expect(seen).toBe(getOmegaTarget());
  });
});

describe('i18n tr', () => {
  function targetWithMessages(messages: Record<string, string>): OmegaTargetApi {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key, subs) => {
      const base = messages[key] ?? '';
      if (!base) return '';
      if (subs === undefined) return base;
      return `${base} [${Array.isArray(subs) ? subs.join('|') : subs}]`;
    };
    return target;
  }

  it('returns the localized message for known keys', () => {
    const target = targetWithMessages({ hello: 'Hello World' });
    expect(tr('hello', undefined, target)).toBe('Hello World');
  });

  it('falls back to the key when the message is empty', () => {
    const target = targetWithMessages({});
    expect(tr('unknown_key', undefined, target)).toBe('unknown_key');
  });

  it('falls back to the key when getMessage throws', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = () => {
      throw new Error('boom');
    };
    expect(tr('any_key', 'x', target)).toBe('any_key');
  });

  it('passes string, number and array substitutions through as strings', () => {
    const target = targetWithMessages({ greet: 'Hi', count: 'N', multi: 'M' });
    expect(tr('greet', 'World', target)).toBe('Hi [World]');
    expect(tr('count', 5, target)).toBe('N [5]');
    expect(tr('multi', [1, 2], target)).toBe('M [1|2]');
  });

  it('uses the global target when none is passed', () => {
    const fake = targetWithMessages({ ping: 'pong' });
    window.OmegaTargetWeb = fake;
    expect(tr('ping')).toBe('pong');
    // Fallback target has empty messages, so unknown keys come back as-is.
    delete window.OmegaTargetWeb;
    expect(tr('never_seen_key')).toBe('never_seen_key');
  });
});

describe('i18n dispName', () => {
  it('returns an empty string for null, undefined and empty input', () => {
    const target = createFallbackOmegaTarget();
    expect(dispName(null, target)).toBe('');
    expect(dispName(undefined, target)).toBe('');
    expect(dispName('', target)).toBe('');
  });

  it('localizes builtin profile names via profile_* messages', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key) => (key === 'profile_direct' ? 'Direct' : '');
    expect(dispName('direct', target)).toBe('Direct');
  });

  it('accepts profile objects and falls back to the raw name', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key) => (key === 'profile_work' ? 'Work' : '');
    expect(
      dispName({ name: 'work', profileType: 'FixedProfile', bypassList: [] }, target)
    ).toBe('Work');
    expect(
      dispName({ name: 'MyProxy', profileType: 'FixedProfile', bypassList: [] }, target)
    ).toBe('MyProxy');
  });

  it('returns an empty string for a profile object without a name', () => {
    const target = createFallbackOmegaTarget();
    expect(dispName({ name: '', profileType: 'FixedProfile', bypassList: [] }, target)).toBe('');
  });

  it('falls back to the raw name when getMessage throws', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = () => {
      throw new Error('boom');
    };
    expect(dispName('someone', target)).toBe('someone');
  });

  it('uses the global target when none is passed', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key) => (key === 'profile_direct' ? 'Direct' : '');
    window.OmegaTargetWeb = target;
    expect(dispName('direct')).toBe('Direct');
  });
});

describe('getOmegaPac', () => {
  it('returns window.OmegaPac when present', () => {
    const stub = { marker: true } as unknown as OmegaPacGlobal;
    window.OmegaPac = stub;
    expect(getOmegaPac()).toBe(stub);
  });

  it('returns undefined when window.OmegaPac is absent', () => {
    expect(getOmegaPac()).toBeUndefined();
  });

  it('returns undefined when window itself is unavailable', () => {
    vi.stubGlobal('window', undefined);
    try {
      expect(getOmegaPac()).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('profiles naming helpers', () => {
  it('builds and parses attached rule-list names', () => {
    expect(ATTACHED_PREFIX).toBe('__ruleListOf_');
    expect(getAttachedName('auto switch')).toBe('__ruleListOf_auto switch');
    expect(getParentName('__ruleListOf_auto switch')).toBe('auto switch');
    expect(getParentName('regular')).toBeUndefined();
  });

  it('detects hidden and reserved profile names', () => {
    expect(isProfileNameHidden('_hidden')).toBe(true);
    expect(isProfileNameHidden('visible')).toBe(false);
    expect(isProfileNameReserved('__reserved')).toBe(true);
    expect(isProfileNameReserved('_single')).toBe(false);
  });
});

describe('profiles ordering', () => {
  const fixed = { name: 'f', profileType: 'FixedProfile', bypassList: [] } as OmegaProfile;
  const fixedG = { name: 'g', profileType: 'FixedProfile', bypassList: [] } as OmegaProfile;
  const fixedF2 = { name: 'f', profileType: 'FixedProfile', bypassList: [] } as OmegaProfile;
  const sw = {
    name: 's',
    profileType: 'SwitchProfile',
    defaultProfileName: 'direct',
    rules: [],
  } as OmegaProfile;

  it('orders by profile type before name', () => {
    expect(profileOrder(fixed, sw)).toBeLessThan(0);
    expect(profileOrder(sw, fixed)).toBeGreaterThan(0);
  });

  it('breaks ties alphabetically and returns 0 for identical names', () => {
    expect(profileOrder(fixed, fixedG)).toBe(-1);
    expect(profileOrder(fixedG, fixed)).toBe(1);
    expect(profileOrder(fixed, fixedF2)).toBe(0);
  });

  it('treats unknown profile types as order 0 (quirky but deterministic)', () => {
    const mystery = { name: 'mystery', profileType: 'MysteryProfile' } as unknown as OmegaProfile;
    expect(profileOrder(mystery, fixed)).toBeGreaterThan(0);
    expect(profileOrder(fixed, mystery)).toBeLessThan(0);
  });
});

describe('getVirtualTarget', () => {
  const options: OmegaOptions = {
    '+work': { name: 'work', profileType: 'FixedProfile', bypassList: [] },
  };
  const virtual = {
    name: 'virt',
    profileType: 'VirtualProfile',
    defaultProfileName: 'work',
  } as OmegaProfile;
  const fixed = { name: 'work', profileType: 'FixedProfile', bypassList: [] } as OmegaProfile;

  it('returns undefined for missing or non-virtual profiles', () => {
    expect(getVirtualTarget(null, options)).toBeUndefined();
    expect(getVirtualTarget(undefined, options)).toBeUndefined();
    expect(getVirtualTarget(fixed, options)).toBeUndefined();
    expect(getVirtualTarget(virtual)).toBeUndefined();
  });

  it('returns undefined when the virtual profile has no usable target name', () => {
    const noTargetName = {
      name: 'virt2',
      profileType: 'VirtualProfile',
      defaultProfileName: '',
    } as OmegaProfile;
    expect(getVirtualTarget(noTargetName, options)).toBeUndefined();

    const missingTarget = {
      name: 'virt3',
      profileType: 'VirtualProfile',
      defaultProfileName: 'absent',
    } as OmegaProfile;
    expect(getVirtualTarget(missingTarget, options)).toBeUndefined();
  });

  it('resolves the "+name" entry from options', () => {
    expect(getVirtualTarget(virtual, options)).toBe(options['+work']);
  });
});

describe('getProfileColor', () => {
  const options: OmegaOptions = {
    '+fixed': { name: 'fixed', profileType: 'FixedProfile', color: '#47b', bypassList: [] },
    '+virt': {
      name: 'virt',
      profileType: 'VirtualProfile',
      defaultProfileName: 'fixed',
    },
    '+loopA': {
      name: 'loopA',
      profileType: 'VirtualProfile',
      color: '#fa8',
      defaultProfileName: 'loopB',
    },
    '+loopB': {
      name: 'loopB',
      profileType: 'VirtualProfile',
      defaultProfileName: 'loopA',
    },
    '+plain': { name: 'plain', profileType: 'FixedProfile', bypassList: [] },
  };

  it('returns undefined for null profiles and profiles without color', () => {
    expect(getProfileColor(null, options)).toBeUndefined();
    expect(getProfileColor(null)).toBeUndefined();
    expect(getProfileColor(options['+plain'] as OmegaProfile, options)).toBeUndefined();
  });

  it('returns the profile color for a plain colored profile', () => {
    expect(getProfileColor(options['+fixed'] as OmegaProfile, options)).toBe('#47b');
  });

  it('walks the virtual chain to the first available color (virtual own color wins over target)', () => {
    expect(getProfileColor(options['+virt'] as OmegaProfile, options)).toBe('#47b');
    const coloredVirt: OmegaProfile = {
      name: 'coloredVirt',
      profileType: 'VirtualProfile',
      color: '#fa8',
      defaultProfileName: 'fixed',
    };
    expect(getProfileColor(coloredVirt, options)).toBe('#fa8');
  });

  it('breaks out of virtual loops without infinite recursion', () => {
    expect(getProfileColor(options['+loopA'] as OmegaProfile, options)).toBe('#fa8');
  });
});

describe('getSortedCustomProfiles', () => {
  const options: OmegaOptions = {
    notAProfileKey: { name: 'ignored' },
    '+missing': undefined,
    '+unnamed': { name: '', profileType: 'FixedProfile', bypassList: [] },
    '+_hidden': { name: '_hidden', profileType: 'FixedProfile', bypassList: [] },
    '+work': { name: 'work', profileType: 'FixedProfile', color: '#47b', bypassList: [] },
    '+auto': {
      name: 'auto',
      profileType: 'SwitchProfile',
      defaultProfileName: 'direct',
      rules: [],
    },
  };

  it('returns an empty list for nullish options', () => {
    expect(getSortedCustomProfiles(null)).toEqual([]);
    expect(getSortedCustomProfiles(undefined)).toEqual([]);
  });

  it('keeps only named "+" entries, sorted, hiding "_" names by default', () => {
    expect(getSortedCustomProfiles(options).map((p) => p.name)).toEqual(['work', 'auto']);
  });

  it('includes hidden profiles when includeHidden is set', () => {
    expect(getSortedCustomProfiles(options, true).map((p) => p.name)).toEqual([
      '_hidden',
      'work',
      'auto',
    ]);
  });
});

describe('isValidNewProfileName', () => {
  const options: OmegaOptions = {
    '+proxy': { name: 'proxy', profileType: 'FixedProfile', bypassList: [] },
  };

  it('rejects empty, reserved, hidden, builtin and taken names', () => {
    expect(isValidNewProfileName('', options)).toBe(false);
    expect(isValidNewProfileName('   ', options)).toBe(false);
    expect(isValidNewProfileName('__sys', options)).toBe(false);
    expect(isValidNewProfileName('_hidden', options)).toBe(false);
    expect(isValidNewProfileName('direct', options)).toBe(false);
    expect(isValidNewProfileName('system', options)).toBe(false);
    expect(isValidNewProfileName('proxy', options)).toBe(false);
  });

  it('accepts fresh names and nullish options', () => {
    expect(isValidNewProfileName('Work Proxy', options)).toBe(true);
    expect(isValidNewProfileName('anything', null)).toBe(true);
    expect(isValidNewProfileName('anything', undefined)).toBe(true);
  });
});

describe('theme helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('detectBuiltInThemeMode', () => {
    it('returns auto for empty css', () => {
      expect(detectBuiltInThemeMode('')).toBe('auto');
    });

    it('recognizes the built-in dark and light mode markers', () => {
      expect(detectBuiltInThemeMode(`${THEME_MODE_PREFIX}default-dark */\nbody{}`)).toBe('dark');
      expect(detectBuiltInThemeMode(`${THEME_MODE_PREFIX}default-light */\nbody{}`)).toBe('light');
    });

    it('returns custom for anything else', () => {
      expect(detectBuiltInThemeMode('body { color: red; }')).toBe('custom');
    });
  });

  describe('loadThemesList', () => {
    it('maps the themes.json payload into ThemeEntry objects', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          Promise.resolve({
            ok: true,
            json: async () => ({
              solarized: { dark: true },
              github: { dark: false },
            }),
          })
        )
      );
      const themes = await loadThemesList();
      expect(themes).toEqual([
        {
          dark: true,
          name: 'solarized',
          key: 'others/base16-solarized',
          displayName: '(Dark) solarized',
        },
        {
          dark: false,
          name: 'github',
          key: 'others/base16-github',
          displayName: '(Light) github',
        },
      ]);
    });

    it('returns an empty list for a non-ok response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve({ ok: false, json: async () => ({}) }))
      );
      await expect(loadThemesList()).resolves.toEqual([]);
    });

    it('returns an empty list when fetch rejects', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(new Error('offline')))
      );
      await expect(loadThemesList()).resolves.toEqual([]);
    });
  });

  describe('buildThemeCss', () => {
    function stubThemeFetch(routes: Record<string, { ok?: boolean; text?: string }>) {
      vi.stubGlobal(
        'fetch',
        vi.fn((url: string) => {
          const entry = routes[url];
          if (!entry) {
            return Promise.resolve({ ok: false, text: async () => '' });
          }
          return Promise.resolve({ ok: entry.ok ?? true, text: async () => entry.text ?? '' });
        })
      );
    }

    it('returns an empty string for an empty theme key without fetching', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await expect(buildThemeCss('')).resolves.toBe('');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('prefixes default-dark and default-light with the mode marker', async () => {
      stubThemeFetch({
        './lib/themes/variable.css': { text: 'V' },
        './lib/themes/default-dark.css': { text: 'D' },
        './lib/themes/base.css': { text: 'B' },
      });
      await expect(buildThemeCss('default-dark')).resolves.toBe(
        `${THEME_MODE_PREFIX}default-dark */\nV\nD\nB`
      );

      stubThemeFetch({
        './lib/themes/variable.css': { text: 'V' },
        './lib/themes/default-light.css': { text: 'D' },
        './lib/themes/base.css': { text: 'B' },
      });
      await expect(buildThemeCss('default-light')).resolves.toBe(
        `${THEME_MODE_PREFIX}default-light */\nV\nD\nB`
      );
    });

    it('joins the three css parts without a marker for custom themes', async () => {
      stubThemeFetch({
        './lib/themes/variable.css': { text: 'V' },
        './lib/themes/solarized.css': { text: 'S' },
        './lib/themes/base.css': { text: 'B' },
      });
      await expect(buildThemeCss('solarized')).resolves.toBe('V\nS\nB');
    });

    it('rejects when one of the css files cannot be fetched', async () => {
      stubThemeFetch({
        './lib/themes/variable.css': { ok: false },
        './lib/themes/solarized.css': { text: 'S' },
        './lib/themes/base.css': { text: 'B' },
      });
      await expect(buildThemeCss('solarized')).rejects.toThrow(
        'Failed to fetch ./lib/themes/variable.css'
      );
    });
  });

  describe('applyCustomCss', () => {
    it('does nothing when document is unavailable', () => {
      vi.stubGlobal('document', undefined);
      try {
        expect(() => applyCustomCss('body { color: red; }')).not.toThrow();
      } finally {
        vi.unstubAllGlobals();
      }
      // The early return must not have created a style element.
      expect(document.querySelector('style.om-style')).toBeNull();
    });

    it('creates and reuses a single style.om-style element', () => {
      applyCustomCss('body { color: red; }');
      const styleEl = document.querySelector('style.om-style');
      expect(styleEl).not.toBeNull();
      expect(styleEl?.textContent).toBe('body { color: red; }');

      applyCustomCss('body { color: blue; }');
      expect(document.querySelectorAll('style.om-style')).toHaveLength(1);
      expect(document.querySelector('style.om-style')?.textContent).toBe('body { color: blue; }');

      applyCustomCss('');
      expect(document.querySelector('style.om-style')?.textContent).toBe('');
    });
  });
});
describe('profile order', () => {
  it('is the same in the popup and for keyboard shortcuts', async () => {
    const nodeModuleId = 'node:module';
    const { createRequire } = (await import(/* @vite-ignore */ nodeModuleId)) as {
      createRequire: (url: string) => (id: string) => unknown;
    };
    const { Profiles } = createRequire(import.meta.url)('omega-pac/omega_pac.min.js') as {
      Profiles: { listed(options: OmegaOptions): OmegaProfile[] };
    };
    const types = ['RuleListProfile', 'SwitchProfile', 'VirtualProfile', 'PacProfile', 'FixedProfile'];
    const options: OmegaOptions = {};
    for (const profileType of types) {
      for (const name of ['b', 'B', 'a', '_', 'é']) {
        options[`+${name}${profileType}`] = { name: name + profileType, profileType };
      }
    }
    const names = (profiles: OmegaProfile[]) => profiles.map((p) => p.name);
    expect(names(Profiles.listed(options))).toEqual(names(getSortedCustomProfiles(options)));
    expect(Profiles.listed(options)).toHaveLength(20);
  });
});
