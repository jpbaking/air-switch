/**
 * Agent tests for omega-web/src/options/pages/* (the options page components).
 * Main code is correct by definition: quirky behavior is asserted as-is and
 * noted in agentic-test-plan.md. Production code and user tests are never
 * modified; read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { saveAs } from 'file-saver';
import {
  baseOptions,
  makeTarget,
  renderOptions,
  setHash,
  testGetMessage,
  type TestTarget,
} from '../options/utils';
import type { OmegaOptions, OmegaProfile, ProfileType } from '../../lib/types';
import { OmegaTargetProvider } from '../../lib/omegaTarget';
import {
  OptionsProvider,
  useOptions,
  type OptionsContextValue,
} from '../../options/OptionsContext';
import { ModalHost } from '../../options/modals/ModalHost';
import { Toast } from '../../components/ui';
import { PageHeader, rowStyle, stackStyle } from '../../options/pages/PageHeader';
import { AboutPage } from '../../options/pages/AboutPage';
import { BuiltinPage } from '../../options/pages/BuiltinPage';
import { GeneralPage } from '../../options/pages/GeneralPage';
import { UiPage, QuickSwitchEditor } from '../../options/pages/UiPage';
import { ThemePage } from '../../options/pages/ThemePage';
import { ProfilePage, editorTypeFor } from '../../options/pages/ProfilePage';
import { IoPage, sanitizeBackupForOffline } from '../../options/pages/IoPage';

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
    this.store.set(key, String(value));
  }
}

const memoryStorage = new MemoryStorage();

function installStorage(storage: Storage): void {
  for (const owner of [globalThis, window] as Array<object>) {
    try {
      Object.defineProperty(owner, 'localStorage', {
        value: storage,
        configurable: true,
        writable: true,
      });
    } catch {
      // keep whatever storage implementation is already in place
    }
  }
}

installStorage(memoryStorage);

function installBrokenStorage(): void {
  const broken = {
    getItem() {
      throw new Error('storage broken');
    },
    setItem() {
      throw new Error('storage broken');
    },
    removeItem() {
      throw new Error('storage broken');
    },
  } as unknown as Storage;
  installStorage(broken);
}

function restoreMemoryStorage(): void {
  installStorage(memoryStorage);
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** Captures the live OptionsContext value so internal state changes are observable. */
let capturedCtx: OptionsContextValue | null = null;
const CtxProbe: React.FC = () => {
  capturedCtx = useOptions();
  return null;
};

/** Renders the context toast so alert assertions work in the direct harness. */
const ToastProbe: React.FC = () => {
  const { toast, hideAlert } = useOptions();
  return <Toast toast={toast} onDismiss={() => hideAlert(true)} />;
};

/**
 * Renders a single page component (plus ModalHost, toast and an options probe)
 * inside the real providers. Used for the `options === null` guard branches and
 * for pages that need direct prop control; full-app flows use renderOptions().
 */
function renderPageDirect(page: React.ReactElement, target: TestTarget, withProbe = false) {
  window.OmegaTargetWeb = target;
  return render(
    <OmegaTargetProvider target={target}>
      <OptionsProvider navigate={() => undefined}>
        <div className="as-main">{page}</div>
        <ModalHost />
        <ToastProbe />
        {withProbe ? <CtxProbe /> : null}
      </OptionsProvider>
    </OmegaTargetProvider>
  );
}

function applyAndGetPatch(target: TestTarget) {
  return async () => {
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
    return target.optionsPatch.mock.calls[0][0] as Record<string, unknown>;
  };
}

beforeEach(() => {
  memoryStorage.clear();
  saveAsMock.mockClear();
  capturedCtx = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === './lib/themes/themes.json') {
        return new Response(
          JSON.stringify({ ocean: { dark: true }, broken: { dark: false } }),
          { status: 200 }
        );
      }
      if (url === './lib/themes/others/base16-broken.css') {
        return new Response('', { status: 404 });
      }
      if (url.startsWith('./lib/themes/')) {
        return new Response(`/* ${url} */`, { status: 200 });
      }
      return new Response('', { status: 404 });
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.OmegaTargetWeb;
  delete window.OmegaDebug;
  delete window.OmegaPac;
  delete (globalThis as { browser?: unknown }).browser;
  restoreMemoryStorage();
  setHash('');
});

describe('PageHeader', () => {
  it('renders title, subtitle, icon and actions when provided', () => {
    render(
      <PageHeader
        title="Title text"
        subtitle="Sub text"
        icon={<span data-testid="hdr-icon" />}
        actions={<span data-testid="hdr-actions" />}
      />
    );
    expect(screen.getByRole('heading', { name: 'Title text' })).toBeInTheDocument();
    expect(screen.getByText('Sub text')).toBeInTheDocument();
    expect(screen.getByTestId('hdr-icon')).toBeInTheDocument();
    expect(screen.getByTestId('hdr-actions')).toBeInTheDocument();
  });

  it('omits subtitle and actions when not provided', () => {
    render(<PageHeader title="Only title" />);
    expect(screen.getByRole('heading', { name: 'Only title' })).toBeInTheDocument();
    expect(document.querySelector('.as-page-subtitle')).toBeNull();
    expect(document.querySelector('.as-page-actions')).toBeNull();
  });

  it('exposes row and stack style constants', () => {
    expect(rowStyle).toMatchObject({
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 10,
    });
    expect(stackStyle).toMatchObject({ display: 'flex', flexDirection: 'column', gap: 14 });
  });
});

