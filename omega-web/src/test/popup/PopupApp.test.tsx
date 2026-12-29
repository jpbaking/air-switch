import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createFallbackOmegaTarget, OmegaTargetProvider } from '../../lib/omegaTarget';
import type { OmegaProfile, OmegaTargetApi, PageInfo, RequestInfo } from '../../lib/types';
import { lacksFirefoxPermissions } from '../../popup-app/permissions';
import { PopupApp } from '../../popup-app/PopupApp';
import { generateConditionSuggestion, generateDomainInfos } from '../../popup-app/logic';
import { testGetMessage } from '../options/utils';

const profiles: Record<string, OmegaProfile> = {
  '+direct': { name: 'direct', profileType: 'DirectProfile', builtin: true, color: '#aaa' },
  '+system': { name: 'system', profileType: 'SystemProfile', builtin: true, color: '#000' },
  '+work': { name: 'work', profileType: 'FixedProfile', color: '#47b', bypassList: [] },
  '+auto': {
    name: 'auto',
    profileType: 'SwitchProfile',
    color: '#9d9',
    defaultProfileName: 'direct',
    validResultProfiles: ['direct', 'work', '__ruleListOf_auto'] as unknown as OmegaProfile[],
  },
  '+__ruleListOf_auto': { name: '__ruleListOf_auto', profileType: 'RuleListProfile' },
};

interface Setup {
  state?: Record<string, unknown>;
  pageInfo?: PageInfo | null;
}

function makePopupTarget({ state = {}, pageInfo = null }: Setup = {}) {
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
    ...state,
  };
  let requestInfoCallback: ((info: RequestInfo) => void) | null = null;
  const target = createFallbackOmegaTarget();
  target.getMessage = testGetMessage;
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
  target.getActivePageInfo = vi.fn(() => Promise.resolve(pageInfo));
  target.setRequestInfoCallback = vi.fn((cb) => {
    requestInfoCallback = cb;
  });
  return {
    target,
    store,
    emitRequestInfo: (info: RequestInfo) => act(() => requestInfoCallback?.(info)),
  };
}

function renderPopup(target: OmegaTargetApi, hash = '') {
  const closeWindow = vi.fn();
  const inspectNetwork = vi.fn();
  window.OmegaTargetWeb = target;
  const utils = render(
    <OmegaTargetProvider target={target}>
      <PopupApp hash={hash} closeWindow={closeWindow} inspectNetwork={inspectNetwork} />
    </OmegaTargetProvider>
  );
  return { ...utils, closeWindow, inspectNetwork };
}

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

afterEach(() => {
  delete window.OmegaTargetWeb;
  document.querySelectorAll('style.om-style').forEach((el) => el.remove());
});

describe('popup logic helpers', () => {
  it('cycles subdomain levels and handles IP-like hosts', () => {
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
    const ip = generateConditionSuggestion('10.0.0.1', undefined, 0).suggestion;
    expect(ip.HostWildcardCondition).toBe('10.0.0.1');
    expect(ip.HostRegexCondition).toBe('^10\\.0\\.0\\.1$');
    expect(generateConditionSuggestion('::1', undefined, 0).suggestion.UrlWildcardCondition).toBe(
      '*://[::1]/*'
    );
  });

  it('groups request errors by base domain unless detail mode is on', () => {
    expect(generateDomainInfos(requestInfo, false).map((d) => [d.domain, d.errorCount])).toEqual([
      ['*.cdn.net', 5],
      ['*.example.com', 3],
    ]);
    expect(generateDomainInfos(requestInfo, true).map((d) => d.domain)).toEqual([
      '*.cdn.net',
      '*.a.example.com',
      '*.b.example.com',
    ]);
  });
});

