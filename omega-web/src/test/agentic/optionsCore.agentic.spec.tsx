/**
 * Agent tests for omega-web/src/options core: router.ts, helpers.ts,
 * main.tsx (entry) and OptionsContext.tsx. Main code is correct by
 * definition: quirky behavior is asserted as-is and noted in
 * agentic-test-plan.md. Production code and user tests are never modified;
 * read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import { saveAs } from 'file-saver';
import {
  baseOptions,
  makeTarget,
  setHash,
  testGetMessage,
  type TestTarget,
} from '../options/utils';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { OmegaTargetProvider } from '../../lib/omegaTarget';
import type { OmegaPacGlobal } from '../../lib/pac';
import { profileColors } from '../../lib/profiles';
import {
  hashToPath,
  parsePath,
  resolveInitialPath,
  useHashRoute,
} from '../../options/router';
import {
  deepClone,
  downloadFile,
  escapeHtml,
  fallbackBuiltinProfiles,
  filterProfiles,
  getBuiltinProfiles,
  isExperimentalBrowser,
  nameAsKey,
  profileByName,
  profileInlineHtml,
  updateRevision,
} from '../../options/helpers';
import {
  diffPatcher,
  MODAL_DISMISSED,
  OptionsProvider,
  profilePath,
  useOptions,
  type OptionsContextValue,
} from '../../options/OptionsContext';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const saveAsMock = vi.mocked(saveAs);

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
    this.store.set(key, value);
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

function makeBrowserStub(value: unknown): void {
  (globalThis as { browser?: unknown }).browser = value;
}

/** Build an OmegaPac stub whose Profiles look profiles up in the options map. */
function makePacStub(overrides: Record<string, unknown> = {}) {
  type AnyFn = (...args: any[]) => any;
  const impl: Record<string, AnyFn> = {
    byName: (name: string, options: OmegaOptions | null | undefined) =>
      options ? (options['+' + name] as OmegaProfile | undefined) : undefined,
    byKey: (key: string, options: OmegaOptions | null | undefined) =>
      options ? (options[key] as OmegaProfile | undefined) : undefined,
    create: (spec: Partial<OmegaProfile>) => ({ ...spec }) as OmegaProfile,
    referencedBySet: () => ({}) as Record<string, string>,
    updateRevision: (profile: OmegaProfile) => {
      profile.revision = 'stubrev';
    },
    script: () => ({ print_to_string: () => 'PACSCRIPT' }),
    ascii: (str: string) => str,
    ...overrides,
  };
  const spies: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const key of Object.keys(impl)) {
    spies[key] = vi.fn(impl[key]);
  }
  const pac = {
    Profiles: {
      builtinProfiles: { ...fallbackBuiltinProfiles },
      formatByType: {},
      byName: spies.byName,
      byKey: spies.byKey,
      nameAsKey: (name: string) => '+' + name,
      create: spies.create,
      each: () => undefined,
      referencedBySet: spies.referencedBySet,
      validResultProfilesFor: () => [],
      updateRevision: spies.updateRevision,
      isIncludable: () => true,
      isInclusive: () => true,
    },
    Conditions: { fromStr: () => null, str: () => '', parseIp: () => null },
    RuleList: {},
    PacGenerator: { script: spies.script, ascii: spies.ascii },
  } as unknown as OmegaPacGlobal;
  return {
    pac,
    byName: spies.byName,
    byKey: spies.byKey,
    create: spies.create,
    referencedBySet: spies.referencedBySet,
    updateRevision: spies.updateRevision,
    script: spies.script,
    ascii: spies.ascii,
  };
}

/** Captures the live OptionsContext value so internal state changes are observable. */
let capturedCtx: OptionsContextValue | null = null;
const CtxProbe: React.FC = () => {
  capturedCtx = useOptions();
  return null;
};

interface HarnessOptions {
  target?: TestTarget;
  navigate?: (path: string) => void;
  alertTimeout?: number;
}

/** Direct harness: real OptionsProvider with a context probe and an .as-main slot. */
function renderHarness(opts: HarnessOptions = {}) {
  const target = opts.target ?? makeTarget();
  window.OmegaTargetWeb = target;
  const view = render(
    <OmegaTargetProvider target={target}>
      <OptionsProvider navigate={opts.navigate} alertTimeout={opts.alertTimeout}>
        <div className="as-main" />
        <CtxProbe />
      </OptionsProvider>
    </OmegaTargetProvider>
  );
  return { ...view, target };
}

/** Render the harness and wait until the background pushed options in. */
async function renderLoadedHarness(opts: HarnessOptions = {}) {
  const view = renderHarness(opts);
  await waitFor(() => expect(capturedCtx?.options).not.toBeNull());
  return view;
}

function makeInvalidField(): HTMLInputElement {
  const invalid = document.createElement('input');
  invalid.className = 'is-invalid';
  document.querySelector('.as-main')!.appendChild(invalid);
  return invalid;
}

beforeEach(() => {
  memoryStorage.clear();
  saveAsMock.mockClear();
  capturedCtx = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === './lib/themes/bad.css') return new Response('', { status: 404 });
      return new Response(`/* ${url} */`, { status: 200 });
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  delete (globalThis as { browser?: unknown }).browser;
  setHash('');
});

describe('router.ts pure helpers', () => {
  it('hashToPath strips hashbang/#, query strings and keeps plain paths', () => {
    expect(hashToPath('')).toBe('');
    expect(hashToPath('#')).toBe('');
    expect(hashToPath('#/general')).toBe('/general');
    expect(hashToPath('#!/general')).toBe('/general');
    expect(hashToPath('#/profile/work?help=condition')).toBe('/profile/work');
    expect(hashToPath('/io')).toBe('/io');
  });

  it('parsePath resolves simple routes, encoded profile names and rejects junk', () => {
    for (const name of ['ui', 'general', 'io', 'theme', 'builtin', 'about'] as const) {
      expect(parsePath('/' + name)).toEqual({ name, path: '/' + name });
    }
    expect(parsePath('/profile/' + encodeURIComponent('my proxy/1'))).toMatchObject({
      name: 'profile',
      path: '/profile/my%20proxy%2F1',
      profileName: 'my proxy/1',
    });
    // Invalid URI encoding keeps the raw value (decodeURIComponent threw).
    expect(parsePath('/profile/%zz')).toEqual({
      name: 'profile',
      path: '/profile/%zz',
      profileName: '%zz',
    });
    // An empty profile segment is not a route.
    expect(parsePath('/profile/')).toBeNull();
    expect(parsePath('/nope')).toBeNull();
    expect(parsePath('')).toBeNull();
  });

  it('resolveInitialPath restores lastUrl for empty hashes and falls back to /about', () => {
    expect(resolveInitialPath('', () => '/io')).toBe('/io');
    expect(resolveInitialPath('#', () => '/theme')).toBe('/theme');
    expect(resolveInitialPath('#/', () => '/ui')).toBe('/ui');
    // lastUrl missing or unparseable -> /about
    expect(resolveInitialPath('', () => undefined)).toBe('/about');
    expect(resolveInitialPath('', () => '/bogus')).toBe('/about');
    expect(resolveInitialPath('')).toBe('/about');
    // Valid paths win over lastUrl; unknown paths fall back to /about.
    expect(resolveInitialPath('#/theme', () => '/io')).toBe('/theme');
    expect(resolveInitialPath('#/bogus', () => '/io')).toBe('/about');
    expect(resolveInitialPath('#/profile/work', () => '/io')).toBe('/profile/work');
  });
});