describe('AboutPage', () => {
  it('shows the experimental warning when the browser is experimental', async () => {
    (globalThis as { browser?: unknown }).browser = { proxy: { register: true } };
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByRole('alert')).toHaveTextContent('about_experimental_warning_moz');
  });

  it('shows the project version and hides the extension line when versions match', async () => {
    window.OmegaDebug = { getProjectVersion: () => '1.2.3', getExtensionVersion: () => '1.2.3' };
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version 1.2.3');
    expect(screen.queryByTestId('about-extension-version')).toBeNull();
  });

  it('shows the extension version line when it differs from the project version', async () => {
    window.OmegaDebug = { getProjectVersion: () => '1.2.3', getExtensionVersion: () => '2.0.0' };
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-extension-version')).toHaveTextContent('Extension 2.0.0');
  });

  it('falls back to ?.?.? and hides the extension line when version getters throw', async () => {
    window.OmegaDebug = {
      getProjectVersion: () => {
        throw new Error('boom');
      },
      getExtensionVersion: () => {
        throw new Error('boom');
      },
    };
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version ?.?.?');
    expect(screen.queryByTestId('about-extension-version')).toBeNull();
  });

  it('falls back to ?.?.? and no extension line for empty version strings', async () => {
    window.OmegaDebug = { getProjectVersion: () => '', getExtensionVersion: () => '' };
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version ?.?.?');
    expect(screen.queryByTestId('about-extension-version')).toBeNull();
  });

  it('falls back to ?.?.? without OmegaDebug', async () => {
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByTestId('about-version')).toHaveTextContent('about_version ?.?.?');
    expect(screen.queryByTestId('about-extension-version')).toBeNull();
  });

  it('renders the app description, disclaimers, help and footer content', async () => {
    renderOptions(makeTarget(), '/about');
    expect(await screen.findByText('about_app_description')).toBeInTheDocument();
    expect(screen.getByText('about_disclaimer_networkService')).toBeInTheDocument();
    expect(screen.getByText('about_disclaimer_privacy')).toBeInTheDocument();
    expect(screen.getByText('about_help')).toBeInTheDocument();
    expect(screen.getByText('about_copyright')).toBeInTheDocument();
    expect(screen.getByText('about_license')).toBeInTheDocument();
    expect(screen.getByText('about_credits')).toBeInTheDocument();
    expect(screen.getAllByText('appNameShort').length).toBeGreaterThanOrEqual(2);
  });

  it('delegates log download to OmegaDebug.downloadLog when available', async () => {
    const downloadLog = vi.fn();
    window.OmegaDebug = { downloadLog };
    renderOptions(makeTarget(), '/about');
    fireEvent.click(await screen.findByRole('button', { name: /popup_errorLog/ }));
    await waitFor(() => expect(downloadLog).toHaveBeenCalled());
    expect(saveAsMock).not.toHaveBeenCalled();
  });

  it('downloads a local log file when OmegaDebug.downloadLog is missing', async () => {
    localStorage.setItem('log', 'some log');
    renderOptions(makeTarget(), '/about');
    fireEvent.click(await screen.findByRole('button', { name: /popup_errorLog/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    const [blob, filename] = saveAsMock.mock.calls[0] as [Blob, string];
    expect(filename).toMatch(/^AirSwitchLog_\d+\.txt$/);
    expect(await readBlob(blob)).toBe('some log');
  });

  it('downloads an empty log when no log is stored', async () => {
    renderOptions(makeTarget(), '/about');
    fireEvent.click(await screen.findByRole('button', { name: /popup_errorLog/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    expect(await readBlob(saveAsMock.mock.calls[0][0] as Blob)).toBe('');
  });

  it('downloads an empty log when localStorage throws', async () => {
    installBrokenStorage();
    try {
      renderOptions(makeTarget(), '/about');
      fireEvent.click(await screen.findByRole('button', { name: /popup_errorLog/ }));
      await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
      expect(await readBlob(saveAsMock.mock.calls[0][0] as Blob)).toBe('');
    } finally {
      restoreMemoryStorage();
    }
  });

  it('resets options through OmegaDebug.resetOptions after confirmation', async () => {
    const resetOptions = vi.fn(() => Promise.resolve());
    window.OmegaDebug = { resetOptions };
    renderOptions(makeTarget(), '/about');
    fireEvent.click(await screen.findByRole('button', { name: /options_reset/ }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByText('options_resetOptionsConfirm')).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'options_reset' }));
    await waitFor(() => expect(resetOptions).toHaveBeenCalled());
  });

  it('resets options through the context when OmegaDebug.resetOptions is missing', async () => {
    const target = makeTarget();
    renderOptions(target, '/about');
    fireEvent.click(await screen.findByRole('button', { name: /options_reset/ }));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'options_reset' }));
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalled());
  });

  it('stops the reset flow when the confirm modal is dismissed', async () => {
    const target = makeTarget();
    renderOptions(target, '/about');
    fireEvent.click(await screen.findByRole('button', { name: /options_reset/ }));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'dialog_cancel' }));
    await Promise.resolve();
    expect(target.resetOptions).not.toHaveBeenCalled();
  });

  it('swallows reset failures already reported through the toast', async () => {
    const target = makeTarget();
    target.resetOptions.mockImplementation(() => Promise.reject(new Error('boom')));
    renderOptions(target, '/about');
    fireEvent.click(await screen.findByRole('button', { name: /options_reset/ }));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'options_reset' }));
    expect(await screen.findByRole('status')).toHaveTextContent('boom');
  });
});

