import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { saveAs } from 'file-saver';
import type { OmegaOptions } from '../../lib/types';
import { diffPatcher } from '../../options/OptionsContext';
import { textToBypassList, bypassListToText } from '../../options/profiles/FixedProfileEditor';
import { referencedBySet, validResultProfiles } from '../../options/profiles/shared';
import { baseOptions, makeTarget, renderOptions, setHash } from '../options/utils';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const saveAsMock = vi.mocked(saveAs);

beforeEach(() => {
  localStorage.clear();
  saveAsMock.mockClear();
  delete window.OmegaPac;
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  setHash('');
});

function dialog() {
  return screen.getByRole('dialog');
}

async function applyAndGetPatch(target: ReturnType<typeof makeTarget>) {
  fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
  await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
  return target.optionsPatch.mock.calls[0][0] as Record<string, any>;
}

function richOptions(): OmegaOptions {
  const options = baseOptions();
  options['+pac'] = {
    name: 'pac',
    profileType: 'PacProfile',
    color: '#fa8',
    pacScript: 'function FindProxyForURL(url, host) { return "DIRECT"; }',
  };
  options['+list'] = {
    name: 'list',
    profileType: 'RuleListProfile',
    color: '#fe9',
    format: 'Switchy',
    matchProfileName: 'work',
    defaultProfileName: 'direct',
    ruleList: '',
  };
  options['+legacy'] = {
    name: 'legacy',
    profileType: 'AutoProxyRuleListProfile',
    color: '#fe9',
    matchProfileName: 'work',
    defaultProfileName: 'direct',
    ruleList: '',
  };
  options['+virt'] = {
    name: 'virt',
    profileType: 'VirtualProfile',
    defaultProfileName: 'work',
  };
  options['+weird'] = { name: 'weird', profileType: 'MysteryProfile' as never };
  return options;
}