describe('useHashRoute', () => {
  it('initializes from the current hash and reports the route', () => {
    setHash('/io');
    const { result } = renderHook(() => useHashRoute());
    expect(result.current).toEqual({ name: 'io', path: '/io' });
  });

  it('keeps hashbang URLs as-is but normalizes unknown initial hashes', () => {
    // Quirk: hashToPath() strips '#!' for the comparison, so a hashbang URL
    // already "matches" the resolved route and is never rewritten on mount.
    setHash('!/general');
    const { result } = renderHook(() => useHashRoute());
    expect(result.current.path).toBe('/general');
    expect(window.location.hash).toBe('#!/general');

    setHash('/bogus');
    const second = renderHook(() => useHashRoute());
    expect(second.result.current.path).toBe('/about');
    expect(window.location.hash).toBe('#/about');
  });

  it('restores lastUrl for an empty hash, syncs the URL and fires onRouteChange', () => {
    setHash('');
    const onRouteChange = vi.fn();
    renderHook(() => useHashRoute({ lastUrl: () => '/theme', onRouteChange }));
    expect(window.location.hash).toBe('#/theme');
    expect(onRouteChange).toHaveBeenCalledWith({ name: 'theme', path: '/theme' });
  });

  it('follows hashchange, honors canLeave and normalizes unknown paths', async () => {
    setHash('/ui');
    const canLeave = vi.fn(() => false);
    const onRouteChange = vi.fn();
    const { unmount } = renderHook(() => useHashRoute({ canLeave, onRouteChange }));
    expect(onRouteChange).toHaveBeenCalledTimes(1);

    // canLeave refuses: the URL is pushed back to the current route.
    act(() => {
      window.location.hash = '#/general';
    });
    await waitFor(() => expect(canLeave).toHaveBeenCalled());
    expect(window.location.hash).toBe('#/ui');
    expect(onRouteChange).toHaveBeenCalledTimes(1);

    // Allowed and unknown: normalized to /about.
    canLeave.mockReturnValue(true);
    act(() => {
      window.location.hash = '#/nope';
    });
    await waitFor(() => expect(window.location.hash).toBe('#/about'));
    await waitFor(() =>
      expect(onRouteChange).toHaveBeenCalledWith({ name: 'about', path: '/about' })
    );

    // A hashchange whose path matches the current route is ignored, even when
    // the raw hash differs (hashbang form): hashToPath strips the '#!'.
    // jsdom queues hashchange on a setTimeout(0) task, so yield to a real
    // timer (inside act) before asserting; the guard leaves the URL untouched.
    const calls = onRouteChange.mock.calls.length;
    act(() => {
      window.location.hash = '#!/about';
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onRouteChange).toHaveBeenCalledTimes(calls);
    expect(window.location.hash).toBe('#!/about');

    // Unmount removes the listener: further hash changes are inert.
    unmount();
    act(() => {
      window.location.hash = '#/io';
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(onRouteChange).toHaveBeenCalledTimes(calls);
  });
});

describe('helpers.ts', () => {
  it('getBuiltinProfiles prefers OmegaPac and falls back when absent/incomplete', () => {
    expect(getBuiltinProfiles()).toBe(fallbackBuiltinProfiles);
    expect(fallbackBuiltinProfiles['+direct']).toMatchObject({
      name: 'direct',
      profileType: 'DirectProfile',
      builtin: true,
    });
    expect(fallbackBuiltinProfiles['+system']).toMatchObject({
      name: 'system',
      profileType: 'SystemProfile',
      builtin: true,
    });

    const custom: Record<string, OmegaProfile> = {
      '+custom': { name: 'custom', profileType: 'DirectProfile' },
    };
    window.OmegaPac = {
      Profiles: { builtinProfiles: custom },
    } as unknown as OmegaPacGlobal;
    expect(getBuiltinProfiles()).toBe(custom);

    // OmegaPac present but no builtinProfiles map -> fallback again.
    window.OmegaPac = { Profiles: {} } as unknown as OmegaPacGlobal;
    expect(getBuiltinProfiles()).toBe(fallbackBuiltinProfiles);
  });

  it('deepClone passes nullish values through and clones objects by value', () => {
    expect(deepClone(undefined)).toBeUndefined();
    expect(deepClone(null)).toBeNull();
    const source = { a: { b: [1, 2] } };
    const clone = deepClone(source);
    expect(clone).toEqual(source);
    expect(clone).not.toBe(source);
    expect(clone.a).not.toBe(source.a);
  });

  it('nameAsKey prefixes a plus sign', () => {
    expect(nameAsKey('work')).toBe('+work');
  });

  it('profileByName resolves via OmegaPac, builtins and the options map', () => {
    const options = baseOptions();
    expect(profileByName(null, options)).toBeUndefined();
    expect(profileByName('', options)).toBeUndefined();
    expect(profileByName('work', undefined)).toBeUndefined();

    // No OmegaPac: builtin keys resolve, then the options map.
    expect(profileByName('direct', options)).toBe(fallbackBuiltinProfiles['+direct']);
    expect(profileByName('system', options)).toBe(fallbackBuiltinProfiles['+system']);
    expect(profileByName('work', options)).toBe(options['+work']);
    expect(profileByName('ghost', options)).toBeUndefined();

    // OmegaPac.byName wins when it answers.
    const resolved: OmegaProfile = { name: 'pac', profileType: 'DirectProfile' };
    const { pac } = makePacStub({ byName: vi.fn(() => resolved) });
    window.OmegaPac = pac;
    expect(profileByName('pac', options)).toBe(resolved);

    // A throwing byName falls through to the local lookup.
    const throwing = makePacStub({
      byName: vi.fn(() => {
        throw new Error('boom');
      }),
    });
    window.OmegaPac = throwing.pac;
    expect(profileByName('direct', options)).toBe(fallbackBuiltinProfiles['+direct']);
    expect(profileByName('work', options)).toBe(options['+work']);
  });

  it('filterProfiles applies all/visible/sorted filters with builtins and name rules', () => {
    expect(filterProfiles(null, 'all')).toEqual([]);
    expect(filterProfiles(undefined, 'visible')).toEqual([]);

    const options = {
      '+work': { name: 'work', profileType: 'FixedProfile' },
      '+auto': { name: 'auto', profileType: 'SwitchProfile' },
      '+_secret': { name: '_secret', profileType: 'FixedProfile' },
      '+__res': { name: '__res', profileType: 'FixedProfile' },
      '+broken': { name: 123 },
      '-flag': true,
    } as unknown as OmegaOptions;

    // 'all': hides hidden (and therefore reserved) names, appends builtins.
    const all = filterProfiles(options, 'all');
    expect(all.map((p) => p.name)).toEqual(['work', 'auto', 'direct', 'system']);
    // 'visible': drops reserved names, keeps hidden ones, unsorted (key order).
    const visible = filterProfiles(options, 'visible');
    expect(visible.map((p) => p.name)).toEqual(['work', 'auto', '_secret']);
    // 'sorted': drops reserved names and sorts by type order then name.
    const sorted = filterProfiles(options, 'sorted');
    expect(sorted.map((p) => p.name)).toEqual(['_secret', 'work', 'auto']);
  });

  it('downloadFile delegates to file-saver without a BOM', () => {
    const blob = new Blob(['x'], { type: 'text/plain' });
    downloadFile(blob, 'out.txt');
    expect(saveAsMock).toHaveBeenCalledWith(blob, 'out.txt', { autoBom: false });
  });

  it('escapeHtml escapes the five markup-sensitive characters', () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
    expect(escapeHtml('')).toBe('');
  });

  it('profileInlineHtml wraps the display name in an escaped span', () => {
    window.OmegaTargetWeb = makeTarget();
    expect(profileInlineHtml('work')).toBe('<span class="as-profile-inline">work</span>');
    expect(profileInlineHtml({ name: 'work', profileType: 'FixedProfile' })).toBe(
      '<span class="as-profile-inline">work</span>'
    );
    expect(profileInlineHtml(null)).toBe('<span class="as-profile-inline"></span>');
    expect(profileInlineHtml(undefined)).toBe('<span class="as-profile-inline"></span>');
  });

  it('isExperimentalBrowser detects proxy registration APIs', () => {
    expect(isExperimentalBrowser()).toBe(false);
    makeBrowserStub({ proxy: { register: vi.fn() } });
    expect(isExperimentalBrowser()).toBe(true);
    makeBrowserStub({ proxy: { registerProxyScript: vi.fn() } });
    expect(isExperimentalBrowser()).toBe(true);
    makeBrowserStub({ proxy: {} });
    expect(isExperimentalBrowser()).toBe(false);
    makeBrowserStub({});
    expect(isExperimentalBrowser()).toBe(false);
  });

  it('updateRevision stamps revisions via OmegaPac or a hex timestamp', () => {
    const profile: OmegaProfile = { name: 'work', profileType: 'FixedProfile' };
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(0xabc);
    updateRevision(profile);
    expect(profile.revision).toBe('abc');
    nowSpy.mockRestore();

    const { pac, updateRevision: pacUpdate } = makePacStub();
    window.OmegaPac = pac;
    updateRevision(profile);
    expect(pacUpdate).toHaveBeenCalledWith(profile);
    expect(profile.revision).toBe('stubrev');
  });
});

describe('OptionsContext exports', () => {
  it('profilePath encodes the profile name and MODAL_DISMISSED is the dismiss sentinel', () => {
    expect(profilePath('work')).toBe('/profile/work');
    expect(profilePath('my proxy/1')).toBe('/profile/my%20proxy%2F1');
    expect(MODAL_DISMISSED).toBe('dismissed');
  });

  it('diffPatcher is a working jsondiffpatch instance', () => {
    expect(diffPatcher.diff({ a: 1 }, { a: 1 })).toBeUndefined();
    expect(diffPatcher.diff({ a: 1 }, { a: 2 })).toBeDefined();
  });

  it('useOptions throws outside <OptionsProvider>', () => {
    const Orphan: React.FC = () => {
      useOptions();
      return null;
    };
    expect(() => render(<Orphan />)).toThrow(
      'useOptions must be used inside <OptionsProvider>'
    );
  });
});

describe('OptionsContext: loading and null options', () => {
  it('stays unloaded when the target has no options and guards every action', async () => {
    const target = makeTarget();
    target.options = null;
    renderHarness({ target });
    await act(async () => {});

    expect(capturedCtx!.options).toBeNull();
    expect(capturedCtx!.optionsOld).toBeNull();
    expect(capturedCtx!.optionsDirty).toBe(false);

    const mutator = vi.fn();
    act(() => capturedCtx!.updateOptions(mutator));
    expect(mutator).not.toHaveBeenCalled();
    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    expect(capturedCtx!.options).toBeNull();
    await expect(capturedCtx!.applyOptions()).resolves.toBe(false);
    act(() => capturedCtx!.revertOptions());
    expect(capturedCtx!.options).toBeNull();
    expect(capturedCtx!.profileByName('work')).toBeUndefined();
  });
});

describe('OptionsContext: dirty diffing, apply and revert', () => {
  it('marks options dirty only when the draft actually differs', async () => {
    const { target } = await renderLoadedHarness();
    expect(capturedCtx!.optionsDirty).toBe(false);

    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    expect(capturedCtx!.optionsDirty).toBe(true);

    // Setting the same value back clears the dirty flag (no diff).
    act(() => capturedCtx!.setOption('-confirmDeletion', false));
    expect(capturedCtx!.optionsDirty).toBe(false);
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('updateOptions mutates a deep clone and leaves the old state untouched', async () => {
    await renderLoadedHarness();
    const before = capturedCtx!.options!;
    act(() =>
      capturedCtx!.updateOptions((draft) => {
        draft['-confirmDeletion'] = true;
      })
    );
    expect(capturedCtx!.options).not.toBe(before);
    expect(before['-confirmDeletion']).toBe(false);
    expect(capturedCtx!.options!['-confirmDeletion']).toBe(true);
  });

  it('applyOptions sends the jsondiffpatch delta and toasts success', async () => {
    const { target } = await renderLoadedHarness();
    act(() => capturedCtx!.setOption('-confirmDeletion', true));

    const ok = await act(async () => await capturedCtx!.applyOptions());
    expect(ok).toBe(true);
    expect(target.optionsPatch).toHaveBeenCalledTimes(1);
    const patch = target.optionsPatch.mock.calls[0][0];
    const applied = diffPatcher.patch(
      deepClone(capturedCtx!.optionsOld),
      patch
    ) as OmegaOptions;
    expect(applied['-confirmDeletion']).toBe(true);
    expect(capturedCtx!.toast).toEqual({ type: 'success', message: 'options_saveSuccess' });
  });

  it('applyOptions is a no-op without changes and blocks on invalid forms', async () => {
    const { target } = await renderLoadedHarness();
    const noChanges = await act(async () => await capturedCtx!.applyOptions());
    expect(noChanges).toBe(false);
    expect(target.optionsPatch).not.toHaveBeenCalled();

    const invalid = makeInvalidField();
    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    const blocked = await act(async () => await capturedCtx!.applyOptions());
    expect(blocked).toBe(false);
    expect(document.activeElement).toBe(invalid);
    expect(capturedCtx!.toast).toEqual({ type: 'error', message: 'options_formInvalid' });
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('registerApplyGuard can veto applying until unregistered', async () => {
    const { target } = await renderLoadedHarness();
    const guard = vi.fn(() => false);
    let unregister!: () => void;
    act(() => {
      unregister = capturedCtx!.registerApplyGuard(guard);
    });
    act(() => capturedCtx!.setOption('-confirmDeletion', true));

    const vetoed = await act(async () => await capturedCtx!.applyOptions());
    expect(vetoed).toBe(false);
    expect(target.optionsPatch).not.toHaveBeenCalled();

    act(() => unregister());
    const allowed = await act(async () => await capturedCtx!.applyOptions());
    expect(allowed).toBe(true);
    expect(target.optionsPatch).toHaveBeenCalledTimes(1);
  });

  it('revertOptions restores the loaded options only while dirty', async () => {
    await renderLoadedHarness();
    act(() => capturedCtx!.revertOptions());
    expect(capturedCtx!.optionsDirty).toBe(false);
    expect(capturedCtx!.options).toEqual(capturedCtx!.optionsOld);

    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    act(() => capturedCtx!.revertOptions());
    expect(capturedCtx!.optionsDirty).toBe(false);
    expect(capturedCtx!.options!['-confirmDeletion']).toBe(false);
  });

  it('resetOptions toasts success and returns the result, or toasts and rethrows errors', async () => {
    const { target } = await renderLoadedHarness();
    target.resetOptions = vi.fn(() => Promise.resolve('reset-result'));
    const result = await act(async () => await capturedCtx!.resetOptions());
    expect(result).toBe('reset-result');
    expect(target.resetOptions).toHaveBeenCalledWith(undefined);
    expect(capturedCtx!.toast).toEqual({ type: 'success', message: 'options_resetSuccess' });

    const err = new Error('reset failed');
    target.resetOptions = vi.fn(() => Promise.reject(err));
    let caught: unknown;
    await act(async () => {
      try {
        await capturedCtx!.resetOptions('x');
      } catch (e) {
        caught = e;
      }
    });
    expect(caught).toBe(err);
    expect(capturedCtx!.toast).toEqual({ type: 'error', message: 'Error: reset failed' });
  });
});

describe('OptionsContext: exportScript', () => {
  it('sets the force-fix flag, needs a resolvable profile and refuses Direct/System', async () => {
    const { target } = await renderLoadedHarness();

    // No profile name anywhere: nothing happens.
    await act(async () => await capturedCtx!.exportScript());
    expect(window.FORCEFIXEXPORTSCRIPTFORSOCKS).toBe(false);
    expect(saveAsMock).not.toHaveBeenCalled();

    // shiftKey sets the force-fix flag.
    await act(async () => await capturedCtx!.exportScript({ shiftKey: true }, 'work'));
    expect(window.FORCEFIXEXPORTSCRIPTFORSOCKS).toBe(true);

    // Unknown profile name: silent return.
    await act(async () => await capturedCtx!.exportScript(null, 'ghost'));
    expect(saveAsMock).not.toHaveBeenCalled();
    expect(capturedCtx!.toast).toBeNull();

    // Direct profiles refuse PAC export with a warning.
    await act(async () => await capturedCtx!.exportScript(null, 'direct'));
    expect(saveAsMock).not.toHaveBeenCalled();
    expect(capturedCtx!.toast).toEqual({
      type: 'warning',
      message:
        'Exporting Direct or System Proxy as a PAC script is not supported. Switch to a custom profile or export from a profile page.',
    });
    expect(target.state).toBeDefined();
  });

  it('reads the current profile name from state when no name is passed', async () => {
    const { target } = await renderLoadedHarness();
    await target.state('currentProfileName', 'work');
    await act(async () => await capturedCtx!.exportScript(null));
    // Without OmegaPac the export stops before generating anything.
    expect(saveAsMock).not.toHaveBeenCalled();
  });

  it('generates and downloads the PAC script, sanitizing the file name', async () => {
    const { pac, script, ascii } = makePacStub();
    window.OmegaPac = pac;
    const options = {
      ...baseOptions(),
      '+my proxy/1': { name: 'my proxy/1', profileType: 'FixedProfile' },
    };
    await renderLoadedHarness({ target: makeTarget(options) });

    await act(async () => await capturedCtx!.exportScript(null, 'my proxy/1'));
    expect(script).toHaveBeenCalledTimes(1);
    expect(ascii).toHaveBeenCalledWith('PACSCRIPT');
    expect(saveAsMock).toHaveBeenCalledTimes(1);
    const [blob, fileName, optionsArg] = saveAsMock.mock.calls[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(fileName).toBe('AirSwitchProfile_my_proxy_1.pac');
    expect(optionsArg).toEqual({ autoBom: false });
    expect(capturedCtx!.toast).toBeNull();
  });

  it('toasts options_profileNotFound when the generator reports a missing profile', async () => {
    const { pac, script } = makePacStub();
    script.mockImplementation((_options, _profileName, opts) => {
      (opts as { profileNotFound?: (name: string) => string })?.profileNotFound?.('ghost');
      return { print_to_string: () => 'PACSCRIPT' };
    });
    window.OmegaPac = pac;
    await renderLoadedHarness();

    await act(async () => await capturedCtx!.exportScript(null, 'work'));
    expect(saveAsMock).toHaveBeenCalledTimes(1);
    expect(capturedCtx!.toast).toEqual({
      type: 'error',
      message: testGetMessage('options_profileNotFound', ['ghost']),
    });
  });
});

describe('OptionsContext: changeTheme and custom CSS', () => {
  it('changeTheme builds the CSS, stores it in options and applies it', async () => {
    await renderLoadedHarness();
    await act(async () => await capturedCtx!.changeTheme('mytheme'));
    const expected = [
      '/* ./lib/themes/variable.css */',
      '/* ./lib/themes/mytheme.css */',
      '/* ./lib/themes/base.css */',
    ].join('\n');
    expect(capturedCtx!.customCss).toBe(expected);
    expect(capturedCtx!.options!['-customCss']).toBe(expected);
    expect(document.querySelector('style.om-style')?.textContent).toBe(expected);
  });

  it('changeTheme falls back to empty CSS when the theme fetch fails', async () => {
    await renderLoadedHarness();
    await act(async () => await capturedCtx!.changeTheme('bad'));
    expect(capturedCtx!.customCss).toBe('');
    expect(capturedCtx!.options!['-customCss']).toBe('');
    expect(document.querySelector('style.om-style')?.textContent).toBe('');
  });

  it('changeTheme with an empty key skips the fetch entirely', async () => {
    await renderLoadedHarness();
    await act(async () => await capturedCtx!.changeTheme(''));
    expect(fetch).not.toHaveBeenCalled();
    expect(capturedCtx!.customCss).toBe('');
  });

  it('loads the stored customCss on mount (while options are still null)', async () => {
    // Quirk: once options load, the applied CSS comes from options['-customCss']
    // and the separately loaded customCss state is only used while options are
    // null. Assert the pre-options load here.
    const target = makeTarget();
    target.options = null;
    await target.state('customCss', 'body{color:red}');
    renderHarness({ target });
    await waitFor(() => expect(capturedCtx!.customCss).toBe('body{color:red}'));
    expect(document.querySelector('style.om-style')?.textContent).toBe('body{color:red}');
  });

  it('keeps empty customCss when the initial state read rejects', async () => {
    const target = makeTarget();
    target.state = vi.fn((name: string) =>
      name === 'customCss' ? Promise.reject(new Error('boom')) : Promise.resolve(undefined)
    ) as unknown as TestTarget['state'];
    renderHarness({ target });
    await act(async () => {});
    expect(capturedCtx!.customCss).toBe('');
  });

  it('ignores late customCss resolutions and change callbacks after unmount', async () => {
    let resolveCss!: (css: string) => void;
    const changeCallbacks: Array<(options: OmegaOptions) => void> = [];
    const target = makeTarget();
    target.state = vi.fn((name: string) =>
      name === 'customCss'
        ? new Promise<string>((resolve) => {
            resolveCss = resolve;
          })
        : Promise.resolve(undefined)
    ) as unknown as TestTarget['state'];
    target.addOptionsChangeCallback = vi.fn((cb: (options: OmegaOptions) => void) => {
      changeCallbacks.push(cb);
      // A no-op unsubscribe keeps the callback registered past cleanup, so the
      // cancelled guard inside the provider is what stops late updates.
      return () => undefined;
    });
    const view = renderHarness({ target });
    await act(async () => {});
    view.unmount();

    await act(async () => {
      resolveCss('body{color:blue}');
      changeCallbacks.forEach((cb) => cb(baseOptions()));
    });
    // Neither late write touched the DOM: the cancelled guard dropped them.
    expect(document.querySelector('style.om-style')?.textContent ?? '').not.toBe(
      'body{color:blue}'
    );
  });

  it('survives cleanup when addOptionsChangeCallback returns no unsubscribe', async () => {
    const target = makeTarget();
    target.addOptionsChangeCallback = vi.fn(() => undefined);
    const view = renderHarness({ target });
    expect(() => view.unmount()).not.toThrow();
  });
});

describe('OptionsContext: lookup, navigation and experimental browser', () => {
  it('profileByName resolves through the current options draft', async () => {
    await renderLoadedHarness();
    expect(capturedCtx!.profileByName('work')?.name).toBe('work');
    expect(capturedCtx!.profileByName('ghost')).toBeUndefined();
    expect(capturedCtx!.profileByName(null)).toBeUndefined();
  });

  it('navigate defaults to assigning the location hash', async () => {
    setHash('/ui');
    await renderLoadedHarness();
    act(() => capturedCtx!.navigate('/io'));
    expect(window.location.hash).toBe('#/io');
  });

  it('reports the experimental browser state from the proxy registration API', async () => {
    makeBrowserStub({ proxy: { register: vi.fn() } });
    await renderLoadedHarness();
    expect(capturedCtx!.isExperimental).toBe(true);
    expect(capturedCtx!.pacProfilesUnsupported).toBe(true);
  });
});

describe('OptionsContext: modal plumbing', () => {
  it('openModal tracks one active modal, rejects predecessors and resolves via closeModal', async () => {
    await renderLoadedHarness();

    let first!: Promise<unknown>;
    act(() => {
      first = capturedCtx!.openModal({ kind: 'newProfile' });
    });
    expect(capturedCtx!.activeModal?.descriptor).toEqual({ kind: 'newProfile' });

    let second!: Promise<unknown>;
    act(() => {
      second = capturedCtx!.openModal({ kind: 'applyOptionsConfirm' });
    });
    await expect(first).rejects.toBe(MODAL_DISMISSED);
    expect(capturedCtx!.activeModal?.descriptor).toEqual({ kind: 'applyOptionsConfirm' });

    act(() => capturedCtx!.closeModal('done'));
    await expect(second).resolves.toBe('done');
    expect(capturedCtx!.activeModal).toBeNull();

    // Closing/dismissing with no modal open is harmless.
    act(() => capturedCtx!.dismissModal());
    act(() => capturedCtx!.closeModal());
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('applyOptionsConfirm validates, skips clean states and applies after confirmation', async () => {
    const { target } = await renderLoadedHarness();

    // Clean state: no confirmation needed.
    await expect(act(async () => await capturedCtx!.applyOptionsConfirm())).resolves.toBe(true);
    expect(capturedCtx!.activeModal).toBeNull();

    // Dirty state: the confirm modal gates applying.
    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    let pending!: Promise<boolean | void>;
    act(() => {
      pending = capturedCtx!.applyOptionsConfirm();
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toEqual({ kind: 'applyOptionsConfirm' })
    );
    let result: boolean | void = undefined;
    await act(async () => {
      capturedCtx!.closeModal();
      result = await pending;
    });
    expect(result).toBe(true);
    expect(target.optionsPatch).toHaveBeenCalledTimes(1);
  });

  it('applyOptionsConfirm throws form_invalid and rejects dismissed modals', async () => {
    await renderLoadedHarness();

    const invalid = makeInvalidField();
    let thrown: unknown;
    await act(async () => {
      try {
        await capturedCtx!.applyOptionsConfirm();
      } catch (e) {
        thrown = e;
      }
    });
    expect(thrown).toBe('form_invalid');
    expect(document.activeElement).toBe(invalid);
    invalid.remove();

    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    let pending!: Promise<boolean | void>;
    act(() => {
      pending = capturedCtx!.applyOptionsConfirm();
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await expect(pending).rejects.toBe(MODAL_DISMISSED);
  });
});

describe('OptionsContext: newProfile', () => {
  it('creates via OmegaPac, assigns a random color, stamps a revision and navigates', async () => {
    const { pac, create } = makePacStub();
    window.OmegaPac = pac;
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.newProfile();
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toEqual({ kind: 'newProfile' })
    );
    await act(async () => {
      capturedCtx!.closeModal({ name: 'newp', profileType: 'FixedProfile' });
      await pending;
    });

    expect(create).toHaveBeenCalledWith({ name: 'newp', profileType: 'FixedProfile' });
    const created = capturedCtx!.options!['+newp'] as OmegaProfile;
    expect(created.name).toBe('newp');
    expect(profileColors).toContain(created.color);
    expect(created.revision).toBe('stubrev');
    expect(navigate).toHaveBeenCalledWith('/profile/newp');
  });

  it('keeps a color the created profile already carries', async () => {
    const { pac, create } = makePacStub();
    create.mockReturnValue({
      name: 'newp',
      profileType: 'FixedProfile',
      color: '#123',
    } as OmegaProfile);
    window.OmegaPac = pac;
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.newProfile();
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal({ name: 'newp', profileType: 'FixedProfile' });
      await pending;
    });
    expect((capturedCtx!.options!['+newp'] as OmegaProfile).color).toBe('#123');
  });

  it('builds the profile from the spec and stamps a hex revision without OmegaPac', async () => {
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.newProfile();
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal({ name: 'plain', profileType: 'DirectProfile' });
      await pending;
    });
    const plain = capturedCtx!.options!['+plain'] as OmegaProfile;
    expect(plain).toMatchObject({ name: 'plain', profileType: 'DirectProfile' });
    expect(profileColors).toContain(plain.color);
    expect(plain.revision).toMatch(/^[0-9a-f]+$/);
    expect(navigate).toHaveBeenCalledWith('/profile/plain');
  });

  it('swallows dismissal without touching options or navigating', async () => {
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.newProfile();
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    let settled = false;
    pending.then(
      () => (settled = true),
      () => (settled = true)
    );
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(settled).toBe(true);
    expect(capturedCtx!.options!['+newp']).toBeUndefined();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('OptionsContext: cloneProfile', () => {
  it('returns silently for an unknown source profile', async () => {
    await renderLoadedHarness();
    await act(async () => await capturedCtx!.cloneProfile('ghost'));
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('escalates the default name while copy candidates are taken', async () => {
    const options = {
      ...baseOptions(),
      '+work (copy)': { name: 'work (copy)', profileType: 'FixedProfile' },
      '+work (copy 2)': { name: 'work (copy 2)', profileType: 'FixedProfile' },
    };
    const navigate = vi.fn();
    await renderLoadedHarness({ target: makeTarget(options), navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.cloneProfile('work');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toMatchObject({
        kind: 'cloneProfile',
        fromName: 'work',
        defaultName: 'work (copy 3)',
      })
    );
    await act(async () => {
      capturedCtx!.closeModal('work (copy 3)');
      await pending;
    });
    expect((capturedCtx!.options!['+work (copy 3)'] as OmegaProfile).name).toBe(
      'work (copy 3)'
    );
    expect(navigate).toHaveBeenCalledWith('/profile/work%20(copy%203)');
  });

  it('clones the attached rule-list profile and rewrites rules and default', async () => {
    const options: OmegaOptions = {
      ...baseOptions(),
      '+work': {
        name: 'work',
        profileType: 'SwitchProfile',
        color: '#47b',
        defaultProfileName: '__ruleListOf_work',
        rules: [
          {
            condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' },
            profileName: '__ruleListOf_work',
          },
        ],
      },
      '+__ruleListOf_work': {
        name: '__ruleListOf_work',
        profileType: 'RuleListProfile',
        color: '#fa8',
      },
    };
    const navigate = vi.fn();
    await renderLoadedHarness({ target: makeTarget(options), navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.cloneProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal('work2');
      await pending;
    });

    const cloned = capturedCtx!.options!['+work2'] as OmegaProfile;
    expect(cloned.name).toBe('work2');
    expect(cloned.defaultProfileName).toBe('__ruleListOf_work2');
    expect(
      (cloned as { rules: Array<{ profileName: string }> }).rules[0].profileName
    ).toBe('__ruleListOf_work2');
    const attached = capturedCtx!.options!['+__ruleListOf_work2'] as OmegaProfile;
    expect(attached.name).toBe('__ruleListOf_work2');
    expect(attached.revision).toBeTruthy();
    // The originals are untouched.
    expect(capturedCtx!.options!['+work']).toBeDefined();
    expect(capturedCtx!.options!['+__ruleListOf_work']).toBeDefined();
    expect(navigate).toHaveBeenCalledWith('/profile/work2');
  });

  it('clones an attached profile even without rules or matching default', async () => {
    const options = {
      ...baseOptions(),
      '+__ruleListOf_work': {
        name: '__ruleListOf_work',
        profileType: 'RuleListProfile',
      },
    };
    await renderLoadedHarness({ target: makeTarget(options) });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.cloneProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal('work2');
      await pending;
    });
    expect(capturedCtx!.options!['+work2']).toBeDefined();
    expect(capturedCtx!.options!['+__ruleListOf_work2']).toBeDefined();
    // The base FixedProfile has no defaultProfileName and no rules.
    expect((capturedCtx!.options!['+work2'] as OmegaProfile).defaultProfileName).toBeUndefined();
  });

  it('swallows dismissal without cloning', async () => {
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.cloneProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(capturedCtx!.options!['+work (copy)']).toBeUndefined();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('OptionsContext: renameProfile', () => {
  it('renames through the target and navigates to the new profile', async () => {
    const { target } = await renderLoadedHarness();

    // The context signature takes only fromName; toName arrives via the modal.
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.renameProfile('work');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toEqual({
        kind: 'renameProfile',
        fromName: 'work',
      })
    );
    await act(async () => {
      capturedCtx!.closeModal('office');
      await pending;
    });
    expect(target.renameProfile).toHaveBeenCalledWith('work', 'office');
    // The default navigate prop writes the location hash.
    expect(window.location.hash).toBe('#/profile/office');
  });

  it('treats an unchanged name as a no-op', async () => {
    const { target } = await renderLoadedHarness();
    // The rename modal opens first; submitting the unchanged name is the no-op.
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.renameProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal('work');
      await pending;
    });
    expect(target.renameProfile).not.toHaveBeenCalled();
  });

  it('handles a taken attached name: temp default, delete, two applies, rename, restore', async () => {
    const options: OmegaOptions = {
      ...baseOptions(),
      '+work': {
        ...(baseOptions()['+work'] as OmegaProfile),
        defaultProfileName: 'office',
      },
      '+office': { name: 'office', profileType: 'FixedProfile', color: '#9ce' },
      '+__ruleListOf_work': { name: '__ruleListOf_work', profileType: 'RuleListProfile' },
      '+__ruleListOf_office': { name: '__ruleListOf_office', profileType: 'RuleListProfile' },
    };
    const { target } = await renderLoadedHarness({ target: makeTarget(options) });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.renameProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal('office');
      await pending;
    });

    expect(target.renameProfile).toHaveBeenCalledWith('work', 'office');
    expect(target.renameProfile).toHaveBeenCalledWith(
      '__ruleListOf_work',
      '__ruleListOf_office'
    );
    // Two applies: the temp 'direct' + delete, then the restored default.
    expect(target.optionsPatch).toHaveBeenCalledTimes(2);
    const finalOffice = capturedCtx!.options!['+office'] as OmegaProfile;
    expect(finalOffice.defaultProfileName).toBe('office');
    expect(finalOffice.revision).toMatch(/^[0-9a-f]+$/);
    // The taken attached profile was deleted from the draft.
    expect(capturedCtx!.options!['+__ruleListOf_office']).toBeUndefined();
    // The original attached profile is still present (renamed by the target).
    expect(capturedCtx!.options!['+__ruleListOf_work']).toBeDefined();
  });

  it('toasts an error when the target rename fails', async () => {
    const { target } = await renderLoadedHarness();
    target.renameProfile = vi.fn(() => Promise.reject(new Error('rename boom')));
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.renameProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal('office');
      await pending;
    });
    expect(capturedCtx!.toast).toEqual({ type: 'error', message: 'Error: rename boom' });
  });

  it('swallows form_invalid and dismissal without opening the rename modal', async () => {
    const { target } = await renderLoadedHarness();

    const invalid = makeInvalidField();
    await act(async () => await capturedCtx!.renameProfile('work'));
    expect(capturedCtx!.activeModal).toBeNull();
    expect(target.renameProfile).not.toHaveBeenCalled();
    invalid.remove();

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.renameProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(capturedCtx!.activeModal).toBeNull();
  });
});

describe('OptionsContext: deleteProfile', () => {
  it('returns silently for an unknown profile', async () => {
    await renderLoadedHarness();
    await act(async () => await capturedCtx!.deleteProfile('ghost'));
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('deletes the profile, attached list, startup and quick-switch entries', async () => {
    const options: OmegaOptions = {
      ...baseOptions(),
      '-startupProfileName': 'work',
      '-quickSwitchProfiles': ['work', 'auto'],
      '+__ruleListOf_work': { name: '__ruleListOf_work', profileType: 'RuleListProfile' },
    };
    const navigate = vi.fn();
    await renderLoadedHarness({ target: makeTarget(options), navigate });

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.deleteProfile('work');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toMatchObject({ kind: 'deleteProfile' })
    );
    await act(async () => {
      capturedCtx!.closeModal();
      await pending;
    });

    expect(capturedCtx!.options!['+work']).toBeUndefined();
    expect(capturedCtx!.options!['+__ruleListOf_work']).toBeUndefined();
    expect(capturedCtx!.options!['-startupProfileName']).toBe('');
    expect(capturedCtx!.options!['-quickSwitchProfiles']).toEqual(['auto']);
    expect(navigate).toHaveBeenCalledWith('/ui');
  });

  it('opens cannotDeleteProfile with parent-resolved refs when profiles reference it', async () => {
    const { pac, referencedBySet, byKey } = makePacStub();
    referencedBySet.mockReturnValue({
      // A plain ref keeps its key; an attached ref resolves to its parent name.
      '+auto': 'auto',
      '+junk': '__ruleListOf_x',
    });
    window.OmegaPac = pac;
    await renderLoadedHarness();

    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.deleteProfile('work');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toMatchObject({ kind: 'cannotDeleteProfile' })
    );
    const descriptor = capturedCtx!.activeModal!.descriptor as {
      kind: string;
      refs: OmegaProfile[];
    };
    // The attached ref was rewritten to its parent '+x'; '+x' has no profile,
    // so only 'auto' survives the filter.
    expect(byKey).toHaveBeenCalledWith('+auto', expect.anything());
    expect(byKey).toHaveBeenCalledWith('+x', expect.anything());
    expect(descriptor.refs.map((p) => p.name)).toEqual(['auto']);

    // Resolving (not dismissing) the modal runs the early return.
    act(() => capturedCtx!.closeModal());
    await act(async () => await pending);
    // Nothing was deleted.
    expect(capturedCtx!.options!['+work']).toBeDefined();
  });

  it('skips the ref check entirely without OmegaPac', async () => {
    await renderLoadedHarness();
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.deleteProfile('work');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toMatchObject({ kind: 'deleteProfile' })
    );
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('swallows dismissal without deleting', async () => {
    const navigate = vi.fn();
    await renderLoadedHarness({ navigate });
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.deleteProfile('work');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(capturedCtx!.options!['+work']).toBeDefined();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('OptionsContext: replaceProfile', () => {
  it('replaces refs through the target and toasts success', async () => {
    const { target } = await renderLoadedHarness();
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.replaceProfile('work', 'auto');
    });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toMatchObject({
        kind: 'replaceProfile',
        fromName: 'work',
        toName: 'auto',
      })
    );
    await act(async () => {
      capturedCtx!.closeModal({ fromName: 'work', toName: 'auto' });
      await pending;
    });
    expect(target.replaceRef).toHaveBeenCalledWith('work', 'auto');
    expect(capturedCtx!.toast).toEqual({
      type: 'success',
      message: 'options_replaceProfileSuccess',
    });
  });

  it('toasts an error when replaceRef fails', async () => {
    const { target } = await renderLoadedHarness();
    target.replaceRef = vi.fn(() => Promise.reject(new Error('ref boom')));
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.replaceProfile('work', 'auto');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    await act(async () => {
      capturedCtx!.closeModal({ fromName: 'work', toName: 'auto' });
      await pending;
    });
    expect(capturedCtx!.toast).toEqual({ type: 'error', message: 'Error: ref boom' });
  });

  it('swallows dismissal without replacing refs', async () => {
    const { target } = await renderLoadedHarness();
    let pending!: Promise<void>;
    act(() => {
      pending = capturedCtx!.replaceProfile('work', 'auto');
    });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => await pending);
    expect(target.replaceRef).not.toHaveBeenCalled();
  });
});

describe('OptionsContext: first run and welcome tour', () => {
  it('shows the welcome modal, navigates and starts the options tour on "show"', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'new');
    const navigate = vi.fn();
    await renderLoadedHarness({ target, navigate });

    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toEqual({
        kind: 'optionsWelcome',
        upgrade: false,
      })
    );
    act(() => capturedCtx!.closeModal('show'));
    await act(async () => {});
    expect(navigate).toHaveBeenCalledWith('/profile/work');
    expect(capturedCtx!.activeTour).toBe('options');
    await expect(target.state('firstRun')).resolves.toBe('');
  });

  it('does not navigate or start the tour when the welcome modal is skipped', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'new');
    const navigate = vi.fn();
    await renderLoadedHarness({ target, navigate });

    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.closeModal('skip'));
    await act(async () => {});
    expect(navigate).not.toHaveBeenCalled();
    expect(capturedCtx!.activeTour).toBeNull();
  });

  it('marks the welcome modal as an upgrade when firstRun is "upgrade"', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'upgrade');
    await renderLoadedHarness({ target });
    await waitFor(() =>
      expect(capturedCtx!.activeModal?.descriptor).toEqual({
        kind: 'optionsWelcome',
        upgrade: true,
      })
    );
  });

  it('needs a FixedProfile to offer the welcome modal', async () => {
    const options = { ...baseOptions() } as Record<string, unknown>;
    delete options['+work'];
    const target = makeTarget(options as OmegaOptions);
    await target.state('firstRun', 'new');
    await renderLoadedHarness({ target });

    await act(async () => {});
    expect(capturedCtx!.activeModal).toBeNull();
    await expect(target.state('firstRun')).resolves.toBe('');
  });

  it('stays quiet when firstRun is unset', async () => {
    await renderLoadedHarness();
    await act(async () => {});
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('checks the first run only once', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'new');
    await renderLoadedHarness({ target });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => {});

    // A second options push must not re-trigger the welcome flow.
    target.options = { ...target.options, '-confirmDeletion': true };
    await act(async () => {
      await target.refresh();
    });
    expect(capturedCtx!.activeModal).toBeNull();
  });

  it('swallows welcome dismissal without navigating', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'new');
    const navigate = vi.fn();
    await renderLoadedHarness({ target, navigate });
    await waitFor(() => expect(capturedCtx!.activeModal).not.toBeNull());
    act(() => capturedCtx!.dismissModal());
    await act(async () => {});
    expect(navigate).not.toHaveBeenCalled();
    expect(capturedCtx!.activeTour).toBeNull();
  });
});