describe('BuiltinPage', () => {
  it('recolors the System builtin profile into -builtinProfiles', async () => {
    const target = makeTarget();
    renderOptions(target, '/builtin');
    expect(
      await screen.findByRole('heading', { name: 'options_builtinProfile' })
    ).toBeInTheDocument();
    expect(screen.getByText(/System$/)).toBeInTheDocument();
    expect(screen.getByText(/Direct$/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'System profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #d63' }));

    const patch = await applyAndGetPatch(target)();
    const builtin = (patch['-builtinProfiles'] as unknown[])[0] as Record<
      string,
      { color: string }
    >;
    expect(builtin['+system'].color).toBe('#d63');
    expect(builtin['+direct'].color).toBe('#aaaaaa');
  });

  it('merges custom -builtinProfiles over the defaults', async () => {
    const options = baseOptions();
    options['-builtinProfiles'] = {
      '+system': { name: 'system', profileType: 'SystemProfile', color: '#123456' },
    };
    const target = makeTarget(options);
    // Observe the context state directly: with -builtinProfiles already present,
    // the apply diff is nested, so the probe asserts the merged result instead.
    renderPageDirect(<BuiltinPage />, target, true);
    expect(
      await screen.findByRole('heading', { name: 'options_builtinProfile' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'System profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #9d9' }));

    await waitFor(() => {
      const builtin = capturedCtx?.options?.['-builtinProfiles'] as Record<
        string,
        { color?: string }
      >;
      expect(builtin['+system'].color).toBe('#9d9');
      // the Direct default survives the merge even though it is not customized
      expect(builtin['+direct'].color).toBe('#aaaaaa');
    });
  });

  it('renders colorless builtins when OmegaPac reports empty builtin profiles', async () => {
    window.OmegaPac = {
      Profiles: {
        builtinProfiles: {},
        byName: () => undefined,
      },
    } as unknown as NonNullable<typeof window.OmegaPac>;
    const target = makeTarget();
    renderOptions(target, '/builtin');
    expect(
      await screen.findByRole('heading', { name: 'options_builtinProfile' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'System profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #9d9' }));

    const patch = await applyAndGetPatch(target)();
    const added = patch['-builtinProfiles'] as unknown[];
    expect(added[0]).toEqual({ '+system': { color: '#9d9' } });
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<BuiltinPage />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');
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

    const patch = await applyAndGetPatch(target)();
    expect(patch['-monitorWebRequests']).toEqual([true, false]);
    expect(patch['-showExternalProfile']).toEqual([false, true]);
  });

  it('falls back to the literal system profile name when lookup fails', async () => {
    window.OmegaPac = {
      Profiles: {
        builtinProfiles: {},
        byName: () => undefined,
      },
    } as unknown as NonNullable<typeof window.OmegaPac>;
    renderOptions(makeTarget(), '/general');

    expect(await screen.findByText('options_conflicts_introduction')).toBeInTheDocument();
    const help = Array.from(document.querySelectorAll('p')).find((p) =>
      p.textContent?.includes('options_conflicts_higherPriority')
    );
    expect(help?.textContent).toContain('system');
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<GeneralPage />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');
  });
});