describe('ProfilePage header', () => {
  it('shows a not-found alert for unknown profiles', async () => {
    renderOptions(makeTarget(), '/profile/missing');
    expect(await screen.findByRole('alert')).toHaveTextContent('options_profileNotFound missing');
  });

  it('changes the profile color and bumps the revision', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: 'Choose profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #d63' }));

    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].color).toEqual(['#47b', '#d63']);
    expect(patch['+work'].revision).toBeDefined();
  });

  it('shows a read-only resolved color swatch for virtual profiles', async () => {
    renderOptions(makeTarget(richOptions()), '/profile/virt');
    expect(await screen.findByTestId('profile-color-virtual')).toHaveAttribute('title', '#47b');
    expect(screen.queryByRole('button', { name: 'Choose profile color' })).not.toBeInTheDocument();
  });

  it('wires rename, clone, delete and export PAC actions', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');

    fireEvent.click(await screen.findByRole('button', { name: /options_renameProfile/ }));
    expect(
      within(await screen.findByRole('dialog')).getByText('options_modalHeader_renameProfile')
    ).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_cancel' }));

    fireEvent.click(screen.getByRole('button', { name: /options_cloneProfile/ }));
    const input = within(dialog()).getByLabelText('options_renameProfileName') as HTMLInputElement;
    expect(input.value).toBe('work (copy)');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_cancel' }));

    fireEvent.click(screen.getByRole('button', { name: /options_deleteProfile/ }));
    expect(within(dialog()).getByText('options_deleteProfileConfirm')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_cancel' }));

    const builtinProfiles = {
      '+direct': { name: 'direct', profileType: 'DirectProfile', builtin: true },
      '+system': { name: 'system', profileType: 'SystemProfile', builtin: true },
    } as Record<string, any>;
    window.OmegaPac = {
      Profiles: {
        builtinProfiles,
        byName: (n: string, o: OmegaOptions | null | undefined) =>
          builtinProfiles['+' + n] ?? o?.['+' + n],
      },
      PacGenerator: {
        script: () => ({ print_to_string: () => 'script' }),
        ascii: (s: string) => s,
      },
    } as never;
    fireEvent.click(screen.getByRole('button', { name: /options_profileExportPac/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    expect(saveAsMock.mock.calls[0][1]).toBe('AirSwitchProfile_work.pac');
  });

  it('dispatches each profile type to its editor', async () => {
    renderOptions(makeTarget(richOptions()), '/profile/auto');
    expect(await screen.findByTestId('switch-profile-editor-stub')).toHaveTextContent('SwitchProfile');
    expect(screen.getByTestId('profile-page-placeholder')).toHaveTextContent(
      'options_profileTypeSwitchProfile'
    );
  });
});

describe('FixedProfileEditor', () => {
  it('edits the fallback proxy host, port and protocol', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');

    const host = await screen.findByLabelText('options_proxy_server options_scheme_default');
    fireEvent.change(host, { target: { value: 'proxy.local' } });
    fireEvent.change(screen.getByLabelText('options_proxy_port options_scheme_default'), {
      target: { value: '3128' },
    });
    fireEvent.change(screen.getByLabelText('options_proxy_protocol options_scheme_default'), {
      target: { value: 'socks5' },
    });

    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].fallbackProxy).toEqual({
      host: ['127.0.0.1', 'proxy.local'],
      port: [8080, 3128],
      scheme: ['http', 'socks5'],
    });
  });

  it('expands per-scheme rows and fills defaults from the fallback proxy', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');

    expect(screen.queryByTestId('proxy-row-https')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /options_proxy_expand/ }));
    expect(screen.getByTestId('proxy-row-https')).toBeInTheDocument();
    expect(screen.getByLabelText('options_proxy_server https://')).toBeDisabled();

    fireEvent.change(screen.getByLabelText('options_proxy_protocol http://'), {
      target: { value: 'http' },
    });
    fireEvent.change(screen.getByLabelText('options_proxy_protocol https://'), {
      target: { value: 'https' },
    });
    expect(screen.getByLabelText('options_proxy_server https://')).toHaveValue('127.0.0.1');
    expect(screen.getByLabelText('options_proxy_port https://')).toHaveValue(443);

    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].proxyForHttp).toEqual([{ scheme: 'http', host: '127.0.0.1', port: 8080 }]);
    expect(patch['+work'].proxyForHttps).toEqual([{ scheme: 'https', host: '127.0.0.1', port: 443 }]);
  });

  it('removes a per-scheme proxy when set back to the default', async () => {
    const options = baseOptions();
    (options['+work'] as Record<string, unknown>).proxyForWs = {
      scheme: 'socks4',
      host: 'ws.proxy',
      port: 1080,
    };
    const target = makeTarget(options);
    renderOptions(target, '/profile/work');

    const select = await screen.findByLabelText('options_proxy_protocol ws://, wss://');
    fireEvent.change(select, { target: { value: '' } });
    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].proxyForWs).toEqual([
      { scheme: 'socks4', host: 'ws.proxy', port: 1080 },
      0,
      0,
    ]);
  });

  it('saves and clears proxy auth through the auth modal', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');

    const lock = await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' });
    expect(lock).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(lock);
    expect(within(dialog()).getByLabelText('options_proxyAuthPassword')).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'alice' },
    });
    const password = within(dialog()).getByLabelText('options_proxyAuthPassword');
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.change(password, { target: { value: 's3cret' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'options_proxyAuthShowPassword' }));
    expect(within(dialog()).getByLabelText('options_proxyAuthPassword')).toHaveAttribute('type', 'text');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_save' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lock).toHaveAttribute('aria-pressed', 'true');

    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].auth).toEqual([{ fallbackProxy: { username: 'alice', password: 's3cret' } }]);

    // Reopen and use Clear & Save to remove credentials in one click
    fireEvent.click(lock);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Clear & Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lock).toHaveAttribute('aria-pressed', 'false');
  });

  it('warns when the protocol does not support auth', async () => {
    const options = baseOptions();
    (options['+work'] as Record<string, unknown>).fallbackProxy = {
      scheme: 'socks4',
      host: 'h',
      port: 1080,
    };
    renderOptions(makeTarget(options), '/profile/work');
    fireEvent.click(
      await screen.findByRole('button', { name: 'options_proxy_auth options_scheme_default' })
    );
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('options_proxy_authNotSupported socks4');
  });

  it('syncs the bypass list textarea with BypassCondition entries on blur', async () => {
    const options = baseOptions();
    (options['+work'] as Record<string, unknown>).bypassList = [
      { conditionType: 'BypassCondition', pattern: '<local>' },
    ];
    const target = makeTarget(options);
    renderOptions(target, '/profile/work');

    const textarea = await screen.findByLabelText('options_group_bypassList');
    expect(textarea).toHaveValue('<local>');
    fireEvent.change(textarea, { target: { value: '<local>\r\n\n127.0.0.1\n*.lan' } });
    fireEvent.blur(textarea);

    await waitFor(() => expect(textarea).toHaveValue('<local>\n127.0.0.1\n*.lan'));

    const patch = await applyAndGetPatch(target);
    const applied = diffPatcher.patch(JSON.parse(JSON.stringify(options)), patch) as OmegaOptions;
    expect((applied['+work'] as Record<string, unknown>).bypassList).toEqual([
      { conditionType: 'BypassCondition', pattern: '<local>' },
      { conditionType: 'BypassCondition', pattern: '127.0.0.1' },
      { conditionType: 'BypassCondition', pattern: '*.lan' },
    ]);
  });

  it('toggles proxyDNS (default on)', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');
    const box = await screen.findByRole('checkbox', { name: 'options_proxy_proxyDNS' });
    expect(box).toBeChecked();
    fireEvent.click(box);
    const patch = await applyAndGetPatch(target);
    expect(patch['+work'].proxyDNS).toEqual([false]);
  });

  it('converts between bypass text and conditions', () => {
    const list = textToBypassList('a\r\n\nb');
    expect(list).toEqual([
      { conditionType: 'BypassCondition', pattern: 'a' },
      { conditionType: 'BypassCondition', pattern: 'b' },
    ]);
    expect(bypassListToText(list)).toBe('a\nb');
  });
});