describe('OptionsContext: toasts and alerts', () => {
  it('showAlert resolves i18n keys and plain messages, defaulting to an empty string', async () => {
    await renderLoadedHarness();
    act(() => capturedCtx!.showAlert({ type: 'success', i18n: 'options_saveSuccess' }));
    expect(capturedCtx!.toast).toEqual({ type: 'success', message: 'options_saveSuccess' });

    act(() => capturedCtx!.showAlert({ type: 'error', message: 'boom' }));
    expect(capturedCtx!.toast).toEqual({ type: 'error', message: 'boom' });

    act(() => capturedCtx!.showAlert({ type: 'info' }));
    expect(capturedCtx!.toast).toEqual({ type: 'info', message: '' });
  });

  it('hideAlert respects the 1s minimum shown time and the force flag', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(100000);
    await renderLoadedHarness();
    act(() => capturedCtx!.showAlert({ type: 'info', message: 'x' }));
    expect(capturedCtx!.toast).not.toBeNull();

    // Too early: a plain hide is ignored.
    act(() => capturedCtx!.hideAlert());
    expect(capturedCtx!.toast).not.toBeNull();

    // Forced hide works immediately.
    act(() => capturedCtx!.hideAlert(true));
    expect(capturedCtx!.toast).toBeNull();

    // After the gate passes, a plain hide works too.
    act(() => capturedCtx!.showAlert({ type: 'info', message: 'y' }));
    nowSpy.mockReturnValue(101000);
    act(() => capturedCtx!.hideAlert());
    expect(capturedCtx!.toast).toBeNull();
  });

  it('hides the toast on document clicks once the 1s gate passed', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(200000);
    await renderLoadedHarness();
    act(() => capturedCtx!.showAlert({ type: 'info', message: 'x' }));

    // Immediate click: gate not passed yet, toast stays.
    fireEvent.click(document.body);
    expect(capturedCtx!.toast).not.toBeNull();

    nowSpy.mockReturnValue(201500);
    fireEvent.click(document.body);
    expect(capturedCtx!.toast).toBeNull();
  });

  it('auto-hides the toast after alertTimeout milliseconds', async () => {
    vi.useFakeTimers();
    try {
      renderHarness({ alertTimeout: 1500 });
      await act(async () => {});
      act(() => capturedCtx!.showAlert({ type: 'info', message: 'x' }));
      expect(capturedCtx!.toast).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1499);
      });
      expect(capturedCtx!.toast).not.toBeNull();
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(capturedCtx!.toast).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a toast when alertTimeout is shorter than the 1s hide gate', async () => {
    vi.useFakeTimers();
    try {
      renderHarness({ alertTimeout: 300 });
      await act(async () => {});
      act(() => capturedCtx!.showAlert({ type: 'info', message: 'x' }));
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      // The timer fired but hideAlert's time gate swallowed it (quirk).
      expect(capturedCtx!.toast).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('replaces a pending auto-hide timer when a new alert arrives', async () => {
    vi.useFakeTimers();
    try {
      renderHarness({ alertTimeout: 1500 });
      await act(async () => {});
      act(() => capturedCtx!.showAlert({ type: 'info', message: 'first' }));
      act(() => capturedCtx!.showAlert({ type: 'info', message: 'second' }));
      expect(capturedCtx!.toast).toEqual({ type: 'info', message: 'second' });
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(capturedCtx!.toast).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('OptionsContext: beforeunload guard', () => {
  it('only blocks unload while options are dirty', async () => {
    await renderLoadedHarness();

    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    act(() => capturedCtx!.setOption('-confirmDeletion', true));
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
    // Quirk: jsdom models Event.returnValue as the boolean !defaultPrevented,
    // so the assigned warning message is not observable; the assignment runs.
    expect((dirty as Event & { returnValue?: unknown }).returnValue).toBe(false);
  });
});

describe('main.tsx entry', () => {
  afterEach(() => {
    vi.doUnmock('../../options/OptionsApp');
    vi.resetModules();
    document.body.innerHTML = '';
  });

  it('titles the document and renders the options app into #root', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    window.OmegaTargetWeb = makeTarget();
    vi.resetModules();
    vi.doMock('../../options/OptionsApp', () => ({
      OptionsApp: () => <div data-testid="app-mounted" />,
      default: () => <div data-testid="app-mounted" />,
    }));

    await act(async () => {
      await import('../../options/main');
    });
    await act(async () => {});

    expect(document.title).toBe('options_title (AirSwitch)');
    expect(document.querySelector('#root [data-testid="app-mounted"]')).not.toBeNull();
  });

  it('only sets the title when #root is absent', async () => {
    document.body.innerHTML = '';
    window.OmegaTargetWeb = makeTarget();
    vi.resetModules();
    vi.doMock('../../options/OptionsApp', () => ({
      OptionsApp: () => <div data-testid="app-mounted" />,
      default: () => <div data-testid="app-mounted" />,
    }));

    await act(async () => {
      await import('../../options/main');
    });
    await act(async () => {});

    expect(document.title).toBe('options_title (AirSwitch)');
    expect(document.querySelector('[data-testid="app-mounted"]')).toBeNull();
  });
});