describe('UiPage', () => {
  it('toggles all misc options and opens shortcut configuration', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_confirmDeletion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'options_refreshOnProfileChange' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'options_showInspectMenu' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'options_addConditionsToBottom' }));
    fireEvent.click(
      screen.getByRole('checkbox', { name: /^options_showResultProfileOnActionBadgeText/ })
    );
    fireEvent.click(screen.getByRole('button', { name: /options_menuShortcutConfigure/ }));
    expect(target.openShortcutConfig).toHaveBeenCalled();

    const patch = await applyAndGetPatch(target)();
    expect(patch['-confirmDeletion']).toEqual([false, true]);
    expect(patch['-refreshOnProfileChange']).toEqual([true, false]);
    // keys absent from the base options diff in as single-value additions
    expect(patch['-showInspectMenu']).toEqual([true]);
    expect(patch['-addConditionsToBottom']).toEqual([true]);
    expect(patch['-showResultProfileOnActionBadgeText']).toEqual([true]);
  });

  it('edits the quick switch cycle: add, reorder and remove profiles', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    expect(screen.queryByTestId('cycled-profiles')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_quickSwitch' }));

    expect(screen.getByText('options_cycledProfilesTooFew')).toBeInTheDocument();
    const notCycled = screen.getByTestId('not-cycled-profiles');
    // profiles:"all" = visible custom profiles + builtins
    expect(within(notCycled).getByText('work')).toBeInTheDocument();
    expect(within(notCycled).getByText('direct')).toBeInTheDocument();
    expect(within(notCycled).getByText('system')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add work to quick switch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add direct to quick switch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add auto to quick switch' }));
    expect(screen.queryByText('options_cycledProfilesTooFew')).not.toBeInTheDocument();

    // cycle is [work, direct, auto]; move work down, auto up, then drop work
    fireEvent.click(screen.getByRole('button', { name: 'Move work down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move auto up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove work from quick switch' }));

    const cycled = screen.getByTestId('cycled-profiles');
    expect(
      within(cycled)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['direct', 'auto']);
    expect(screen.getByRole('button', { name: 'Move direct up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move auto down' })).toBeDisabled();

    const patch = await applyAndGetPatch(target)();
    expect(patch['-enableQuickSwitch']).toEqual([false, true]);
    expect(patch).toHaveProperty('-quickSwitchProfiles');
  });

  it('handles a non-array -quickSwitchProfiles value defensively', async () => {
    const options = baseOptions();
    options['-quickSwitchProfiles'] = 'nope' as unknown as string[];
    renderOptions(makeTarget(options), '/ui');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_quickSwitch' }));
    expect(screen.getByText('options_cycledProfilesTooFew')).toBeInTheDocument();

    const notCycled = screen.getByTestId('not-cycled-profiles');
    expect(within(notCycled).getByText('work')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add work to quick switch' }));
    expect(within(screen.getByTestId('cycled-profiles')).getByText('work')).toBeInTheDocument();
  });

  it('renders unknown cycled profile names as plain text', async () => {
    const options = baseOptions();
    options['-quickSwitchProfiles'] = ['ghost'];
    renderOptions(makeTarget(options), '/ui');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_quickSwitch' }));
    const cycled = screen.getByTestId('cycled-profiles');
    expect(within(cycled).getByText('ghost')).toBeInTheDocument();
    expect(within(cycled).getAllByRole('listitem')).toHaveLength(1);
  });

  it('sets the startup profile and condition types', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    fireEvent.click(await screen.findByRole('button', { name: 'options_startupProfile' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText('work'));

    fireEvent.click(
      screen.getByRole('checkbox', { name: /options_showConditionTypesAdvanced/ })
    );
    expect(
      screen.getByRole('checkbox', { name: /options_showConditionTypesAdvanced/ })
    ).toBeChecked();

    const patch = await applyAndGetPatch(target)();
    expect(patch['-startupProfileName']).toEqual(['', 'work']);
    expect(patch['-showConditionTypes']).toEqual([0, 1]);
  });

  it('clears the startup profile through the explicit none option', async () => {
    const options = baseOptions();
    options['-startupProfileName'] = 'work';
    const target = makeTarget(options);
    renderOptions(target, '/ui');

    fireEvent.click(await screen.findByRole('button', { name: 'options_startupProfile' }));
    fireEvent.click(
      within(screen.getByRole('listbox')).getByText('options_startupProfile_none')
    );

    const patch = await applyAndGetPatch(target)();
    expect(patch['-startupProfileName']).toEqual(['work', '']);
  });

  it('defaults condition types to basic when the option key is missing', async () => {
    const options = baseOptions();
    delete options['-showConditionTypes'];
    renderOptions(makeTarget(options), '/ui');

    const toggle = await screen.findByRole('checkbox', {
      name: /options_showConditionTypesAdvanced/,
    });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(
      screen.getByRole('checkbox', { name: /options_showConditionTypesAdvanced/ })
    ).toBeChecked();
    // toggling back off covers the `: 0` arm of the condition-type mapping
    fireEvent.click(toggle);
    expect(
      screen.getByRole('checkbox', { name: /options_showConditionTypesAdvanced/ })
    ).not.toBeChecked();
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<UiPage />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');

    const editorTarget = makeTarget();
    editorTarget.options = null;
    const editorResult = renderPageDirect(<QuickSwitchEditor />, editorTarget);
    await act(async () => {});
    expect(editorResult.container.textContent).toBe('');
  });
});

describe('ThemePage', () => {
  const customCssTextarea = () =>
    screen.getByRole('textbox', { name: 'Custom CSS' }) as HTMLTextAreaElement;

  it('lists base16 presets and applies a preset CSS', async () => {
    renderOptions(makeTarget(), '/theme');
    const select = await screen.findByRole('combobox', { name: 'Theme preset' });
    await waitFor(() =>
      expect(within(select).getByText('(Dark) ocean')).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(within(select).getByText('(Light) broken')).toBeInTheDocument()
    );

    fireEvent.change(select, { target: { value: 'others/base16-ocean' } });
    const textarea = customCssTextarea();
    await waitFor(() => expect(textarea.value).toContain('base16-ocean'));
    expect(textarea).not.toBeDisabled();
    // the applied preset CSS is remembered for the next Custom visit
    await waitFor(() =>
      expect(localStorage.getItem('airswitch.savedCustomCss')).toContain('base16-ocean')
    );
  });

  it('switches between Auto, Dark, Light and Custom modes', async () => {
    renderOptions(makeTarget(), '/theme');
    const textarea = (await screen.findByRole('textbox', { name: 'Custom CSS' })) as HTMLTextAreaElement;

    // initial mode is Auto
    expect(textarea).toBeDisabled();
    expect(textarea).toHaveAttribute('placeholder', 
      'Following system light/dark theme automatically. Click Custom or choose a preset to edit CSS.'
    );
    expect(screen.queryByRole('button', { name: /Clear/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Dark$/ }));
    await waitFor(() =>
      expect(textarea).toHaveAttribute('placeholder', 
        'Using built-in Dark theme. Click Custom or choose a preset to edit CSS.'
      )
    );
    expect(textarea).toBeDisabled();
    expect(textarea.value).toBe('');
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toContain('default-dark')
    );

    fireEvent.click(screen.getByRole('button', { name: /^Light$/ }));
    await waitFor(() =>
      expect(textarea).toHaveAttribute('placeholder', 
        'Using built-in Light theme. Click Custom or choose a preset to edit CSS.'
      )
    );

    // entering Custom from a built-in mode restores the (empty) saved CSS
    fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
    await waitFor(() => expect(textarea).toHaveAttribute('placeholder', '/* Enter custom CSS rules */'));
    expect(textarea).not.toBeDisabled();
    expect(textarea.value).toBe('');
    expect(screen.getByRole('button', { name: /Clear/ })).toBeInTheDocument();
  });

  it('restores saved custom CSS when re-entering Custom mode', async () => {
    renderOptions(makeTarget(), '/theme');
    const select = await screen.findByRole('combobox', { name: 'Theme preset' });
    await waitFor(() =>
      expect(within(select).getByText('(Dark) ocean')).toBeInTheDocument()
    );
    const textarea = customCssTextarea();

    fireEvent.change(select, { target: { value: 'others/base16-ocean' } });
    await waitFor(() => expect(textarea.value).toContain('base16-ocean'));

    fireEvent.click(screen.getByRole('button', { name: /^Auto$/ }));
    await waitFor(() => expect(textarea).toBeDisabled());
    expect(textarea.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
    await waitFor(() => expect(textarea.value).toContain('base16-ocean'));

    // clicking Custom while already in Custom mode is a no-op for the CSS value
    fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
    expect(textarea.value).toContain('base16-ocean');
  });

  it('keeps Custom mode unlocked when a preset CSS fails to load', async () => {
    renderOptions(makeTarget(), '/theme');
    const select = await screen.findByRole('combobox', { name: 'Theme preset' });
    await waitFor(() =>
      expect(within(select).getByText('(Light) broken')).toBeInTheDocument()
    );
    const textarea = customCssTextarea();

    // changeTheme swallows the failed fetch, so the CSS stays empty but the
    // customUnlocked flag keeps the page in Custom mode
    fireEvent.change(select, { target: { value: 'others/base16-broken' } });
    await waitFor(() => expect(textarea).not.toBeDisabled());
    expect(textarea).toHaveAttribute('placeholder', '/* Enter custom CSS rules */');
    expect(textarea.value).toBe('');

    // selecting the empty preset option returns to Auto
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => expect(textarea).toBeDisabled());
    expect(textarea).toHaveAttribute('placeholder', 
      'Following system light/dark theme automatically. Click Custom or choose a preset to edit CSS.'
    );
  });

  it('clears custom CSS and returns to Auto', async () => {
    renderOptions(makeTarget(), '/theme');
    const textarea = (await screen.findByRole('textbox', { name: 'Custom CSS' })) as HTMLTextAreaElement;

    fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
    await waitFor(() => expect(textarea).not.toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
    await waitFor(() => expect(textarea).toBeDisabled());
    expect(textarea.value).toBe('');
    expect(localStorage.getItem('airswitch.savedCustomCss')).toBeNull();
    expect(screen.queryByRole('button', { name: /Clear/ })).not.toBeInTheDocument();
  });

  it('edits custom CSS live, remembers it and submits it on apply', async () => {
    const target = makeTarget();
    renderOptions(target, '/theme');
    const textarea = (await screen.findByRole('textbox', { name: 'Custom CSS' })) as HTMLTextAreaElement;

    fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
    await waitFor(() => expect(textarea).not.toBeDisabled());

    fireEvent.change(textarea, { target: { value: 'body { color: red; }' } });
    await waitFor(() =>
      expect(document.querySelector('style.om-style')?.textContent).toBe('body { color: red; }')
    );
    expect(localStorage.getItem('airswitch.savedCustomCss')).toBe('body { color: red; }');

    const patch = await applyAndGetPatch(target)();
    expect(patch['-customCss']).toEqual(['', 'body { color: red; }']);
  });

  it('survives a broken localStorage while persisting custom CSS', async () => {
    installBrokenStorage();
    try {
      renderOptions(makeTarget(), '/theme');
      const textarea = (await screen.findByRole('textbox', { name: 'Custom CSS' })) as HTMLTextAreaElement;

      // readSavedCustomCss catch branch
      fireEvent.click(screen.getByRole('button', { name: /^Custom$/ }));
      await waitFor(() => expect(textarea).not.toBeDisabled());

      // writeSavedCustomCss setItem catch branch
      fireEvent.change(textarea, { target: { value: 'body { color: blue; }' } });
      await waitFor(() =>
        expect(document.querySelector('style.om-style')?.textContent).toBe(
          'body { color: blue; }'
        )
      );

      // writeSavedCustomCss('') removeItem catch branch
      fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
      await waitFor(() => expect(textarea).toBeDisabled());
    } finally {
      restoreMemoryStorage();
    }
  });

  it('ignores a themes list that resolves after unmount', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { container, unmount } = renderOptions(makeTarget(), '/theme');
      unmount();
      // let the themes-list promise chain settle fully after unmount
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      // the cancelled guard keeps the tree empty and raises no stray updates
      expect(container.textContent).toBe('');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<ThemePage />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');
  });
});

