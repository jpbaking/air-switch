/**
 * Agent tests for omega-web/src/options/profiles/* (part 1).
 *
 * Covers shared.ts, switchyRules.ts, FixedAuthModal.tsx, FixedProfileEditor.tsx,
 * PacProfileEditor.tsx, RuleListProfileEditor.tsx, VirtualProfileEditor.tsx and
 * UnsupportedProfileEditor.tsx. SwitchProfileEditor.tsx and SwitchRuleRow.tsx are
 * covered in switchProfile.agentic.spec.tsx.
 *
 * Main code is correct by definition: quirky behavior is asserted as-is and
 * noted in agentic-test-plan.md. Production code and user tests are never
 * modified; read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { OmegaOptions, OmegaProfile, ProxyAuth } from '../../lib/types';
import { baseOptions, makeTarget, renderOptions, setHash } from '../options/utils';
import { diffPatcher } from '../../options/OptionsContext';
import { deepClone } from '../../options/helpers';
import {
  formatByType,
  ruleListFormats,
  referencedBySet,
  validResultProfiles,
} from '../../options/profiles/shared';
import { getSwitchyRuleList, parseOmegaRules } from '../../options/profiles/switchyRules';
import { FixedAuthModal } from '../../options/profiles/FixedAuthModal';
import {
  bypassListToText,
  proxyProperties,
  textToBypassList,
  urlSchemes,
} from '../../options/profiles/FixedProfileEditor';

beforeEach(() => {
  localStorage.clear();
  delete window.OmegaPac;
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  delete (globalThis as { browser?: unknown }).browser;
  setHash('');
});

/** Minimal OmegaPac stand-in; tests override the pieces they exercise. */
function stubOmegaPac(overrides: Record<string, unknown> = {}): void {
  window.OmegaPac = {
    Profiles: {
      builtinProfiles: {},
      byName: (name: string) =>
        name === 'known' ? ({ name: 'known', profileType: 'FixedProfile' } as OmegaProfile) : undefined,
    },
    RuleList: {
      Switchy: {
        detect: () => true,
        directReferenceSet: () => ({}),
        parseOmega: () => [],
        compose: () => '',
      },
    },
    Conditions: {},
    PacGenerator: {},
    ...overrides,
  } as never;
}

/** Replaces the Switchy rule-list implementation on the OmegaPac stub. */
function stubSwitchy(impl: Record<string, unknown>): Record<string, unknown> {
  stubOmegaPac();
  const switchy = {
    detect: vi.fn(() => true),
    directReferenceSet: vi.fn(() => ({})),
    parseOmega: vi.fn(() => []),
    compose: vi.fn(() => ''),
    ...impl,
  };
  (window.OmegaPac as unknown as { RuleList: { Switchy: unknown } }).RuleList.Switchy = switchy;
  return switchy as unknown as Record<string, unknown>;
}

function applyPatchTo(base: OmegaOptions, patch: Record<string, unknown>): OmegaOptions {
  return diffPatcher.patch(deepClone(base), patch as never) as OmegaOptions;
}

async function applyAndGetPatch(target: ReturnType<typeof makeTarget>) {
  fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
  await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
  const calls = target.optionsPatch.mock.calls;
  return calls[calls.length - 1][0] as Record<string, unknown>;
}

function richProfileOptions(): OmegaOptions {
  const options = baseOptions();
  options['+list'] = {
    name: 'list',
    profileType: 'RuleListProfile',
    color: '#fe9',
    format: 'Switchy',
    matchProfileName: 'work',
    defaultProfileName: 'direct',
    ruleList: '',
  };
  options['+virt'] = {
    name: 'virt',
    profileType: 'VirtualProfile',
    defaultProfileName: 'work',
  };
  // chain -> list -> work: exercises the transitive recursion.
  options['+chain'] = {
    name: 'chain',
    profileType: 'VirtualProfile',
    defaultProfileName: 'list',
  };
  options['+weird'] = { name: 'weird', profileType: 'MysteryProfile' as never };
  return options;
}

