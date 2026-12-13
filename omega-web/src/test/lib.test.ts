import { describe, it, expect, vi } from 'vitest';
import { createFallbackOmegaTarget } from '../lib/omegaTarget';
import { tr, dispName } from '../lib/i18n';
import {
  getAttachedName,
  getParentName,
  getProfileColor,
  getSortedCustomProfiles,
  isProfileNameHidden,
  isProfileNameReserved,
  isValidNewProfileName,
  profileOrder,
} from '../lib/profiles';
import type { OmegaOptions, OmegaProfile } from '../lib/types';

describe('omegaTarget fallback adapter', () => {
  it('stores and retrieves single and batch state values', async () => {
    const target = createFallbackOmegaTarget();
    await target.state('customCss', 'body { color: red; }');
    expect(await target.state('customCss')).toBe('body { color: red; }');
    expect(await target.state(['customCss', 'missing'])).toEqual([
      'body { color: red; }',
      undefined,
    ]);
  });

  it('notifies registered options change callbacks on refresh', async () => {
    const target = createFallbackOmegaTarget();
    const cb = vi.fn();
    const unsubscribe = target.addOptionsChangeCallback(cb);
    target.options = { '-confirmDeletion': true };
    await target.refresh('ok');
    expect(cb).toHaveBeenCalledWith({ '-confirmDeletion': true });
    if (unsubscribe) unsubscribe();
  });
});

describe('i18n helpers', () => {
  it('translates keys and falls back to key when missing', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key) => (key === 'hello' ? 'Hello World' : '');
    expect(tr('hello', undefined, target)).toBe('Hello World');
    expect(tr('unknown_key', undefined, target)).toBe('unknown_key');
  });

  it('localizes builtin profile display names and falls back to raw name', () => {
    const target = createFallbackOmegaTarget();
    target.getMessage = (key) => (key === 'profile_direct' ? 'Direct' : '');
    expect(dispName('direct', target)).toBe('Direct');
    expect(dispName({ name: 'MyProxy', profileType: 'FixedProfile' }, target)).toBe('MyProxy');
  });
});

describe('profiles helpers', () => {
  it('handles attached and parent names', () => {
    expect(getAttachedName('auto switch')).toBe('__ruleListOf_auto switch');
    expect(getParentName('__ruleListOf_auto switch')).toBe('auto switch');
    expect(getParentName('regular')).toBeUndefined();
  });

  it('detects hidden, reserved, and valid new profile names', () => {
    const options: OmegaOptions = {
      '+proxy': { name: 'proxy', profileType: 'FixedProfile', bypassList: [] },
    };
    expect(isProfileNameHidden('_hidden')).toBe(true);
    expect(isProfileNameReserved('__reserved')).toBe(true);
    expect(isProfileNameReserved('_single')).toBe(false);
    expect(isValidNewProfileName('proxy', options)).toBe(false);
    expect(isValidNewProfileName('direct', options)).toBe(false);
    expect(isValidNewProfileName('__sys', options)).toBe(false);
    expect(isValidNewProfileName('Work Proxy', options)).toBe(true);
  });

  it('sorts custom profiles by type order then name, excluding hidden by default', () => {
    const options: OmegaOptions = {
      '+zSwitch': { name: 'zSwitch', profileType: 'SwitchProfile', defaultProfileName: 'direct', rules: [] },
      '+bFixed': { name: 'bFixed', profileType: 'FixedProfile', bypassList: [] },
      '+aFixed': { name: 'aFixed', profileType: 'FixedProfile', bypassList: [] },
      '+__ruleListOf_zSwitch': {
        name: '__ruleListOf_zSwitch',
        profileType: 'RuleListProfile',
        matchProfileName: 'aFixed',
        defaultProfileName: 'direct',
      },
    };
    const sorted = getSortedCustomProfiles(options);
    expect(sorted.map((p) => p.name)).toEqual(['aFixed', 'bFixed', 'zSwitch']);
    expect(profileOrder(sorted[0], sorted[1])).toBeLessThan(0);
  });

  it('resolves virtual profile colors transitively without infinite loops', () => {
    const options: OmegaOptions = {
      '+fixed': { name: 'fixed', profileType: 'FixedProfile', color: '#47b', bypassList: [] },
      '+virt': { name: 'virt', profileType: 'VirtualProfile', defaultProfileName: 'fixed' },
      '+loopA': { name: 'loopA', profileType: 'VirtualProfile', color: '#fa8', defaultProfileName: 'loopB' },
      '+loopB': { name: 'loopB', profileType: 'VirtualProfile', defaultProfileName: 'loopA' },
    };
    expect(getProfileColor(options['+virt'] as OmegaProfile, options)).toBe('#47b');
    expect(getProfileColor(options['+loopA'] as OmegaProfile, options)).toBe('#fa8');
  });
});