describe('editorTypeFor', () => {
  it('maps legacy rule list types to RuleListProfile and passes others through', () => {
    expect(editorTypeFor({ name: 'a', profileType: 'FixedProfile' })).toBe('FixedProfile');
    expect(editorTypeFor({ name: 'a', profileType: 'SwitchyRuleListProfile' })).toBe(
      'RuleListProfile'
    );
    expect(editorTypeFor({ name: 'a', profileType: 'AutoProxyRuleListProfile' })).toBe(
      'RuleListProfile'
    );
    expect(
      editorTypeFor({ name: 'a', profileType: 'WeirdProfile' } as unknown as OmegaProfile)
    ).toBe('WeirdProfile');
  });
});

describe('ProfilePage', () => {
  function optionsWith(extra: Record<string, OmegaProfile>): OmegaOptions {
    const options = baseOptions();
    Object.assign(options, extra);
    return options;
  }

  it('edits a FixedProfile: color, proxyDNS and revision bump', async () => {
    renderPageDirect(<ProfilePage name="work" />, makeTarget(), true);
    expect(
      await screen.findByRole('heading', { name: /options_profileTabPrefix/ })
    ).toHaveTextContent('work');
    expect(screen.getByTestId('profile-page-placeholder')).toHaveTextContent(
      'options_profileTypeFixedProfile'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #d63' }));
    await waitFor(() => {
      const work = capturedCtx?.options?.['+work'] as { color?: string; revision?: string };
      expect(work.color).toBe('#d63');
      expect(work.revision).toBeTruthy();
    });

    const dnsToggle = screen.getByRole('checkbox', { name: 'options_proxy_proxyDNS' });
    expect(dnsToggle).toBeChecked();
    fireEvent.click(dnsToggle);
    await waitFor(() => {
      const work = capturedCtx?.options?.['+work'] as { proxyDNS?: boolean };
      expect(work.proxyDNS).toBe(false);
    });
  });

  it('shows a localized profile name when the target localizes it', async () => {
    const target = makeTarget();
    target.getMessage = (key: string, subs?: string | string[]) =>
      key === 'profile_work' ? 'Work Profile' : testGetMessage(key, subs);
    renderPageDirect(<ProfilePage name="work" />, target);

    expect(
      await screen.findByRole('heading', { name: /options_profileTabPrefix/ })
    ).toBeInTheDocument();
    expect(screen.getByText('Work Profile')).toBeInTheDocument();
  });

  it('renders virtual profiles with swatches and the fallback color', async () => {
    const options = optionsWith({
      '+virt': { name: 'virt', profileType: 'VirtualProfile', defaultProfileName: 'work' },
      '+bare': { name: 'bare', profileType: 'FixedProfile', bypassList: [] },
    });
    renderPageDirect(<ProfilePage name="virt" />, makeTarget(options));

    const swatch = await screen.findByTestId('profile-color-virtual');
    // the chain target's color wins over the virtual profile's own (absent) color
    expect(swatch).toHaveAttribute('title', '#47b');
    expect(
      swatch.querySelector('.as-color-swatch-fill')
    ).toHaveStyle({ backgroundColor: 'rgb(68, 119, 187)' });
    expect(
      screen.getByRole('button', { name: 'options_virtualProfileReplace' })
    ).toBeInTheDocument();
  });

  it('falls back to the default swatch color for colorless virtual chains', async () => {
    const options = optionsWith({
      '+bare': { name: 'bare', profileType: 'FixedProfile', bypassList: [] },
      '+virt2': { name: 'virt2', profileType: 'VirtualProfile', defaultProfileName: 'bare' },
    });
    renderPageDirect(<ProfilePage name="virt2" />, makeTarget(options));

    const swatch = await screen.findByTestId('profile-color-virtual');
    // no color anywhere in the chain → title attribute absent, fill falls back to #9ce
    expect(swatch).not.toHaveAttribute('title');
    expect(
      swatch.querySelector('.as-color-swatch-fill')
    ).toHaveStyle({ backgroundColor: 'rgb(153, 204, 238)' });
  });

  it('renders the unsupported editor for unknown profile types', async () => {
    const options = optionsWith({
      '+weird': { name: 'weird', profileType: 'WeirdProfile' as ProfileType },
    });
    renderPageDirect(<ProfilePage name="weird" />, makeTarget(options));
    expect(await screen.findByText('options_profileUnsupported WeirdProfile')).toBeInTheDocument();
    expect(screen.getByText('options_profileUnsupportedHelp')).toBeInTheDocument();
    expect(screen.getByTestId('profile-page-placeholder')).toHaveTextContent(
      'options_profileTypeWeirdProfile'
    );
  });

  it('shows a warning for a missing profile', async () => {
    renderPageDirect(<ProfilePage name="nope" />, makeTarget());
    expect(await screen.findByRole('alert')).toHaveTextContent('options_profileNotFound nope');
  });

  it('wires the header actions to export, clone, rename and delete', async () => {
    const target = makeTarget();
    await target.state('currentProfileName', 'work');
    renderPageDirect(<ProfilePage name="work" />, target);

    // without OmegaPac the export resolves without downloading
    fireEvent.click(await screen.findByRole('button', { name: /options_profileExportPac/ }));
    await act(async () => {});
    expect(saveAsMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /options_cloneProfile/ }));
    const cloneModal = await screen.findByRole('dialog');
    expect(
      within(cloneModal).getByText('options_modalHeader_cloneProfile')
    ).toBeInTheDocument();
    fireEvent.click(within(cloneModal).getByRole('button', { name: 'dialog_cancel' }));

    fireEvent.click(screen.getByRole('button', { name: /options_renameProfile/ }));
    const renameModal = await screen.findByRole('dialog');
    expect(
      within(renameModal).getByText('options_modalHeader_renameProfile')
    ).toBeInTheDocument();
    fireEvent.click(within(renameModal).getByRole('button', { name: 'dialog_cancel' }));

    fireEvent.click(screen.getByRole('button', { name: /options_deleteProfile/ }));
    const deleteModal = await screen.findByRole('dialog');
    expect(
      within(deleteModal).getByText('options_modalHeader_deleteProfile')
    ).toBeInTheDocument();
    fireEvent.click(within(deleteModal).getByRole('button', { name: 'dialog_cancel' }));
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<ProfilePage name="work" />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');
  });
});