describe('shared.ts — referencedBySet (fallback without OmegaPac)', () => {
  it('collects direct and transitive referrers', () => {
    const options = richProfileOptions();
    const refs = referencedBySet(options['+work'] as OmegaProfile, options);
    expect(Object.keys(refs).sort()).toEqual(['+auto', '+chain', '+list', '+virt']);
    expect(refs['+chain']).toBe('chain');
  });

  it('terminates on reference cycles and skips falsy profile entries', () => {
    const options = baseOptions();
    options['+v1'] = { name: 'v1', profileType: 'VirtualProfile', defaultProfileName: 'v2' };
    options['+v2'] = { name: 'v2', profileType: 'VirtualProfile', defaultProfileName: 'v1' };
    options['+w'] = { name: 'w', profileType: 'VirtualProfile', defaultProfileName: 'v1' };
    (options as Record<string, unknown>)['+broken'] = null;
    const refs = referencedBySet(options['+v1'] as OmegaProfile, options);
    expect(Object.keys(refs).sort()).toEqual(['+v1', '+v2', '+w']);
  });

  it('handles null options by only scanning builtin profiles', () => {
    const refs = referencedBySet({ name: 'work', profileType: 'FixedProfile' }, null);
    expect(refs).toEqual({});
  });

  it('skips non-string reference names', () => {
    const options: OmegaOptions = {
      schemaVersion: 2,
      '+work': { name: 'work', profileType: 'FixedProfile' },
      '+sw': {
        name: 'sw',
        profileType: 'SwitchProfile',
        defaultProfileName: 42 as never,
        rules: [
          {
            condition: { conditionType: 'HostWildcardCondition', pattern: 'x' },
            profileName: 7 as never,
          },
        ],
      },
      '+rl': {
        name: 'rl',
        profileType: 'RuleListProfile',
        matchProfileName: 'work',
        defaultProfileName: 'direct',
      },
    };
    // The Switch profile's numeric names are skipped; the rule-list profile still matches.
    const refs = referencedBySet(options['+work'] as OmegaProfile, options);
    expect(Object.keys(refs)).toEqual(['+rl']);
  });

  it('delegates to OmegaPac when loaded, and falls back when options are missing', () => {
    stubOmegaPac();
    const pacRef = vi.fn(() => ({ '+x': 'x' }));
    (window.OmegaPac as { Profiles: { referencedBySet: unknown } }).Profiles.referencedBySet = pacRef;
    const options = richProfileOptions();
    const profile = options['+work'] as OmegaProfile;
    expect(referencedBySet(profile, options)).toEqual({ '+x': 'x' });
    expect(pacRef).toHaveBeenCalledWith(profile, options);
    // OmegaPac loaded but no options -> local fallback over builtins only.
    expect(referencedBySet(profile, null)).toEqual({});
  });
});

describe('shared.ts — validResultProfiles', () => {
  function includableOptions(): OmegaOptions {
    const options = baseOptions();
    options['+fan'] = { name: 'fan', profileType: 'VirtualProfile', defaultProfileName: 'auto' };
    options['+ghost'] = { name: 'ghost', profileType: 'PacProfile', pacUrl: 'file:///tmp/a.pac' };
    options['+netpac'] = { name: 'netpac', profileType: 'PacProfile', pacUrl: 'https://x/a.pac' };
    options['+det'] = { name: 'det', profileType: 'AutoDetectProfile', pacUrl: 'file:///x' };
    options['+detok'] = { name: 'detok', profileType: 'AutoDetectProfile' };
    options['+__res'] = { name: '__res', profileType: 'FixedProfile' };
    options['+weird'] = { name: 'weird', profileType: 'MysteryProfile' as never };
    return options;
  }

  it('excludes self, referrers, non-includable and reserved names, then sorts', () => {
    const options = includableOptions();
    const names = validResultProfiles(options['+auto'] as OmegaProfile, options).map((p) => p.name);
    // Fixed(-2000) < Pac(-1000) < unknown/0 by name: detok < direct.
    expect(names).toEqual(['work', 'netpac', 'detok', 'direct']);
  });

  it('returns nothing for a non-inclusive profile type', () => {
    const options = includableOptions();
    expect(validResultProfiles(options['+work'] as OmegaProfile, options)).toEqual([]);
  });

  it('handles uppercase FILE: URLs and string-only pacUrl checks', () => {
    const options = includableOptions();
    options['+upper'] = { name: 'upper', profileType: 'PacProfile', pacUrl: 'FILE:///tmp/x.pac' };
    options['+nourl'] = { name: 'nourl', profileType: 'AutoDetectProfile', pacUrl: 42 as never };
    const names = validResultProfiles(options['+auto'] as OmegaProfile, options).map((p) => p.name);
    expect(names).toContain('nourl');
    expect(names).not.toContain('upper');
  });

  it('delegates to OmegaPac and still filters/sorts the result', () => {
    stubOmegaPac();
    const validFn = vi.fn(
      () =>
        [
          { name: 'zeta', profileType: 'FixedProfile' },
          { name: '__res', profileType: 'FixedProfile' },
          { name: 'alpha', profileType: 'FixedProfile' },
        ] as OmegaProfile[]
    );
    (window.OmegaPac as { Profiles: { validResultProfilesFor: unknown } }).Profiles.validResultProfilesFor =
      validFn;
    const options = includableOptions();
    const result = validResultProfiles(options['+auto'] as OmegaProfile, options);
    expect(validFn).toHaveBeenCalled();
    expect(result.map((p) => p.name)).toEqual(['alpha', 'zeta']);
  });
});

describe('shared.ts — constants', () => {
  it('exposes the rule list formats and the legacy format-by-type map', () => {
    expect(ruleListFormats).toEqual(['Switchy', 'AutoProxy']);
    expect(formatByType).toEqual({
      SwitchyRuleListProfile: 'Switchy',
      AutoProxyRuleListProfile: 'AutoProxy',
    });
  });
});

describe('switchyRules.ts — getSwitchyRuleList', () => {
  it('is undefined without OmegaPac and returns RuleList.Switchy with it', () => {
    expect(getSwitchyRuleList()).toBeUndefined();
    const switchy = stubSwitchy({});
    expect(getSwitchyRuleList()).toBe(
      (window.OmegaPac as unknown as { RuleList: { Switchy: unknown } }).RuleList.Switchy
    );
    expect(switchy).toBeDefined();
  });
});

