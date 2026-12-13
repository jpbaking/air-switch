import React from 'react';
import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { createFallbackOmegaTarget, OmegaTargetProvider } from '../../lib/omegaTarget';
import type { OmegaOptions, OmegaTargetApi } from '../../lib/types';
import { OptionsApp } from '../../options/OptionsApp';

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

// Some Node versions expose a non-functional global localStorage that shadows jsdom's.
if (typeof globalThis.localStorage?.clear !== 'function') {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true });
}

export function baseOptions(): OmegaOptions {
  return {
    schemaVersion: 2,
    '-confirmDeletion': false,
    '-refreshOnProfileChange': true,
    '-startupProfileName': '',
    '-enableQuickSwitch': false,
    '-quickSwitchProfiles': [],
    '-showConditionTypes': 0,
    '-monitorWebRequests': true,
    '-showExternalProfile': false,
    '-exportLegacyRuleList': false,
    '-customCss': '',
    '+work': {
      name: 'work',
      profileType: 'FixedProfile',
      color: '#47b',
      bypassList: [],
      fallbackProxy: { scheme: 'http', host: '127.0.0.1', port: 8080 },
    },
    '+auto': {
      name: 'auto',
      profileType: 'SwitchProfile',
      color: '#9d9',
      defaultProfileName: 'direct',
      rules: [{ condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'work' }],
    },
  };
}

/** Messages resolve to their key (plus substitutions); profile_* names stay untranslated. */
export function testGetMessage(key: string, subs?: string | string[]): string {
  if (key.startsWith('profile_')) return '';
  if (subs === undefined) return key;
  return `${key} ${Array.isArray(subs) ? subs.join(' | ') : subs}`;
}

export interface TestTarget extends OmegaTargetApi {
  optionsPatch: ReturnType<typeof vi.fn> & OmegaTargetApi['optionsPatch'];
  resetOptions: ReturnType<typeof vi.fn> & OmegaTargetApi['resetOptions'];
  renameProfile: ReturnType<typeof vi.fn> & OmegaTargetApi['renameProfile'];
  replaceRef: ReturnType<typeof vi.fn> & OmegaTargetApi['replaceRef'];
}

export function makeTarget(options: OmegaOptions = baseOptions()): TestTarget {
  const target = createFallbackOmegaTarget() as TestTarget;
  target.options = options;
  target.getMessage = testGetMessage;
  target.optionsPatch = vi.fn(() => Promise.resolve()) as TestTarget['optionsPatch'];
  target.resetOptions = vi.fn(() => Promise.resolve()) as TestTarget['resetOptions'];
  target.renameProfile = vi.fn(() => Promise.resolve()) as TestTarget['renameProfile'];
  target.replaceRef = vi.fn(() => Promise.resolve()) as TestTarget['replaceRef'];
  target.openShortcutConfig = vi.fn();
  return target;
}

export function setHash(path: string) {
  window.history.replaceState(null, '', '#' + path);
}

export function renderOptions(target: TestTarget, path = '/ui') {
  setHash(path);
  window.OmegaTargetWeb = target;
  return render(
    <OmegaTargetProvider target={target}>
      <OptionsApp />
    </OmegaTargetProvider>
  );
}