describe('sanitizeBackupForOffline', () => {
  it('passes through invalid JSON and non-object payloads unchanged', () => {
    expect(sanitizeBackupForOffline('not json')).toEqual({
      content: 'not json',
      strippedOnlineItems: false,
    });
    expect(sanitizeBackupForOffline('"a string"')).toEqual({
      content: '"a string"',
      strippedOnlineItems: false,
    });
    expect(sanitizeBackupForOffline('null')).toEqual({
      content: 'null',
      strippedOnlineItems: false,
    });
    expect(sanitizeBackupForOffline('[1,2]')).toEqual({
      content: '[1,2]',
      strippedOnlineItems: false,
    });
  });

  it('keeps offline-only backups byte-identical', () => {
    const raw = JSON.stringify({
      schemaVersion: 2,
      '+work': { name: 'work', profileType: 'FixedProfile' },
    });
    expect(sanitizeBackupForOffline(raw)).toEqual({ content: raw, strippedOnlineItems: false });
  });

  it('strips attached rule lists, redirects defaults and drops remote URLs', () => {
    const raw = JSON.stringify({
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
      '+pac': { name: 'pac', profileType: 'PacProfile', pacUrl: 'https://example.com/proxy.pac' },
      '+str': 'not-an-object',
      '+plain': { name: 'plain', profileType: 'FixedProfile', defaultProfileName: 'direct' },
      '+mylist': {
        name: 'mylist',
        profileType: 'RuleListProfile',
        matchProfileName: 'direct',
        defaultProfileName: 'direct',
        sourceUrl: 'https://example.com/rules.txt',
      },
    });
    const result = sanitizeBackupForOffline(raw);
    expect(result.strippedOnlineItems).toBe(true);
    const parsed = JSON.parse(result.content) as Record<string, Record<string, unknown>>;
    expect(parsed['+__ruleListOf_auto']).toBeUndefined();
    expect(parsed['+auto'].defaultProfileName).toBe('work');
    expect(parsed['+pac'].pacUrl).toBeUndefined();
    // a sourceUrl on a non-attached profile is stripped too
    expect(parsed['+mylist'].sourceUrl).toBeUndefined();
    expect(parsed['+str']).toBe('not-an-object');
    expect(parsed['+plain'].defaultProfileName).toBe('direct');
  });

  it('redirects attached defaults to direct when the attached profile has none', () => {
    const raw = JSON.stringify({
      '+y': {
        name: 'y',
        profileType: 'SwitchProfile',
        defaultProfileName: '__ruleListOf_y',
        rules: [],
      },
      '+__ruleListOf_y': {
        name: '__ruleListOf_y',
        profileType: 'RuleListProfile',
        matchProfileName: 'direct',
      },
    });
    const result = sanitizeBackupForOffline(raw);
    expect(result.strippedOnlineItems).toBe(true);
    const parsed = JSON.parse(result.content) as Record<string, Record<string, unknown>>;
    expect(parsed['+y'].defaultProfileName).toBe('direct');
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

  it('toggles the legacy rule list export option', async () => {
    renderOptions(makeTarget(), '/io');
    const toggle = await screen.findByRole('checkbox', { name: /options_exportLegacyRuleList/ });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(screen.getByRole('checkbox', { name: /options_exportLegacyRuleList/ })).toBeChecked();
  });

  it('asks to apply pending changes before exporting and stops when dismissed', async () => {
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

  it('stops the backup export when the form is invalid', async () => {
    const target = makeTarget();
    renderPageDirect(
      <>
        <IoPage />
        <input className="is-invalid" aria-label="bad field" />
      </>,
      target
    );
    fireEvent.click(await screen.findByRole('button', { name: /options_makeBackup/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('options_formInvalid');
    expect(saveAsMock).not.toHaveBeenCalled();
  });

  it('restores options from a local file', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    // the visible button forwards the click to the hidden file input (a no-op in jsdom)
    fireEvent.click(screen.getByRole('button', { name: /options_restoreLocal/ }));
    fireEvent.change(input, {
      target: { files: [new File(['{"schemaVersion":2}'], 'backup.bak', { type: 'text/plain' })] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'options_restoreConfirmButton' }));
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalledWith('{"schemaVersion":2}'));
    expect(await screen.findByText('options_importSuccess')).toBeInTheDocument();
  });

  it('warns when online items were stripped from the backup', async () => {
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
    });
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([backup], 'legacy.bak', { type: 'text/plain' })] } });
    fireEvent.click(await screen.findByRole('button', { name: 'options_restoreConfirmButton' }));
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalled());
    const passed = JSON.parse(String(target.resetOptions.mock.calls[0][0]));
    expect(passed['+__ruleListOf_auto']).toBeUndefined();
    expect(passed['+auto'].defaultProfileName).toBe('work');
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Online\/attached rule lists and remote URLs are not supported/
    );
  });

  it('reports an invalid local backup when reset fails', async () => {
    const target = makeTarget();
    target.resetOptions.mockImplementation(() => Promise.reject(new Error('bad')));
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['nope'], 'x.bak', { type: 'text/plain' })] },
    });
    expect(await screen.findByText('options_importFormatError')).toBeInTheDocument();
  });

  it('reports a local read failure from FileReader', async () => {
    class BrokenFileReader {
      result: string | null = null;
      error: Error | null = new Error('read failed');
      private listeners: Record<string, Array<() => void>> = {};
      addEventListener(type: string, listener: () => void) {
        (this.listeners[type] ??= []).push(listener);
      }
      readAsText(_file: File) {
        queueMicrotask(() => {
          for (const listener of this.listeners['error'] ?? []) listener();
        });
      }
    }
    vi.stubGlobal('FileReader', BrokenFileReader);
    const target = makeTarget();
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'x.bak', { type: 'text/plain' })] },
    });
    expect(await screen.findByText('options_importFormatError')).toBeInTheDocument();
    expect(target.resetOptions).not.toHaveBeenCalled();
  });

  it('ignores file selections without files or without a file name', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
    fireEvent.change(input, { target: { files: null } });
    fireEvent.change(input, {
      target: { files: [new File(['x'], '', { type: 'text/plain' })] },
    });
    await act(async () => {});
    expect(target.resetOptions).not.toHaveBeenCalled();
  });

  it('shows the active profile and enables PAC export for custom profiles', async () => {
    const target = makeTarget();
    await target.state('currentProfileName', 'work');
    renderOptions(target, '/io');
    await waitFor(() => expect(screen.getByTestId('io-active-profile')).toHaveTextContent('work'));
    const exportButton = screen.getByRole('button', { name: /options_exportPacFile/ });
    expect(exportButton).not.toBeDisabled();
    // without OmegaPac the export resolves without downloading
    fireEvent.click(exportButton);
    await act(async () => {});
    expect(saveAsMock).not.toHaveBeenCalled();
  });

  it('blocks PAC export for Direct and System profiles with a notice', async () => {
    const target = makeTarget();
    await target.state('currentProfileName', 'direct');
    renderOptions(target, '/io');
    expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('direct');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Exporting Direct or System Proxy as a PAC script is not supported/
    );
    expect(screen.getByRole('button', { name: /options_exportPacFile/ })).toBeDisabled();
  });

  it('shows None and blocks export when no profile is active', async () => {
    renderOptions(makeTarget(), '/io');
    expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('None');
    expect(screen.getByRole('button', { name: /options_exportPacFile/ })).toBeDisabled();
  });

  it('reloads the active profile on window focus', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('None');
    await target.state('currentProfileName', 'auto');
    fireEvent(window, new Event('focus'));
    await waitFor(() =>
      expect(screen.getByTestId('io-active-profile')).toHaveTextContent('auto')
    );
  });

  it('swallows a failing currentProfileName lookup', async () => {
    const target = makeTarget();
    const realState = target.state.bind(target);
    target.state = ((name: string | string[], ...rest: unknown[]) => {
      if (name === 'currentProfileName' && rest.length === 0) {
        return Promise.reject(new Error('no state'));
      }
      return (realState as (n: string | string[], v?: unknown) => Promise<unknown>)(name, ...rest);
    }) as unknown as typeof target.state;
    renderOptions(target, '/io');
    expect(await screen.findByTestId('io-active-profile')).toHaveTextContent('None');
  });

  it('ignores a profile lookup that resolves after unmount', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { container, unmount } = renderOptions(makeTarget(), '/io');
      unmount();
      // let the currentProfileName lookup and focus-listener chains settle after unmount
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      // the cancelled guard keeps the tree empty and raises no stray updates
      expect(container.textContent).toBe('');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('renders nothing before options are loaded', async () => {
    const target = makeTarget();
    target.options = null;
    const result = renderPageDirect(<IoPage />, target);
    await act(async () => {});
    expect(result.container.textContent).toBe('');
  });
});