describe('switchyRules.ts — parseOmegaRules', () => {
  it('reports unavailable without OmegaPac', () => {
    expect(parseOmegaRules('code', null)).toEqual({
      error: { reason: 'unavailable', message: 'OmegaPac is not loaded.' },
    });
  });

  it('rejects non-Switchy text when detection is requested', () => {
    stubSwitchy({ detect: vi.fn(() => false) });
    expect(parseOmegaRules('code', null, { detect: true })).toEqual({
      error: { reason: 'notSwitchy', message: 'notSwitchy' },
    });
  });

  it('skips detection when not requested and parses successfully', () => {
    const parseOmega = vi.fn(() => [
      { condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'known' },
    ]);
    const detect = vi.fn(() => false);
    stubSwitchy({ detect, directReferenceSet: vi.fn(() => ({ '+known': 'known' })), parseOmega });
    const result = parseOmegaRules('  code  ', null);
    expect(result.rules).toEqual([
      { condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'known' },
    ]);
    expect(detect).not.toHaveBeenCalled();
    expect(parseOmega).toHaveBeenCalledWith('  code  ', null, null, { strict: true, source: false });
  });

  it('errors with resultNotEnabled when a result is required but missing', () => {
    // Without window.OmegaTargetWeb, tr() resolves to the raw key and the
    // untranslated reason is used as the message.
    stubSwitchy({ directReferenceSet: vi.fn(() => undefined) });
    expect(parseOmegaRules('code', null, { requireResult: true }).error).toEqual({
      reason: 'resultNotEnabled',
      message: 'resultNotEnabled',
    });
  });

  it('translates resultNotEnabled through the target getMessage', () => {
    window.OmegaTargetWeb = makeTarget();
    stubSwitchy({ directReferenceSet: vi.fn(() => undefined) });
    const result = parseOmegaRules('code', null, { requireResult: true });
    expect(result.error).toEqual({
      reason: 'resultNotEnabled',
      message: 'ruleList_error_resultNotEnabled  | ',
    });
  });

  it('errors with unknownProfile for referenced names that do not exist', () => {
    window.OmegaTargetWeb = makeTarget();
    stubSwitchy({ directReferenceSet: vi.fn(() => ({ '+gone': 'gone' })) });
    expect(parseOmegaRules('code', null).error).toEqual({
      reason: 'unknownProfile',
      message: 'ruleList_error_unknownProfile gone',
    });
  });

  it('passes empty reference sets through', () => {
    stubSwitchy({ directReferenceSet: vi.fn(() => ({})) });
    expect(parseOmegaRules('code', null, { requireResult: true }).error).toBeUndefined();
  });

  it('wraps thrown Errors via their message', () => {
    stubSwitchy({
      parseOmega: () => {
        throw new Error('boom');
      },
    });
    expect(parseOmegaRules('code', null).error).toEqual({ reason: undefined, message: 'boom' });
  });

  it('translates thrown reason objects with line and source args', () => {
    window.OmegaTargetWeb = makeTarget();
    stubSwitchy({
      parseOmega: () => {
        throw { reason: 'invalidRule', sourceLineNo: 2, source: 'foo' };
      },
    });
    expect(parseOmegaRules('code', null).error).toEqual({
      reason: 'invalidRule',
      message: 'ruleList_error_invalidRule 2 | foo',
    });
  });

  it('falls back to the bare reason when translation is unavailable', () => {
    stubSwitchy({
      parseOmega: () => {
        throw { reason: 'invalidRule', sourceLineNo: 2, source: 'foo' };
      },
    });
    expect(parseOmegaRules('code', null).error).toEqual({
      reason: 'invalidRule',
      message: 'invalidRule',
    });
  });

  it('keeps an explicit message even when a reason is present', () => {
    stubSwitchy({
      parseOmega: () => {
        throw { message: 'm', reason: 'r' };
      },
    });
    expect(parseOmegaRules('code', null).error).toEqual({ reason: 'r', message: 'm' });
  });

  it('stringifies thrown values without message or reason', () => {
    stubSwitchy({
      parseOmega: () => {
        throw 'plain';
      },
    });
    expect(parseOmegaRules('code', null).error).toEqual({ reason: undefined, message: 'plain' });
  });
});