describe('PopupApp — profile menu', () => {
  it('lists builtin and custom profiles, hides reserved ones, and marks the active profile', async () => {
    const { target } = makePopupTarget();
    renderPopup(target);
    const auto = await screen.findByRole('button', { name: /^auto(?!:)/ });
    expect(auto).toHaveClass('is-active');
    expect(screen.getByRole('button', { name: /^direct$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^system$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^work$/ })).toBeInTheDocument();
    expect(screen.queryByText('__ruleListOf_auto')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /popup_showOptions/ })).toBeInTheDocument();
  });

  it('marks the effective profile when the system profile is active', async () => {
    const { target } = makePopupTarget({ state: { isSystemProfile: true, currentProfileName: 'work' } });
    renderPopup(target);
    const system = await screen.findByRole('button', { name: /system/ });
    expect(system).toHaveClass('is-active');
    const work = screen.getByRole('button', { name: /work/ });
    expect(work).toHaveClass('is-effective');
    expect(within(work).getByLabelText('effective')).toBeInTheDocument();
  });

  it('switches profiles without reply when refreshOnProfileChange is off', async () => {
    const { target } = makePopupTarget();
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /work/ }));
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('work');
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

  it('opens the switch guide on first use of a SwitchProfile', async () => {
    const { target } = makePopupTarget({ state: { 'web.switchGuide': 'showOnFirstUse' } });
    renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /^auto(?!:)/ }));
    await waitFor(() => expect(target.openOptions).toHaveBeenCalledWith('#/profile/auto'));
  });

  it('changes the default profile of a switch profile from its dropdown', async () => {
    const { target } = makePopupTarget();
    renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /auto: options_resultProfile/ }));
    const menu = screen.getByRole('menu');
    expect(within(menu).queryByText('__ruleListOf_auto')).not.toBeInTheDocument();
    fireEvent.click(within(menu).getByRole('menuitem', { name: /work/ }));
    await waitFor(() => expect(target.setDefaultProfile).toHaveBeenCalledWith('auto', 'work'));
  });

  it('adds a temporary rule for the current domain', async () => {
    const { target, store } = makePopupTarget({ pageInfo: examplePage });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /example\.com/ }));
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /work/ }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).toHaveBeenCalledWith('example.com', 'work');
    expect(store.lastProfileNameForCondition).toBe('work');
  });

  it('supports keyboard shortcuts for profiles, help hints, and navigation', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target);
    await screen.findByRole('button', { name: /popup_addCondition/ });

    fireEvent.keyDown(document.body, { key: '?' });
    expect(document.querySelectorAll('.as-shortcut-help').length).toBeGreaterThanOrEqual(5);

    fireEvent.keyDown(document.body, { key: 'j' });
    const items = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
    const activeIndex = items.findIndex((el) => el.classList.contains('is-active'));
    expect(document.activeElement).toBe(items[activeIndex + 1]);

    fireEvent.keyDown(document.body, { key: '1' });
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('work');

    fireEvent.keyDown(document.body, { key: '0' });
    expect(target.applyProfileNoReply).toHaveBeenCalledWith('direct');

    fireEvent.keyDown(document.body, { key: 'a' });
    expect(await screen.findByLabelText('options_conditionDetails')).toBeInTheDocument();
  });

  it('applies the custom CSS from state', async () => {
    const { target } = makePopupTarget({ state: { customCss: 'body { color: red; }' } });
    renderPopup(target);
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toBe('body { color: red; }')
    );
  });
});

describe('PopupApp — #!addRule', () => {
  it('pre-fills the suggestion, cycles subdomain level, follows type changes, and submits', async () => {
    const { target, store } = makePopupTarget({
      pageInfo: examplePage,
      state: { lastProfileNameForCondition: 'work' },
    });
    const { closeWindow } = renderPopup(target, '#!addRule');
    const input = (await screen.findByLabelText('options_conditionDetails')) as HTMLInputElement;
    expect(input.value).toBe('*.example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(input.value).toBe('*.www.example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Toggle subdomain level' }));
    expect(input.value).toBe('*.example.com');

    fireEvent.change(screen.getByLabelText('options_conditionType'), {
      target: { value: 'UrlWildcardCondition' },
    });
    expect(input.value).toBe('*://*.example.com/*');

    expect(screen.getByRole('button', { name: 'options_resultProfile' })).toHaveTextContent('work');

    fireEvent.click(screen.getByRole('button', { name: 'popup_addCondition' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addCondition).toHaveBeenCalledWith(
      { conditionType: 'UrlWildcardCondition', pattern: '*://*.example.com/*' },
      'work'
    );
    expect(store.lastProfileNameForCondition).toBe('work');
  });

  it('disables submit on an empty pattern and returns to the menu on cancel', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!addRule');
    const input = await screen.findByLabelText('options_conditionDetails');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'popup_addCondition' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(await screen.findByRole('navigation')).toBeInTheDocument();
  });

  it('opens condition help in the options page', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target, '#!addRule');
    fireEvent.click(await screen.findByRole('button', { name: /options_showConditionTypeHelp/ }));
    await waitFor(() => expect(target.openOptions).toHaveBeenCalledWith('#/profile/auto'));
  });
});

