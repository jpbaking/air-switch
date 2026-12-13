import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { baseOptions, makeTarget, renderOptions, setHash } from './utils';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

function installPacMock(refs: Record<string, string> = {}) {
  const builtinProfiles: Record<string, OmegaProfile> = {
    '+direct': { name: 'direct', profileType: 'DirectProfile', color: '#aaaaaa', builtin: true },
    '+system': { name: 'system', profileType: 'SystemProfile', color: '#000000', builtin: true },
  };
  window.OmegaPac = {
    Profiles: {
      builtinProfiles,
      byName: (name: string, options: OmegaOptions | null | undefined) =>
        builtinProfiles['+' + name] ?? (options?.['+' + name] as OmegaProfile | undefined),
      byKey: (key: string, options: OmegaOptions | null | undefined) =>
        builtinProfiles[key] ?? (options?.[key] as OmegaProfile | undefined),
      referencedBySet: vi.fn(() => refs),
      create: (spec: Partial<OmegaProfile>) => ({ bypassList: [], ...spec }) as OmegaProfile,
      updateRevision: (p: OmegaProfile) => {
        p.revision = 'rev';
      },
    },
  } as unknown as NonNullable<typeof window.OmegaPac>;
}

function dialog() {
  return screen.getByRole('dialog');
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  setHash('');
});

describe('Profile modals', () => {
  it('New profile validates the name and creates the selected profile type', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    fireEvent.click(await screen.findByRole('button', { name: 'options_newProfile' }));

    const modal = dialog();
    expect(within(modal).getByText('options_modalHeader_newProfile')).toBeInTheDocument();
    const input = within(modal).getByLabelText('options_newProfileName');
    const create = within(modal).getByRole('button', { name: 'options_createProfile' });
    expect(create).toBeDisabled();

    fireEvent.change(input, { target: { value: 'work' } });
    expect(within(modal).getByText('options_profileNameConflict')).toBeInTheDocument();
    expect(create).toBeDisabled();

    fireEvent.change(input, { target: { value: '__reserved' } });
    expect(within(modal).getByText('options_profileNameReserved')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '_hidden' } });
    expect(within(modal).getByText('options_profileNameReserved')).toBeInTheDocument();
    expect(create).toBeDisabled();

    fireEvent.change(input, { target: { value: 'home' } });
    fireEvent.click(within(modal).getByRole('radio', { name: /options_profileTypeSwitchProfile/ }));
    fireEvent.click(create);

    await waitFor(() => expect(window.location.hash).toBe('#/profile/home'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByTestId('profile-page-placeholder')).toHaveTextContent('SwitchProfile');

    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
    const patch = target.optionsPatch.mock.calls[0][0] as Record<string, unknown[]>;
    expect(patch['+home'][0]).toMatchObject({ name: 'home', profileType: 'SwitchProfile' });
  });

  it('New profile can be cancelled without touching options', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    fireEvent.click(await screen.findByRole('button', { name: 'options_newProfile' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('options_optionsNotSaved')).not.toBeInTheDocument();
  });

  it('Clone suggests a unique copy name and copies the profile', async () => {
    const options = baseOptions();
    options['+work (copy)'] = { name: 'work (copy)', profileType: 'FixedProfile', bypassList: [] };
    const target = makeTarget(options);
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: /options_cloneProfile/ }));

    const input = within(dialog()).getByLabelText('options_renameProfileName') as HTMLInputElement;
    expect(input.value).toBe('work (copy 2)');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'options_cloneProfile' }));

    await waitFor(() =>
      expect(window.location.hash).toBe('#/profile/' + encodeURIComponent('work (copy 2)'))
    );
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
    const patch = target.optionsPatch.mock.calls[0][0] as Record<string, unknown[]>;
    expect(patch['+work (copy 2)'][0]).toMatchObject({
      name: 'work (copy 2)',
      profileType: 'FixedProfile',
      color: '#47b',
    });
  });

  it('Rename calls renameProfile and navigates to the new name', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: /options_renameProfile/ }));

    const input = within(await screen.findByRole('dialog')).getByLabelText('options_renameProfileName');
    fireEvent.change(input, { target: { value: 'auto' } });
    expect(within(dialog()).getByText('options_profileNameConflict')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'office' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'options_renameProfile' }));

    await waitFor(() => expect(target.renameProfile).toHaveBeenCalledWith('work', 'office'));
    await waitFor(() => expect(window.location.hash).toBe('#/profile/office'));
  });

  it('Rename asks to apply pending changes first', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'options_confirmDeletion' }));
    setHash('/profile/work');
    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    fireEvent.click(await screen.findByRole('button', { name: /options_renameProfile/ }));

    expect(within(dialog()).getByText('options_modalHeader_applyOptions')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('options_modalHeader_renameProfile')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'dialog_cancel' }));
    expect(target.renameProfile).not.toHaveBeenCalled();
  });

  it('Delete removes the profile, clears references in quick switch/startup and returns to /ui', async () => {
    installPacMock();
    const options = baseOptions();
    options['-startupProfileName'] = 'work';
    options['-quickSwitchProfiles'] = ['work', 'direct'];
    const target = makeTarget(options);
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: /options_deleteProfile/ }));

    const modal = dialog();
    expect(within(modal).getByText('options_deleteProfileConfirm')).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'options_deleteProfile' }));
    await waitFor(() => expect(window.location.hash).toBe('#/ui'));

    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
    const patch = target.optionsPatch.mock.calls[0][0] as Record<string, unknown>;
    expect(patch['+work']).toEqual([expect.objectContaining({ name: 'work' }), 0, 0]);
    expect(patch['-startupProfileName']).toEqual(['work', '']);
    expect(patch['-quickSwitchProfiles']).toBeDefined();
  });

  it('Delete is blocked when other profiles reference it', async () => {
    installPacMock({ '+auto': 'auto' });
    const target = makeTarget();
    renderOptions(target, '/profile/work');
    fireEvent.click(await screen.findByRole('button', { name: /options_deleteProfile/ }));

    const modal = dialog();
    expect(within(modal).getByText('options_modalHeader_cannotDeleteProfile')).toBeInTheDocument();
    expect(within(modal).getByText('auto')).toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('#/profile/work');
  });
});