describe('PacProfileEditor', () => {
  it('edits the PAC script', async () => {
    const target = makeTarget(richOptions());
    renderOptions(target, '/profile/pac');
    const textarea = await screen.findByLabelText('options_group_pacScript');
    expect(textarea).toHaveValue('function FindProxyForURL(url, host) { return "DIRECT"; }');
    fireEvent.change(textarea, { target: { value: 'return "PROXY p:1";' } });
    const patch = await applyAndGetPatch(target);
    expect(patch['+pac'].pacScript[1]).toBe('return "PROXY p:1";');
  });

  it('sets auth["all"] and shows the auth warnings including the referenced warning', async () => {
    const options = richOptions();
    (options['+auto'] as Record<string, any>).rules.push({
      condition: { conditionType: 'HostWildcardCondition', pattern: '*.pac' },
      profileName: 'pac',
    });
    const target = makeTarget(options);
    renderOptions(target, '/profile/pac');

    expect(screen.queryByTestId('pac-auth-warning')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'options_proxy_auth' }));
    fireEvent.change(within(dialog()).getByLabelText('options_proxyAuthUsername'), {
      target: { value: 'bob' },
    });
    fireEvent.change(within(dialog()).getByLabelText('options_proxyAuthPassword'), {
      target: { value: 'pw' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_save' }));

    const warning = screen.getByTestId('pac-auth-warning');
    expect(warning).toHaveTextContent('options_proxy_authAllWarningPac');
    expect(warning).toHaveTextContent('options_proxy_authReferencedWarning');

    const patch = await applyAndGetPatch(target);
    expect(patch['+pac'].auth).toEqual([{ all: { username: 'bob', password: 'pw' } }]);
  });

  it('clears auth when the username is emptied', async () => {
    const options = richOptions();
    (options['+pac'] as Record<string, unknown>).auth = { all: { username: 'bob', password: 'pw' } };
    const target = makeTarget(options);
    renderOptions(target, '/profile/pac');
    expect(await screen.findByTestId('pac-auth-warning')).not.toHaveTextContent(
      'options_proxy_authReferencedWarning'
    );
    fireEvent.click(screen.getByRole('button', { name: 'options_proxy_auth' }));
    fireEvent.change(within(dialog()).getByLabelText('options_proxyAuthUsername'), {
      target: { value: '' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_save' }));
    expect(screen.queryByTestId('pac-auth-warning')).not.toBeInTheDocument();
  });
});

describe('RuleListProfileEditor', () => {
  it('edits match/default profiles, format and rule list text', async () => {
    const target = makeTarget(richOptions());
    renderOptions(target, '/profile/list');

    fireEvent.click(await screen.findByRole('button', { name: 'options_ruleListMatchProfile' }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('list')).not.toBeInTheDocument();
    expect(within(listbox).queryByText('system')).not.toBeInTheDocument();
    fireEvent.click(within(listbox).getByText('pac'));

    fireEvent.click(screen.getByRole('button', { name: 'options_ruleListDefaultProfile' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('work'));

    fireEvent.click(screen.getByRole('radio', { name: 'ruleListFormat_AutoProxy' }));
    fireEvent.change(screen.getByLabelText('options_group_ruleListText'), {
      target: { value: '||example.com' },
    });

    const patch = await applyAndGetPatch(target);
    expect(patch['+list'].matchProfileName).toEqual(['work', 'pac']);
    expect(patch['+list'].defaultProfileName).toEqual(['direct', 'work']);
    expect(patch['+list'].format).toEqual(['Switchy', 'AutoProxy']);
    expect(patch['+list'].ruleList).toEqual(['', '||example.com']);
  });

  it('edits legacy AutoProxyRuleListProfile as a RuleListProfile with a format', async () => {
    const target = makeTarget(richOptions());
    renderOptions(target, '/profile/legacy');
    expect(await screen.findByRole('radio', { name: 'ruleListFormat_AutoProxy' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'ruleListFormat_Switchy' }));
    const patch = await applyAndGetPatch(target);
    expect(patch['+legacy'].profileType).toEqual(['AutoProxyRuleListProfile', 'RuleListProfile']);
    expect(patch['+legacy'].format).toEqual(['Switchy']);
  });
});

describe('VirtualProfileEditor', () => {
  it('changes the target and excludes circular references', async () => {
    const options = richOptions();
    (options['+auto'] as Record<string, unknown>).defaultProfileName = 'virt';
    const target = makeTarget(options);
    renderOptions(target, '/profile/virt');

    fireEvent.click(await screen.findByRole('button', { name: 'options_virtualProfileTarget' }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('auto')).not.toBeInTheDocument();
    expect(within(listbox).queryByText('virt')).not.toBeInTheDocument();
    fireEvent.click(within(listbox).getByText('pac'));

    const patch = await applyAndGetPatch(target);
    expect(patch['+virt'].defaultProfileName).toEqual(['work', 'pac']);
  });

  it('replace button opens the replace profile modal', async () => {
    const target = makeTarget(richOptions());
    renderOptions(target, '/profile/virt');
    fireEvent.click(await screen.findByRole('button', { name: /options_virtualProfileReplace$/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('UnsupportedProfileEditor', () => {
  it('shows the unsupported profile message', async () => {
    renderOptions(makeTarget(richOptions()), '/profile/weird');
    expect(await screen.findByText('options_profileUnsupported MysteryProfile')).toBeInTheDocument();
    expect(screen.getByText('options_profileUnsupportedHelp')).toBeInTheDocument();
  });
});

describe('profile reference helpers (fallback without OmegaPac)', () => {
  it('computes referencedBySet and validResultProfiles', () => {
    const options = richOptions();
    const work = options['+work'] as never;
    expect(Object.keys(referencedBySet(work, options)).sort()).toEqual(['+auto', '+legacy', '+list', '+virt']);
    const names = validResultProfiles(options['+list'] as never, options).map((p) => p.name);
    expect(names).toContain('work');
    expect(names).toContain('direct');
    expect(names).not.toContain('list');
    expect(names).not.toContain('system');
    expect(names).not.toContain('weird');
  });
});
