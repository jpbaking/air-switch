import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { saveAs } from 'file-saver';
import { OmegaTargetProvider } from '../../lib/omegaTarget';
import { OptionsProvider, useOptions } from '../../options/OptionsContext';
import { ModalHost } from '../../options/modals/ModalHost';
import { baseOptions, makeTarget, renderOptions, setHash } from './utils';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const saveAsMock = vi.mocked(saveAs);

beforeEach(() => {
  localStorage.clear();
  saveAsMock.mockClear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === './lib/themes/themes.json') {
        return new Response(JSON.stringify({ ocean: { dark: true } }), { status: 200 });
      }
      if (url.startsWith('./lib/themes/')) {
        return new Response(`/* ${url} */`, { status: 200 });
      }
      if (url === 'https://example.com/backup.bak') {
        return new Response('{"schemaVersion":2}', { status: 200 });
      }
      return new Response('', { status: 404 });
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.OmegaTargetWeb;
  delete window.OmegaDebug;
  setHash('');
});

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

async function applyAndGetPatch(target: ReturnType<typeof makeTarget>) {
  fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
  await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
  return target.optionsPatch.mock.calls[0][0] as Record<string, unknown>;
}

describe('UiPage', () => {
  it('toggles misc options, opens shortcut config and sets the startup profile', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_addConditionsToBottom' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^options_showConditionTypesAdvanced/ }));
    fireEvent.click(screen.getByRole('button', { name: /options_menuShortcutConfigure/ }));
    expect(target.openShortcutConfig).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'options_startupProfile' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('work'));

    const patch = await applyAndGetPatch(target);
    expect(patch['-addConditionsToBottom']).toEqual([true]);
    expect(patch['-showConditionTypes']).toEqual([0, 1]);
    expect(patch['-startupProfileName']).toEqual(['', 'work']);
  });

  it('edits the quick switch cycle: add, reorder and remove profiles', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    expect(screen.queryByTestId('cycled-profiles')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_quickSwitch' }));

    expect(screen.getByText('options_cycledProfilesTooFew')).toBeInTheDocument();
    const notCycled = screen.getByTestId('not-cycled-profiles');
    // profiles:"all" = visible custom profiles + builtins
    expect(within(notCycled).getByText('direct')).toBeInTheDocument();
    expect(within(notCycled).getByText('system')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add work to quick switch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add direct to quick switch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add auto to quick switch' }));
    expect(screen.queryByText('options_cycledProfilesTooFew')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Move auto up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove direct from quick switch' }));

    const cycled = screen.getByTestId('cycled-profiles');
    expect(within(cycled).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'work',
      'auto',
    ]);

    const patch = await applyAndGetPatch(target);
    expect(patch['-enableQuickSwitch']).toEqual([false, true]);
    const applied = target.optionsPatch.mock.calls[0][0];
    expect(applied).toHaveProperty('-quickSwitchProfiles');
  });
});

describe('GeneralPage', () => {
  it('renders network and conflict settings and toggles them', async () => {
    const target = makeTarget();
    renderOptions(target, '/general');

    expect(await screen.findByText('options_conflicts_introduction')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Network monitor/ })).toHaveAttribute(
      'href',
      './popup/network/index.html'
    );
    const monitor = screen.getByRole('checkbox', { name: /options_monitorWebRequests/ });
    expect(monitor).toBeChecked();
    fireEvent.click(monitor);
    fireEvent.click(screen.getByRole('checkbox', { name: /options_showExternalProfile/ }));

    const patch = await applyAndGetPatch(target);
    expect(patch['-monitorWebRequests']).toEqual([true, false]);
    expect(patch['-showExternalProfile']).toEqual([false, true]);
  });
});

describe('BuiltinPage', () => {
  it('changes the System profile color into -builtinProfiles', async () => {
    const target = makeTarget();
    renderOptions(target, '/builtin');

    expect(await screen.findByRole('heading', { name: 'options_builtinProfile' })).toBeInTheDocument();
    expect(screen.getByText(/System$/)).toBeInTheDocument();
    expect(screen.getByText(/Direct$/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'System profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #d63' }));

    const patch = await applyAndGetPatch(target);
    const builtin = (patch['-builtinProfiles'] as unknown[])[0] as Record<string, { color: string }>;
    expect(builtin['+system'].color).toBe('#d63');
    expect(builtin['+direct'].color).toBe('#aaaaaa');
  });
});