describe('PopupApp — #!requestInfo', () => {
  it('lists failed domains, toggles selection, and adds permanent conditions', async () => {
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

  it('adds temporary conditions and switches to the detailed host list', async () => {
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

  it('shows the failed request banner in the menu and opens the details view', async () => {
    const { target, emitRequestInfo } = makePopupTarget({ pageInfo: examplePage });
    renderPopup(target);
    await screen.findByRole('button', { name: /work/ });
    emitRequestInfo(requestInfo);
    const banner = screen.getByRole('button', { name: /popup_requestErrorCount 8/ });
    fireEvent.click(banner);
    expect(screen.getByText('popup_requestErrorWarning')).toBeInTheDocument();
  });
});

describe('PopupApp — #!external', () => {
  const externalProfile: OmegaProfile = {
    name: '',
    profileType: 'FixedProfile',
    color: '#fa8',
    bypassList: [],
  };

  it('names and saves the external profile', async () => {
    const { target } = makePopupTarget({ state: { externalProfile, currentProfileName: '' } });
    const { closeWindow } = renderPopup(target, '#!external');
    const input = await screen.findByLabelText('popup_externalProfileName');
    fireEvent.change(input, { target: { value: 'office' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addProfile).toHaveBeenCalledWith({ ...externalProfile, name: 'office' });
    expect(target.applyProfile).toHaveBeenCalledWith('office');
  });

  it('rejects conflicting or hidden names', async () => {
    const { target } = makePopupTarget({ state: { externalProfile, currentProfileName: '' } });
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

  it('shows the external profile entry in the menu when not naming it', async () => {
    const { target } = makePopupTarget({ state: { externalProfile, currentProfileName: '' } });
    renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: /popup_externalProfile/ }));
    expect(screen.getByLabelText('popup_externalProfileName')).toBeInTheDocument();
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

describe('what the old popup could do', () => {
  const external: OmegaProfile = { name: '', profileType: 'FixedProfile', color: '#abc' };
  const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });

  it('puts the focus on the active profile', async () => {
    renderPopup(makePopupTarget({}).target);
    await screen.findByRole('navigation');
    const active = document.querySelector('[data-nav].is-active')!;
    expect(active).toHaveTextContent('auto');
    expect(active).toHaveFocus();
  });

  it('lists the temporary rules and opens their page', async () => {
    const { target } = makePopupTarget({ pageInfo: examplePage });
    target.getTempRules = vi.fn(async () => ({ 'a.com': {}, 'b.com': {} }));
    target.openTempRules = vi.fn(async () => {});
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: 'popup_tempRules (2)' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.openTempRules).toHaveBeenCalled();
  });

  it('has no entry for temporary rules when there are none', async () => {
    renderPopup(makePopupTarget({ pageInfo: examplePage }).target);
    await screen.findByRole('button', { name: 'example.com' });
    expect(screen.queryByRole('button', { name: /popup_tempRules/ })).toBeNull();
  });

  it('clears the temporary rule of the page', async () => {
    const { target } = makePopupTarget({ pageInfo: { ...examplePage, tempRuleProfileName: 'work' } });
    const { closeWindow } = renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: 'example.com' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'popup_clearTempRule' }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalled());
    expect(target.addTempRule).toHaveBeenCalledWith('example.com', 'work', -1);
  });

  it.each([
    [true, 1],
    [undefined, 1],
    [false, 0],
  ])('shows the external proxy when the setting is %s', async (showExternalProfile, count) => {
    renderPopup(makePopupTarget({ state: { externalProfile: external, showExternalProfile } }).target);
    await screen.findByRole('navigation');
    expect(screen.queryAllByRole('button', { name: 'popup_externalProfile' })).toHaveLength(count);
  });

  it.each([
    ['ArrowRight', 'ArrowLeft'],
    ['l', 'h'],
  ])('opens and closes menus with %s and %s', async (open, close) => {
    renderPopup(makePopupTarget({ pageInfo: examplePage }).target);
    const page = await screen.findByRole('button', { name: 'example.com' });
    page.focus();
    press(open);
    const items = await screen.findAllByRole('menuitem');
    await waitFor(() => expect(items[0]).toHaveFocus());
    press(open); // Already open: stays in the menu.
    expect(items[0]).toHaveFocus();
    press(close);
    expect(page).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull());
    press(close);
    expect(page).toHaveFocus();
  });

  it('explains why the proxy cannot be changed', async () => {
    const { target } = makePopupTarget({ state: { proxyNotControllable: 'app' } });
    renderPopup(target);
    fireEvent.click(await screen.findByRole('button', { name: 'popup_learnMore' }));
    expect(target.openOptions).toHaveBeenCalledWith('#/general');
  });
});

describe('Firefox permissions', () => {
  const firefox = (sites: boolean, privateWindows: boolean, contextMenus: unknown = {}) => {
    vi.stubGlobal('browser', {
      proxy: { onRequest: {} },
      permissions: { contains: async () => sites },
      extension: { isAllowedIncognitoAccess: async () => privateWindows },
    });
    vi.stubGlobal('chrome', { contextMenus });
  };
  afterEach(() => vi.unstubAllGlobals());

  it('are not needed in other browsers', async () => {
    expect(await lacksFirefoxPermissions()).toBe(false);
  });

  it.each([
    [true, true, {}, false],
    [false, true, {}, true],
    [true, false, {}, true],
    [true, false, undefined, false],
  ])('sites %s, private windows %s, menus %s: %s', async (sites, privateWindows, menus, lacking) => {
    firefox(sites, privateWindows, menus);
    if (menus === undefined) vi.stubGlobal('chrome', {});
    expect(await lacksFirefoxPermissions()).toBe(lacking);
  });
});
