import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { makeTarget, renderOptions, setHash } from './utils';
import { parsePath, resolveInitialPath } from '../../options/router';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

function navTo(path: string) {
  act(() => {
    window.location.hash = '#' + path;
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  setHash('');
});

describe('router helpers', () => {
  it('parses all legacy hash routes including encoded profile names', () => {
    for (const name of ['ui', 'general', 'io', 'theme', 'builtin', 'about']) {
      expect(parsePath('/' + name)).toEqual({ name, path: '/' + name });
    }
    expect(parsePath('/profile/' + encodeURIComponent('my proxy/1'))).toMatchObject({
      name: 'profile',
      profileName: 'my proxy/1',
    });
    expect(parsePath('/nope')).toBeNull();
  });

  it('restores lastUrl for an empty hash and falls back to /about', () => {
    expect(resolveInitialPath('', () => '/io')).toBe('/io');
    expect(resolveInitialPath('#', () => undefined)).toBe('/about');
    expect(resolveInitialPath('#/bogus', () => '/io')).toBe('/about');
    expect(resolveInitialPath('#/theme', () => '/io')).toBe('/theme');
  });
});

describe('Options shell', () => {
  it('renders grouped navigation with sorted profiles and switches routes on hash change', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');

    expect(await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByText('options_navHeader_setting')).toBeInTheDocument();
    expect(within(nav).getByText('options_navHeader_profiles')).toBeInTheDocument();
    expect(within(nav).getByText('options_navHeader_actions')).toBeInTheDocument();

    const profileLinks = within(nav)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('#/profile/'));
    // FixedProfile sorts before SwitchProfile (profileOrder)
    expect(profileLinks.map((a) => a.textContent)).toEqual(['work', 'auto']);
    expect(within(nav).getByRole('link', { name: 'options_tab_ui' })).toHaveAttribute(
      'aria-current',
      'page'
    );

    navTo('/general');
    expect(await screen.findByRole('heading', { name: 'options_tab_general', level: 2 })).toBeInTheDocument();
    expect(target.lastUrl()).toBe('/general');

    navTo('/profile/work');
    expect(await screen.findByTestId('profile-page-placeholder')).toHaveTextContent('FixedProfile');

    navTo('/does-not-exist');
    expect(await screen.findByRole('heading', { name: 'about_title', level: 2 })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/about');
  });

  it('restores the last visited url when opened without a hash', async () => {
    const target = makeTarget();
    target.lastUrl('/theme');
    renderOptions(target, '');
    expect(await screen.findByRole('heading', { name: 'Theme', level: 2 })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/theme');
  });

  it('applies the jsondiffpatch delta and shows a success toast', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    const checkbox = await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });

    expect(screen.queryByText('options_optionsNotSaved')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'options_discard' })).toBeDisabled();

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByText('options_optionsNotSaved')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalledTimes(1));
    expect(target.optionsPatch.mock.calls[0][0]).toEqual({ '-confirmDeletion': [false, true] });
    expect(await screen.findByText('options_saveSuccess')).toBeInTheDocument();
  });

  it('does not submit a patch when nothing changed', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await Promise.resolve();
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('discards unsaved changes back to the loaded options', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    const checkbox = await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'options_discard' }));
    expect(checkbox).not.toBeChecked();
    expect(screen.queryByText('options_optionsNotSaved')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'options_discard' })).toBeDisabled();
  });

  it('guards unload only while options are dirty', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    const checkbox = await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });

    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    fireEvent.click(checkbox);
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('replaces local state when the background pushes new options', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    const checkbox = await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });
    expect(checkbox).not.toBeChecked();
    target.options = { ...target.options, '-confirmDeletion': true };
    await act(async () => {
      await target.refresh();
    });
    expect(checkbox).toBeChecked();
    expect(screen.queryByText('options_optionsNotSaved')).not.toBeInTheDocument();
  });

  it('shows the welcome modal on first run and runs the 4-step options walkthrough', async () => {
    const target = makeTarget();
    await target.state('firstRun', 'new');
    renderOptions(target, '/ui');
    expect(await screen.findByText('options_welcomeNormal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    await waitFor(() => expect(window.location.hash).toBe('#/profile/work'));
    expect(await target.state('firstRun')).toBe('');

    expect(await screen.findByTestId('guided-tour-options')).toBeInTheDocument();
    expect(screen.getByText('options_guide_fixedProfileStep')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('options_guide_fixedServersStep')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('options_guide_autoSwitchProfileStep')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('options_guide_addMoreProfilesStep')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideDone' }));
    expect(screen.queryByTestId('guided-tour-options')).not.toBeInTheDocument();
  });

  it('starts the switch profile walkthrough on first visit when rules exist', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/auto');
    expect(await screen.findByTestId('guided-tour-switch')).toBeInTheDocument();
    expect(screen.getByText('options_guide_conditionStep')).toBeInTheDocument();
    expect(await target.state('web.switchGuide')).toBe('shown');
    fireEvent.click(screen.getByRole('button', { name: 'options_guideSkip' }));
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
  });

  it('routes legacy #! hashbang and query deep links', async () => {
    const target = makeTarget();
    const { unmount } = renderOptions(target, '!/general');
    expect(await screen.findByRole('heading', { name: 'options_tab_general' })).toBeInTheDocument();
    unmount();

    renderOptions(target, '!/profile/work?help=condition');
    expect(await screen.findByTestId('profile-page-placeholder')).toBeInTheDocument();
  });
});