describe('IoPage', () => {
  it('hides the legacy rule list toggle when advanced condition types are enabled', async () => {
    const options = baseOptions();
    options['-showConditionTypes'] = 1;
    renderOptions(makeTarget(options), '/io');
    expect(await screen.findByText('options_group_importExportSettings')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /options_exportLegacyRuleList/ })).toBeNull();
  });

  it('exports a backup file', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    fireEvent.click(await screen.findByRole('button', { name: /options_makeBackup/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    const [blob, filename] = saveAsMock.mock.calls[0] as [Blob, string];
    expect(filename).toMatch(/^AirSwitchOptions-.*\.bak$/);
    expect(JSON.parse(await readBlob(blob))).toMatchObject({ '+work': { name: 'work' } });
  });

  it('asks to apply pending changes before exporting a backup', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    fireEvent.click(await screen.findByRole('checkbox', { name: /options_exportLegacyRuleList/ }));
    fireEvent.click(screen.getByRole('button', { name: /options_makeBackup/ }));
    expect(screen.getByText('options_modalHeader_applyOptions')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'dialog_cancel' }));
    await Promise.resolve();
    expect(saveAsMock).not.toHaveBeenCalled();
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('restores options from a local file', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    const file = new File(['{"schemaVersion":2}'], 'backup.bak', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(await screen.findByRole('button', { name: 'options_restoreConfirmButton' }));
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalledWith('{"schemaVersion":2}'));
    expect(await screen.findByText('options_importSuccess')).toBeInTheDocument();
  });

  it('reports an invalid local backup', async () => {
    const target = makeTarget();
    target.resetOptions.mockImplementation(() => Promise.reject(new Error('bad')));
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['nope'], 'x.bak', { type: 'text/plain' })] },
    });
    expect(await screen.findByText('options_importFormatError')).toBeInTheDocument();
  });

  it('keeps Import/Export offline without an online URL restore form', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    await screen.findByRole('button', { name: /options_restoreLocal/ });
    expect(screen.queryByLabelText('options_restoreOnline')).not.toBeInTheDocument();
  });

  it('strips attached online rule lists and remote URLs on local backup restore and informs the user', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    const backup = JSON.stringify({
      schemaVersion: 2,
      '+auto': {
        name: 'auto',
        profileType: 'SwitchProfile',
        defaultProfileName: '__ruleListOf_auto',
        rules: [],
      },
      '+__ruleListOf_auto': {
        name: '__ruleListOf_auto',
        profileType: 'RuleListProfile',
        defaultProfileName: 'work',
        matchProfileName: 'direct',
        sourceUrl: 'https://example.com/list.txt',
      },
      '+pac': {
        name: 'pac',
        profileType: 'PacProfile',
        pacUrl: 'https://example.com/proxy.pac',
        pacScript: 'function FindProxyForURL() { return "DIRECT"; }',
      },
    });
    const file = new File([backup], 'legacy.bak', { type: 'text/plain' });
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    fireEvent.click(await screen.findByRole('button', { name: 'options_restoreConfirmButton' }));
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalled());
    const passed = JSON.parse(String(target.resetOptions.mock.calls[0][0]));
    expect(passed['+__ruleListOf_auto']).toBeUndefined();
    expect(passed['+auto'].defaultProfileName).toBe('work');
    expect(passed['+pac'].pacUrl).toBeUndefined();
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Online\/attached rule lists and remote URLs are not supported/
    );
  });

  it('exports the current profile as a PAC script', async () => {
    const target = makeTarget();
    await target.state('currentProfileName', 'work');
    const print = vi.fn(() => 'function FindProxyForURL() {}');
    window.OmegaPac = {
      Profiles: {
        byName: (name: string, options: Record<string, unknown>) => options['+' + name],
      },
      PacGenerator: {
        script: vi.fn(() => ({ print_to_string: print })),
        ascii: (s: string) => s,
      },
    } as unknown as NonNullable<typeof window.OmegaPac>;
    try {
      renderOptions(target, '/io');
      expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('work');
      fireEvent.click(await screen.findByRole('button', { name: /options_exportPacFile/ }));
      await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
      expect(saveAsMock.mock.calls[0][1]).toBe('AirSwitchProfile_work.pac');
    } finally {
      delete window.OmegaPac;
    }
  });

  it('shows active Direct/System profile and disables Export PAC with a notice', async () => {
    const target = makeTarget();
    await target.state('currentProfileName', 'direct');
    renderOptions(target, '/io');
    expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('direct');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Exporting Direct or System Proxy as a PAC script is not supported/
    );
    expect(screen.getByRole('button', { name: /options_exportPacFile/ })).toBeDisabled();
  });
});