describe('FixedAuthModal', () => {
  type AuthModalProps = React.ComponentProps<typeof FixedAuthModal>;

  function renderAuth(props: Partial<AuthModalProps> = {}) {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const utils = render(<FixedAuthModal open onSave={onSave} onClose={onClose} {...props} />);
    return { ...utils, onSave, onClose };
  }

  it('renders nothing when closed', () => {
    renderAuth({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts empty with a disabled password field and no Clear & Save', () => {
    renderAuth();
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('as-modal-sm');
    const username = screen.getByLabelText('options_proxyAuthUsername');
    expect(username).toHaveFocus();
    const password = screen.getByLabelText('options_proxyAuthPassword');
    expect(password).toBeDisabled();
    expect(password).toHaveAttribute('placeholder', 'options_proxyAuthNone');
    expect(screen.getByRole('button', { name: 'options_proxyAuthShowPassword' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Clear & Save' })).not.toBeInTheDocument();
  });

  it('enables the password field and toggles visibility with the eye button', () => {
    renderAuth();
    fireEvent.change(screen.getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    const password = screen.getByLabelText('options_proxyAuthPassword');
    expect(password).toBeEnabled();
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.change(password, { target: { value: 's3cret' } });

    const eye = screen.getByRole('button', { name: 'options_proxyAuthShowPassword' });
    fireEvent.click(eye);
    expect(screen.getByLabelText('options_proxyAuthPassword')).toHaveAttribute('type', 'text');
    const hide = screen.getByRole('button', { name: 'options_proxyAuthHidePassword' });
    fireEvent.click(hide);
    expect(screen.getByLabelText('options_proxyAuthPassword')).toHaveAttribute('type', 'password');
  });

  it('saves the typed credentials', () => {
    const { onSave } = renderAuth();
    fireEvent.change(screen.getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    fireEvent.change(screen.getByLabelText('options_proxyAuthPassword'), {
      target: { value: 's3cret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'dialog_save' }));
    expect(onSave).toHaveBeenCalledWith({ username: 'alice', password: 's3cret' });
  });

  it('saves undefined when the username is empty', () => {
    const { onSave } = renderAuth();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_save' }));
    expect(onSave).toHaveBeenCalledWith(undefined);
  });

  it('submits through the form element', () => {
    const { onSave } = renderAuth();
    fireEvent.change(screen.getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    expect(onSave).toHaveBeenCalledWith({ username: 'alice', password: '' });
  });

  it('clears existing credentials with Clear & Save', () => {
    const { onSave } = renderAuth({ auth: { username: 'bob', password: 'pw' } });
    expect(screen.getByLabelText('options_proxyAuthUsername')).toHaveValue('bob');
    expect(screen.getByLabelText('options_proxyAuthPassword')).toHaveValue('pw');
    fireEvent.click(screen.getByRole('button', { name: 'Clear & Save' }));
    expect(onSave).toHaveBeenCalledWith(undefined);
  });

  it('shows Clear & Save for a password-only auth even with an empty username', () => {
    const { onSave } = renderAuth({ auth: { password: 'p' } as ProxyAuth });
    fireEvent.click(screen.getByRole('button', { name: 'Clear & Save' }));
    expect(onSave).toHaveBeenCalledWith(undefined);
  });

  it('shows the not-supported warning and a large modal for unsupported protocols', () => {
    // tr() needs a target with substitution support to render the protocol name.
    window.OmegaTargetWeb = makeTarget();
    renderAuth({ authSupported: false, protocolDisp: 'socks4' });
    expect(screen.getByRole('alert')).toHaveTextContent('options_proxy_authNotSupported socks4');
    expect(screen.getByRole('dialog').className).toContain('as-modal-lg');
  });

  it('closes through the cancel button', () => {
    const { onClose } = renderAuth();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('re-syncs its fields when opened with new auth, and unmounts when closed', () => {
    const { rerender, onSave, onClose } = renderAuth();
    rerender(
      <FixedAuthModal
        open
        auth={{ username: 'carol', password: 'x' }}
        onSave={onSave}
        onClose={onClose}
      />
    );
    expect(screen.getByLabelText('options_proxyAuthUsername')).toHaveValue('carol');
    expect(screen.getByLabelText('options_proxyAuthPassword')).toHaveValue('x');
    rerender(<FixedAuthModal open={false} onSave={onSave} onClose={onClose} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('FixedProfileEditor', () => {
  function workOptions(overrides: Record<string, unknown> = {}): OmegaOptions {
    const options = baseOptions();
    options['+work'] = {
      name: 'work',
      profileType: 'FixedProfile',
      color: '#47b',
      bypassList: [],
      fallbackProxy: { scheme: 'http', host: '127.0.0.1', port: 8080 },
      ...overrides,
    };
    return options;
  }

  it('exposes the scheme/property mapping constants', () => {
    expect(urlSchemes).toEqual(['', 'http', 'https', 'ws']);
    expect(proxyProperties).toEqual({
      '': 'fallbackProxy',
      http: 'proxyForHttp',
      https: 'proxyForHttps',
      ws: 'proxyForWs',
    });
  });

  it('edits the fallback proxy host, port and protocol', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    fireEvent.change(await screen.findByLabelText('options_proxy_server options_scheme_default'), {
      target: { value: 'proxy.local' },
    });
    fireEvent.change(screen.getByLabelText('options_proxy_port options_scheme_default'), {
      target: { value: '3128' },
    });
    fireEvent.change(screen.getByLabelText('options_proxy_protocol options_scheme_default'), {
      target: { value: 'socks5' },
    });

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).fallbackProxy).toEqual({
      scheme: 'socks5',
      host: 'proxy.local',
      port: 3128,
    });
  });

  it('marks an empty host and an invalid port as is-invalid, and blocks applying', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const host = await screen.findByLabelText('options_proxy_server options_scheme_default');
    fireEvent.change(host, { target: { value: '' } });
    expect(host).toHaveClass('is-invalid');

    const port = screen.getByLabelText('options_proxy_port options_scheme_default');
    fireEvent.change(port, { target: { value: '0' } });
    expect(port).toHaveClass('is-invalid');

    // A cleared port parses to null, which keeps the row invalid.
    fireEvent.change(port, { target: { value: '' } });
    expect(port).toHaveValue(null);
    expect(port).toHaveClass('is-invalid');

    // Invalid fields block applying until they are fixed.
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();

    fireEvent.change(host, { target: { value: 'proxy.local' } });
    fireEvent.change(port, { target: { value: '3128' } });
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).fallbackProxy).toEqual({
      scheme: 'http',
      host: 'proxy.local',
      port: 3128,
    });
  });

  it('expands per-scheme rows with fallback placeholders', async () => {
    const target = makeTarget(workOptions());
    renderOptions(target, '/profile/work');

    expect(screen.queryByTestId('proxy-row-https')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /options_proxy_expand/ }));
    expect(screen.getByTestId('proxy-row-https')).toBeInTheDocument();
    expect(screen.getByLabelText('options_proxy_server https://')).toBeDisabled();
    expect(screen.getByLabelText('options_proxy_server https://')).toHaveAttribute(
      'placeholder',
      '127.0.0.1'
    );
    expect(screen.getByLabelText('options_proxy_port https://')).toHaveAttribute(
      'placeholder',
      '8080'
    );
  });

  it('keeps the expand button hidden when a per-scheme proxy already exists', async () => {
    const target = makeTarget(
      workOptions({ proxyForHttps: { scheme: 'https', host: 'h', port: 443 } })
    );
    renderOptions(target, '/profile/work');
    expect(await screen.findByTestId('proxy-row-https')).toBeInTheDocument();
    await act(async () => {});
    expect(screen.queryByRole('button', { name: /options_proxy_expand/ })).not.toBeInTheDocument();
  });

  it('creates per-scheme proxies, reusing the fallback port when schemes match', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    fireEvent.click(await screen.findByRole('button', { name: /options_proxy_expand/ }));
    // Scheme matches the fallback -> port comes from the fallback proxy.
    fireEvent.change(screen.getByLabelText('options_proxy_protocol https://'), {
      target: { value: 'http' },
    });
    expect(screen.getByLabelText('options_proxy_port https://')).toHaveValue(8080);
    // Changing the protocol of an existing row updates it in place.
    fireEvent.change(screen.getByLabelText('options_proxy_protocol https://'), {
      target: { value: 'https' },
    });
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).proxyForHttps).toEqual({
      scheme: 'https',
      host: '127.0.0.1',
      port: 8080,
    });
  });

  it('removes a per-scheme proxy and the fallback when set back to the default', async () => {
    const base = workOptions({
      proxyForWs: { scheme: 'socks4', host: 'ws.proxy', port: 1080 },
    });
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const wsSelect = await screen.findByLabelText('options_proxy_protocol ws://, wss://');
    fireEvent.change(wsSelect, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('options_proxy_protocol options_scheme_default'), {
      target: { value: '' },
    });

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    const work = applied['+work'] as Record<string, unknown>;
    expect(work.proxyForWs).toBeUndefined();
    expect(work.fallbackProxy).toBeUndefined();
  });

  it('hides a saved FTP proxy but keeps it when other fields change', async () => {
    const proxyForFtp = { scheme: 'socks4', host: 'ftp.proxy', port: 1080 };
    const base = workOptions({ proxyForFtp });
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    // An FTP proxy alone does not open the per-scheme rows.
    fireEvent.click(await screen.findByRole('button', { name: /options_proxy_expand/ }));
    expect(screen.getByTestId('proxy-row-ws')).toBeInTheDocument();
    expect(screen.queryByTestId('proxy-row-ftp')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('options_proxy_server options_scheme_default'), {
      target: { value: 'proxy.local' },
    });

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    const work = applied['+work'] as Record<string, unknown>;
    expect(work.fallbackProxy).toEqual({ scheme: 'http', host: 'proxy.local', port: 8080 });
    expect(work.proxyForFtp).toEqual(proxyForFtp);
  });

  it('creates a fallback proxy from defaults when none exists', async () => {
    const base = workOptions({ fallbackProxy: undefined });
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const server = await screen.findByLabelText('options_proxy_server options_scheme_default');
    expect(server).toBeDisabled();
    expect(server).toHaveAttribute('placeholder', '');
    fireEvent.change(screen.getByLabelText('options_proxy_protocol options_scheme_default'), {
      target: { value: 'https' },
    });
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).fallbackProxy).toEqual({
      scheme: 'https',
      host: 'example.com',
      port: 443,
    });
  });

  it('disables the auth button for rows without a proxy', async () => {
    const target = makeTarget(workOptions());
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: /options_proxy_expand/ }));
    expect(screen.getByRole('button', { name: 'options_proxy_auth https://' })).toBeDisabled();
  });

  it('saves and clears proxy auth through the auth modal', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const lock = await screen.findByRole('button', {
      name: 'options_proxy_auth options_scheme_default',
    });
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(lock);
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthPassword'), {
      target: { value: 's3cret' },
    });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_save' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lock).toHaveAttribute('aria-pressed', 'true');
    let applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).auth).toEqual({
      fallbackProxy: { username: 'alice', password: 's3cret' },
    });

    // Clear & Save removes the credentials in one click.
    fireEvent.click(lock);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear & Save' }));
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).auth).toEqual({});
  });

  it('skips writing auth when there is no existing auth record', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    fireEvent.click(
      await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' })
    );
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    // Clear & Save with no prior auth record: the clear arm is a no-op.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear & Save' }));
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).auth).toBeUndefined();
  });

  it('warns for protocols without auth support', async () => {
    const target = makeTarget(
      workOptions({ fallbackProxy: { scheme: 'socks4', host: 'h', port: 1080 } })
    );
    renderOptions(target, '/profile/work');
    fireEvent.click(
      await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' })
    );
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
      'options_proxy_authNotSupported socks4'
    );
  });

  it('supports socks5 auth only when browser.proxy.onRequest exists', async () => {
    const target = makeTarget(
      workOptions({ fallbackProxy: { scheme: 'socks5', host: 'h', port: 1080 } })
    );
    const first = renderOptions(target, '/profile/work');
    fireEvent.click(
      await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' })
    );
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
      'options_proxy_authNotSupported socks5'
    );
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_cancel' }));
    first.unmount();

    (globalThis as { browser?: unknown }).browser = { proxy: { onRequest: true } };
    const supportedTarget = makeTarget(
      workOptions({ fallbackProxy: { scheme: 'socks5', host: 'h', port: 1080 } })
    );
    renderOptions(supportedTarget, '/profile/work');
    fireEvent.click(
      await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' })
    );
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('toggles proxyDNS (default on) and honors a stored false', async () => {
    const base = workOptions();
    const target = makeTarget(base);
    const first = renderOptions(target, '/profile/work');
    const box = await screen.findByRole('checkbox', { name: 'options_proxy_proxyDNS' });
    expect(box).toBeChecked();
    fireEvent.click(box);
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).proxyDNS).toBe(false);
    first.unmount();

    const stored = makeTarget(workOptions({ proxyDNS: false }));
    renderOptions(stored, '/profile/work');
    expect(await screen.findByRole('checkbox', { name: 'options_proxy_proxyDNS' })).not.toBeChecked();
  });

  it('syncs the bypass list textarea with BypassCondition entries on blur', async () => {
    const base = workOptions({
      bypassList: [{ conditionType: 'BypassCondition', pattern: '<local>' }],
    });
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const textarea = await screen.findByLabelText('options_group_bypassList');
    expect(textarea).toHaveValue('<local>');
    fireEvent.change(textarea, { target: { value: '<local>\r\n\n127.0.0.1\n*.lan' } });
    fireEvent.blur(textarea);
    await waitFor(() => expect(textarea).toHaveValue('<local>\n127.0.0.1\n*.lan'));

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+work'] as Record<string, unknown>).bypassList).toEqual([
      { conditionType: 'BypassCondition', pattern: '<local>' },
      { conditionType: 'BypassCondition', pattern: '127.0.0.1' },
      { conditionType: 'BypassCondition', pattern: '*.lan' },
    ]);
  });

  it('ignores blur when the bypass draft did not change and renders pattern-less entries', async () => {
    const base = workOptions({
      bypassList: [{ conditionType: 'BypassCondition' }, { conditionType: 'BypassCondition', pattern: 'x' }],
    });
    const target = makeTarget(base);
    renderOptions(target, '/profile/work');

    const textarea = await screen.findByLabelText('options_group_bypassList');
    // Pattern-less entries contribute an empty line.
    expect(textarea).toHaveValue('\nx');
    fireEvent.change(textarea, { target: { value: '\nx' } });
    fireEvent.blur(textarea);
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('converts between bypass text and conditions', () => {
    expect(textToBypassList('a\r\n\nb')).toEqual([
      { conditionType: 'BypassCondition', pattern: 'a' },
      { conditionType: 'BypassCondition', pattern: 'b' },
    ]);
    expect(textToBypassList('')).toEqual([]);
    expect(bypassListToText(undefined)).toBe('');
    expect(
      bypassListToText([
        { conditionType: 'BypassCondition', pattern: 'x' },
        { conditionType: 'BypassCondition' },
      ])
    ).toBe('x\n');
  });
});