describe('ThemePage', () => {
  it('lists themes, applies presets and edits custom CSS', async () => {
    const target = makeTarget();
    renderOptions(target, '/theme');

    const select = await screen.findByRole('combobox', { name: 'Theme preset' });
    await waitFor(() => expect(within(select).getByText('(Dark) ocean')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Dark/ }));
    const textarea = screen.getByRole('textbox', { name: 'Custom CSS' }) as HTMLTextAreaElement;
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toContain('default-dark')
    );
    expect(textarea).toBeDisabled();
    expect(textarea.value).toBe('');

    fireEvent.change(select, { target: { value: 'others/base16-ocean' } });
    await waitFor(() => expect(textarea.value).toContain('base16-ocean'));
    expect(textarea).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Auto/ }));
    await waitFor(() => expect(textarea).toBeDisabled());
    expect(textarea.value).toBe('');

    // Clicking Custom restores the previously set CSS and applies it to <style class="om-style">
    fireEvent.click(screen.getByRole('button', { name: /Custom/ }));
    expect(textarea).not.toBeDisabled();
    await waitFor(() => expect(textarea.value).toContain('base16-ocean'));
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toContain('base16-ocean')
    );

    // Switching back to Auto from Custom must clear <style class="om-style">
    fireEvent.click(screen.getByRole('button', { name: /Auto/ }));
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toBe('')
    );

    // Switching back to Custom and editing CSS updates live preview
    fireEvent.click(screen.getByRole('button', { name: /Custom/ }));
    fireEvent.change(textarea, { target: { value: 'body { color: red; }' } });
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toBe('body { color: red; }')
    );

    // Clicking Clear while on Custom clears saved CSS and switches to Auto
    fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
    await waitFor(() => expect(textarea).toBeDisabled());
    expect(textarea.value).toBe('');

    // Re-enter Custom and type CSS to verify Apply submits patch
    fireEvent.click(screen.getByRole('button', { name: /Custom/ }));
    fireEvent.change(textarea, { target: { value: 'body { color: red; }' } });
    const patch = await applyAndGetPatch(target);
    expect(patch['-customCss']).toEqual(['', 'body { color: red; }']);
  });
});

describe('AboutPage', () => {
  it('shows the version and wires log download and reset through OmegaDebug', async () => {
    const downloadLog = vi.fn();
    const resetOptions = vi.fn(() => Promise.resolve());
    window.OmegaDebug = {
      getProjectVersion: () => '3.1.4',
      getExtensionVersion: () => '3.1.4',
      downloadLog,
      resetOptions,
    };
    renderOptions(makeTarget(), '/about');

    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version 3.1.4');
    fireEvent.click(screen.getByRole('button', { name: /popup_errorLog/ }));
    await waitFor(() => expect(downloadLog).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /options_reset/ }));
    const modal = screen.getByRole('dialog');
    expect(within(modal).getByText('options_resetOptionsConfirm')).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'options_reset' }));
    await waitFor(() => expect(resetOptions).toHaveBeenCalled());
  });

  it('falls back to ?.?.? and a local log download without OmegaDebug', async () => {
    localStorage.setItem('log', 'some log');
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version ?.?.?');
    fireEvent.click(screen.getByRole('button', { name: /popup_errorLog/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    expect(saveAsMock.mock.calls[0][1]).toMatch(/^AirSwitchLog_\d+\.txt$/);
  });
});

describe('Replace profile modal', () => {
  const Trigger: React.FC = () => {
    const { replaceProfile, options } = useOptions();
    if (!options) return null;
    return (
      <button type="button" onClick={() => void replaceProfile('work', 'auto')}>
        trigger-replace
      </button>
    );
  };

  it('confirms and calls replaceRef with the chosen profiles', async () => {
    const target = makeTarget();
    window.OmegaTargetWeb = target;
    render(
      <OmegaTargetProvider target={target}>
        <OptionsProvider navigate={() => undefined}>
          <Trigger />
          <ModalHost />
        </OptionsProvider>
      </OmegaTargetProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'trigger-replace' }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByText('options_modalHeader_replaceProfile')).toBeInTheDocument();
    expect(within(modal).getByRole('button', { name: 'From profile' })).toHaveTextContent('work');
    expect(within(modal).getByRole('button', { name: 'To profile' })).toHaveTextContent('auto');
    fireEvent.click(within(modal).getByRole('button', { name: 'options_replaceProfile' }));
    await waitFor(() => expect(target.replaceRef).toHaveBeenCalledWith('work', 'auto'));
  });
});