describe('PacProfileEditor', () => {
  function pacOptions(overrides: Record<string, unknown> = {}): OmegaOptions {
    const options = baseOptions();
    options['+pac'] = {
      name: 'pac',
      profileType: 'PacProfile',
      color: '#fa8',
      pacScript: 'function FindProxyForURL(url, host) { return "DIRECT"; }',
      ...overrides,
    };
    return options;
  }

  it('edits the PAC script and defaults a missing script to empty text', async () => {
    const base = pacOptions();
    const target = makeTarget(base);
    const first = renderOptions(target, '/profile/pac');
    const textarea = await screen.findByLabelText('options_group_pacScript');
    expect(textarea).toHaveValue('function FindProxyForURL(url, host) { return "DIRECT"; }');
    fireEvent.change(textarea, { target: { value: 'return "PROXY p:1";' } });
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+pac'] as Record<string, unknown>).pacScript).toBe('return "PROXY p:1";');
    first.unmount();

    const bare = makeTarget(pacOptions({ pacScript: undefined }));
    renderOptions(bare, '/profile/pac');
    expect(await screen.findByLabelText('options_group_pacScript')).toHaveValue('');
  });

  it('sets auth["all"], shows the warnings and clears again', async () => {
    const base = pacOptions();
    // A virtual profile referencing pac triggers the referenced warning.
    base['+virt'] = {
      name: 'virt',
      profileType: 'VirtualProfile',
      defaultProfileName: 'pac',
    };
    const target = makeTarget(base);
    renderOptions(target, '/profile/pac');

    expect(screen.queryByTestId('pac-auth-warning')).not.toBeInTheDocument();
    const lock = await screen.findByRole('button', { name: 'options_proxy_auth' });
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(lock);
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'bob' },
    });
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthPassword'), {
      target: { value: 'pw' },
    });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_save' }));

    const warning = screen.getByTestId('pac-auth-warning');
    expect(warning).toHaveTextContent('options_proxy_authAllWarningPac');
    expect(warning).toHaveTextContent('options_proxy_authAllWarningPacScript');
    expect(warning).toHaveTextContent('options_proxy_authReferencedWarning');

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+pac'] as Record<string, unknown>).auth).toEqual({
      all: { username: 'bob', password: 'pw' },
    });

    // Emptying the username clears auth["all"] and hides the warning.
    fireEvent.click(lock);
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername'), {
      target: { value: '' },
    });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_save' }));
    expect(screen.queryByTestId('pac-auth-warning')).not.toBeInTheDocument();
    expect(lock).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the pressed auth state and skips clearing without an auth record', async () => {
    const base = pacOptions({ auth: { all: { username: 'bob', password: 'pw' } } });
    const target = makeTarget(base);
    const first = renderOptions(target, '/profile/pac');
    const lock = await screen.findByRole('button', { name: 'options_proxy_auth' });
    expect(lock).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(lock);
    // Clear & Save without ever typing: onSave(undefined), pac.auth exists but
    // the assigned key becomes undefined.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear & Save' }));
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    // auth["all"] was assigned undefined, so the patch removes the key entirely.
    expect((applied['+pac'] as Record<string, unknown>).auth).toEqual({});
    first.unmount();

    // No auth record at all: the clear arm is skipped (type a username first so
    // Clear & Save becomes visible).
    const bare = makeTarget(pacOptions());
    renderOptions(bare, '/profile/pac');
    fireEvent.click(await screen.findByRole('button', { name: 'options_proxy_auth' }));
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear & Save' }));
    const applied2 = applyPatchTo(pacOptions(), await applyAndGetPatch(bare));
    expect((applied2['+pac'] as Record<string, unknown>).auth).toBeUndefined();
  });

  it('closes the auth modal through Cancel without changing anything', async () => {
    const base = pacOptions({ auth: { all: { username: 'bob', password: 'pw' } } });
    const target = makeTarget(base);
    renderOptions(target, '/profile/pac');
    const lock = await screen.findByRole('button', { name: 'options_proxy_auth' });
    fireEvent.click(lock);
    const dialog = screen.getByRole('dialog');
    // The dialog pre-fills the stored credentials.
    expect(within(dialog).getByLabelText('options_proxyAuthUsername')).toHaveValue('bob');
    fireEvent.click(within(dialog).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Cancel neither saves nor clears: applying is a no-op.
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
    // Reopening shows the stored credentials again.
    fireEvent.click(lock);
    expect(within(screen.getByRole('dialog')).getByLabelText('options_proxyAuthUsername')).toHaveValue(
      'bob'
    );
  });

  it('shows the unsupported-PAC alert in experimental browsers', async () => {
    (globalThis as { browser?: unknown }).browser = { proxy: { register: true } };
    renderOptions(makeTarget(pacOptions()), '/profile/pac');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'options_pac_profile_unsupported_moz'
    );
  });
});

describe('RuleListProfileEditor', () => {
  function listOptions(overrides: Record<string, unknown> = {}): OmegaOptions {
    const options = baseOptions();
    options['+pac'] = {
      name: 'pac',
      profileType: 'PacProfile',
      color: '#fa8',
      pacScript: 'return "DIRECT";',
    };
    options['+list'] = {
      name: 'list',
      profileType: 'RuleListProfile',
      color: '#fe9',
      format: 'Switchy',
      matchProfileName: 'work',
      defaultProfileName: 'direct',
      ruleList: '',
      ...overrides,
    };
    return options;
  }

  function pickProfile(label: string, name: string) {
    fireEvent.click(screen.getByRole('button', { name: label }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('list')).not.toBeInTheDocument();
    expect(within(listbox).queryByText('system')).not.toBeInTheDocument();
    fireEvent.click(within(listbox).getByText(name));
  }

  it('edits match/default profiles, format and rule list text', async () => {
    const base = listOptions();
    const target = makeTarget(base);
    renderOptions(target, '/profile/list');

    pickProfile('options_ruleListMatchProfile', 'pac');
    pickProfile('options_ruleListDefaultProfile', 'work');
    fireEvent.click(screen.getByRole('radio', { name: 'ruleListFormat_AutoProxy' }));
    fireEvent.change(screen.getByLabelText('options_group_ruleListText'), {
      target: { value: '||example.com' },
    });

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    const list = applied['+list'] as Record<string, unknown>;
    expect(list.matchProfileName).toBe('pac');
    expect(list.defaultProfileName).toBe('work');
    expect(list.format).toBe('AutoProxy');
    expect(list.ruleList).toBe('||example.com');
    expect(list.profileType).toBe('RuleListProfile');
  });

  it('edits a legacy AutoProxyRuleListProfile and converts the type on format change', async () => {
    const base = listOptions({
      profileType: 'AutoProxyRuleListProfile',
      format: undefined,
    });
    const target = makeTarget(base);
    renderOptions(target, '/profile/list');

    expect(await screen.findByRole('radio', { name: 'ruleListFormat_AutoProxy' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'ruleListFormat_Switchy' }));
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    const list = applied['+list'] as Record<string, unknown>;
    expect(list.profileType).toBe('RuleListProfile');
    expect(list.format).toBe('Switchy');
  });

  it('derives the Switchy format from a SwitchyRuleListProfile type', async () => {
    const base = listOptions({ profileType: 'SwitchyRuleListProfile', format: undefined });
    renderOptions(makeTarget(base), '/profile/list');
    expect(await screen.findByRole('radio', { name: 'ruleListFormat_Switchy' })).toBeChecked();
  });

  it('defaults to Switchy and keeps the type when format fields are missing', async () => {
    const base = listOptions({
      format: undefined,
      matchProfileName: undefined,
      defaultProfileName: undefined,
      ruleList: undefined,
    });
    const target = makeTarget(base);
    renderOptions(target, '/profile/list');

    expect(await screen.findByRole('radio', { name: 'ruleListFormat_Switchy' })).toBeChecked();
    expect(screen.getByLabelText('options_group_ruleListText')).toHaveValue('');
    // Both profile selects render empty (no defaultText option).
    fireEvent.click(screen.getByRole('button', { name: 'options_ruleListMatchProfile' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'ruleListFormat_AutoProxy' }));
    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    const list = applied['+list'] as Record<string, unknown>;
    expect(list.format).toBe('AutoProxy');
    expect(list.profileType).toBe('RuleListProfile');
  });
});

describe('VirtualProfileEditor', () => {
  function virtualOptions(defaultProfileName?: string): OmegaOptions {
    const options = baseOptions();
    options['+pac'] = {
      name: 'pac',
      profileType: 'PacProfile',
      color: '#fa8',
      pacScript: 'return "DIRECT";',
    };
    options['+virt'] = {
      name: 'virt',
      profileType: 'VirtualProfile',
      ...(defaultProfileName === undefined ? {} : { defaultProfileName }),
    };
    // auto points at virt, so it must be excluded from virt's target list.
    (options['+auto'] as Record<string, unknown>).defaultProfileName = 'virt';
    return options;
  }

  it('changes the target and excludes circular references', async () => {
    const base = virtualOptions('work');
    const target = makeTarget(base);
    renderOptions(target, '/profile/virt');

    fireEvent.click(await screen.findByRole('button', { name: 'options_virtualProfileTarget' }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('auto')).not.toBeInTheDocument();
    expect(within(listbox).queryByText('virt')).not.toBeInTheDocument();
    fireEvent.click(within(listbox).getByText('pac'));

    const applied = applyPatchTo(base, await applyAndGetPatch(target));
    expect((applied['+virt'] as Record<string, unknown>).defaultProfileName).toBe('pac');
  });

  it('renders the resolved target inline and opens the replace modal', async () => {
    const target = makeTarget(virtualOptions('work'));
    renderOptions(target, '/profile/virt');
    const help = document.querySelector('.as-help');
    expect(help?.innerHTML).toContain('as-profile-inline');
    expect(help?.innerHTML).toContain('work');
    fireEvent.click(await screen.findByRole('button', { name: /options_virtualProfileReplace$/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_cancel' }));
  });

  it('falls back to raw names for missing or unknown targets', async () => {
    const noTarget = makeTarget(virtualOptions(undefined));
    const first = renderOptions(noTarget, '/profile/virt');
    // The trigger renders the empty value; replace still works with an empty name.
    await screen.findByRole('button', { name: 'options_virtualProfileTarget' });
    const emptyHelp = document.querySelector('.as-help');
    expect(emptyHelp?.innerHTML).toContain('as-profile-inline');
    expect(emptyHelp?.innerHTML).not.toContain('work');
    fireEvent.click(screen.getByRole('button', { name: /options_virtualProfileReplace$/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_cancel' }));
    first.unmount();

    const ghost = makeTarget(virtualOptions('ghost'));
    renderOptions(ghost, '/profile/virt');
    await screen.findByRole('button', { name: 'options_virtualProfileTarget' });
    expect(document.querySelector('.as-help')?.innerHTML).toContain('ghost');
  });
});

describe('UnsupportedProfileEditor', () => {
  it('shows the unsupported profile message', async () => {
    const options = baseOptions();
    options['+weird'] = { name: 'weird', profileType: 'MysteryProfile' as never };
    renderOptions(makeTarget(options), '/profile/weird');
    expect(await screen.findByText('options_profileUnsupported MysteryProfile')).toBeInTheDocument();
    expect(screen.getByText('options_profileUnsupportedHelp')).toBeInTheDocument();
  });
});