/**
 * Agent tests for omega-web/src/options/OptionsApp.tsx (shell wiring,
 * navigation, sidebar, dirty indicator, toasts) and GuidedTour.tsx (tour
 * steps, placements, retries, stop paths). Main code is correct by
 * definition: quirky behavior is asserted as-is and noted in
 * agentic-test-plan.md. Production code and user tests are never modified;
 * read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makeTarget, renderOptions, setHash, type TestTarget } from '../options/utils';
import { OmegaTargetProvider } from '../../lib/omegaTarget';
import OptionsAppDefault, { OptionsApp } from '../../options/OptionsApp';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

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

function navTo(path: string) {
  act(() => {
    window.location.hash = '#' + path;
  });
}

/** Rect stubs let GuidedTour measure non-zero targets in jsdom. */
interface StubRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

let stubRect: StubRect | null = null;
const scrollSpy = vi.fn();
const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const originalScrollIntoView = (Element.prototype as unknown as { scrollIntoView?: unknown })
  .scrollIntoView;

function installRectStub(rect: StubRect): void {
  stubRect = rect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const current = stubRect;
    if (!current) return new DOMRect(0, 0, 0, 0);
    return new DOMRect(current.left, current.top, current.width, current.height);
  };
  (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scrollSpy;
}

function restorePrototypeStubs(): void {
  stubRect = null;
  Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  if (originalScrollIntoView === undefined) {
    delete (Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
  } else {
    (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView =
      originalScrollIntoView;
  }
}

/** Reports 0 for innerWidth/innerHeight and returns a restore function. */
function stubViewportSize(width: number, height: number): () => void {
  const widthDesc = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  const heightDesc = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  return () => {
    if (widthDesc) Object.defineProperty(window, 'innerWidth', widthDesc);
    else delete (window as { innerWidth?: unknown }).innerWidth;
    if (heightDesc) Object.defineProperty(window, 'innerHeight', heightDesc);
    else delete (window as { innerHeight?: unknown }).innerHeight;
  };
}

function popover(): HTMLElement {
  return screen.getByRole('region', { name: 'options_welcomeTitle' });
}

/** Welcome modal -> "show" -> the 4-step options tour is running. */
async function startOptionsTour(target: TestTarget = makeTarget()) {
  await target.state('firstRun', 'new');
  const view = renderOptions(target, '/ui');
  expect(await screen.findByText('options_welcomeNormal')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
  await screen.findByTestId('guided-tour-options');
  return view;
}

beforeEach(() => {
  memoryStorage.clear();
  scrollSpy.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  delete (globalThis as { browser?: unknown }).browser;
  setHash('');
  restorePrototypeStubs();
});

describe('OptionsApp: shell layout', () => {
  it('shows a loading shell until the background delivers options', () => {
    const target = makeTarget();
    target.options = null;
    const { container } = renderOptions(target, '/ui');
    const loading = container.querySelector('.as-options-loading');
    expect(loading).not.toBeNull();
    expect(loading).toHaveAttribute('aria-busy', 'true');
  });

  it('renders grouped navigation with sorted profiles, active link and new-profile button', async () => {
    renderOptions(makeTarget(), '/ui');

    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByText('options_navHeader_setting')).toBeInTheDocument();
    expect(within(nav).getByText('options_navHeader_profiles')).toBeInTheDocument();
    expect(within(nav).getByText('options_navHeader_actions')).toBeInTheDocument();

    const simpleLinks: Array<[string, string]> = [
      ['options_tab_ui', '/ui'],
      ['options_tab_general', '/general'],
      ['options_tab_importExport', '/io'],
      ['options_theme', '/theme'],
      ['options_builtin', '/builtin'],
    ];
    for (const [name, path] of simpleLinks) {
      expect(within(nav).getByRole('link', { name })).toHaveAttribute('href', '#' + path);
    }

    const profileLinks = within(nav)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('href')?.startsWith('#/profile/'));
    // FixedProfile sorts before SwitchProfile (profileOrder).
    expect(profileLinks.map((a) => a.textContent)).toEqual(['work', 'auto']);
    expect(profileLinks[0]).toHaveAttribute('data-profile-type', 'FixedProfile');
    expect(profileLinks[1]).toHaveAttribute('data-profile-type', 'SwitchProfile');
    expect(profileLinks[0]).toHaveAttribute('href', '#/profile/work');

    expect(within(nav).getByRole('link', { name: 'options_tab_ui' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    const newProfileButton = within(nav).getByRole('button', { name: 'options_newProfile' });
    expect(newProfileButton).toHaveAttribute('data-tour', 'nav-new-profile');

    // Brand without an experimental browser carries no badge.
    const brand = document.querySelector('.as-sidebar-brand-link')!;
    expect(brand).toHaveAttribute('href', '#/about');
    expect(brand).toHaveAttribute('title', 'about_title');
    expect(brand.querySelector('img.as-sidebar-brand-logo')).toHaveAttribute(
      'src',
      'img/icons/omega-action.svg'
    );
    expect(brand).toHaveTextContent('AirSwitch');
    expect(document.querySelector('.as-badge-danger')).toBeNull();
  });

  it('renders every route page and falls back to about for unknown hashes', async () => {
    renderOptions(makeTarget(), '/ui');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 })
    ).toBeInTheDocument();

    navTo('/general');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_general', level: 2 })
    ).toBeInTheDocument();

    navTo('/io');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_importExport', level: 2 })
    ).toBeInTheDocument();

    navTo('/theme');
    expect(await screen.findByRole('heading', { name: 'Theme', level: 2 })).toBeInTheDocument();

    navTo('/builtin');
    expect(
      await screen.findByRole('heading', { name: 'options_builtinProfile', level: 2 })
    ).toBeInTheDocument();

    navTo('/profile/work');
    expect(await screen.findByTestId('profile-page-placeholder')).toHaveTextContent(
      'FixedProfile'
    );

    navTo('/about');
    expect(
      await screen.findByRole('heading', { name: 'about_title', level: 2 })
    ).toBeInTheDocument();

    navTo('/nope');
    expect(
      await screen.findByRole('heading', { name: 'about_title', level: 2 })
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('#/about');
  });

  it('restores lastUrl on an empty hash and records every route change', async () => {
    const target = makeTarget();
    target.lastUrl('/theme');
    renderOptions(target, '');
    expect(await screen.findByRole('heading', { name: 'Theme', level: 2 })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/theme');

    navTo('/general');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_general', level: 2 })
    ).toBeInTheDocument();
    expect(target.lastUrl()).toBe('/general');
  });

  it('blocks leaving with an invalid form, toasts, and force-dismisses the toast', async () => {
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });

    const invalid = document.createElement('input');
    invalid.className = 'is-invalid';
    document.querySelector('.as-main')!.appendChild(invalid);

    navTo('/general');
    await waitFor(() => expect(window.location.hash).toBe('#/ui'));
    expect(
      screen.getByRole('heading', { name: 'options_tab_ui', level: 2 })
    ).toBeInTheDocument();
    expect(screen.getByText('options_formInvalid')).toBeInTheDocument();
    expect(document.activeElement).toBe(invalid);

    // The toast dismiss button force-hides even inside the 1s gate.
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByText('options_formInvalid')).toBeNull());

    // With the invalid field gone, leaving works.
    invalid.remove();
    navTo('/general');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_general', level: 2 })
    ).toBeInTheDocument();
  });

  it('shows the dirty indicator, applies the delta and discards changes', async () => {
    const target = makeTarget();
    renderOptions(target, '/ui');
    const checkbox = await screen.findByRole('checkbox', { name: 'options_confirmDeletion' });

    expect(screen.queryByText('options_optionsNotSaved')).not.toBeInTheDocument();
    const discardButton = screen.getByRole('button', { name: 'options_discard' });
    expect(discardButton).toBeDisabled();
    expect(screen.getByRole('button', { name: 'options_apply' })).not.toHaveClass(
      'as-btn-success'
    );

    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByText('options_optionsNotSaved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'options_apply' })).toHaveClass('as-btn-success');
    expect(discardButton).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await waitFor(() => expect(target.optionsPatch).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('options_saveSuccess')).toBeInTheDocument();

    fireEvent.click(discardButton);
    await waitFor(() => expect(screen.queryByText('options_optionsNotSaved')).toBeNull());
    expect(discardButton).toBeDisabled();
    expect(checkbox).not.toBeChecked();
  });

  it('marks the brand experimental when the browser registers proxy scripts', async () => {
    (globalThis as { browser?: unknown }).browser = { proxy: { register: vi.fn() } };
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });

    const badge = document.querySelector('.as-sidebar-brand-link .as-badge.as-badge-danger');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('options_experimental_badge');
  });

  it('creates a profile from the sidebar new-profile modal', async () => {
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });

    fireEvent.click(screen.getByRole('button', { name: 'options_newProfile' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('options_newProfileName'), {
      target: { value: 'fresh' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'options_createProfile' }));

    await waitFor(() => expect(window.location.hash).toBe('#/profile/fresh'));
    const newLink = await screen.findByRole('link', { name: 'fresh' });
    expect(newLink).toHaveAttribute('href', '#/profile/fresh');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancels the new-profile modal without navigating', async () => {
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });

    fireEvent.click(screen.getByRole('button', { name: 'options_newProfile' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'dialog_cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.hash).toBe('#/ui');
  });

  it('toggles the mobile drawer via button, backdrop and nav link', async () => {
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });
    const aside = document.querySelector('.as-sidebar')!;
    const backdrop = document.querySelector('.as-sidebar-backdrop')!;

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(aside.className).toContain('is-open');
    expect(backdrop.className).toContain('is-open');
    expect(screen.getByRole('button', { name: 'Close navigation' })).toBeInTheDocument();

    fireEvent.click(backdrop);
    expect(aside.className).not.toContain('is-open');

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(aside.className).toContain('is-open');
    fireEvent.click(screen.getByRole('link', { name: 'options_tab_general' }));
    expect(aside.className).not.toContain('is-open');
  });

  it('passes OptionsApp props through (navigate) and exports the app as default', async () => {
    expect(OptionsAppDefault).toBe(OptionsApp);

    const target = makeTarget();
    await target.state('firstRun', 'new');
    window.OmegaTargetWeb = target;
    const navigate = vi.fn();
    render(
      <OmegaTargetProvider target={target}>
        <OptionsApp navigate={navigate} alertTimeout={3000} />
      </OmegaTargetProvider>
    );

    expect(await screen.findByText('options_welcomeNormal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/profile/work'));
  });
});

describe('GuidedTour: options tour', () => {
  it('runs the 4-step tour with spotlight cut-outs and placement styles', async () => {
    installRectStub({ top: 40, left: 60, width: 120, height: 30 });
    await startOptionsTour();

    expect(screen.getByText('1 / 4')).toBeInTheDocument();
    expect(screen.getByText('options_guide_fixedProfileStep')).toBeInTheDocument();

    // Stubbed non-zero rect: spotlight + four cut-out scrims.
    const tour = screen.getByTestId('guided-tour-options');
    const spotlight = tour.querySelector<HTMLElement>('.as-tour-spotlight');
    expect(spotlight).not.toBeNull();
    expect(tour.querySelectorAll('.as-tour-scrim')).toHaveLength(4);
    expect(spotlight).toHaveStyle({ top: '36px', left: '56px', width: '128px', height: '38px' });

    // Placement 'right': left = 60+120+14 = 194; top = 40+15-80 = -25 -> clamped to 14.
    expect(popover()).toHaveStyle({ top: '14px', left: '194px', width: '340px' });
    expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
    expect(screen.getByRole('button', { name: 'options_guideSkip' })).toBeInTheDocument();

    // Step 2, placement 'top': top = 300-160-14 = 126; left = 100+100-170 = 30.
    installRectStub({ top: 300, left: 100, width: 200, height: 50 });
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('2 / 4')).toBeInTheDocument();
    expect(screen.getByText('options_guide_fixedServersStep')).toBeInTheDocument();
    expect(popover()).toHaveStyle({ top: '126px', left: '30px', width: '340px' });

    // Step 3, placement 'right': left = 600+80+14 = 694 -> clamped to 670.
    installRectStub({ top: 100, left: 600, width: 80, height: 20 });
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('3 / 4')).toBeInTheDocument();
    expect(screen.getByText('options_guide_autoSwitchProfileStep')).toBeInTheDocument();
    expect(popover()).toHaveStyle({ top: '30px', left: '670px', width: '340px' });

    // Step 4 is final: no skip button, done button ends the tour.
    installRectStub({ top: 80, left: 90, width: 100, height: 26 });
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('4 / 4')).toBeInTheDocument();
    expect(screen.getByText('options_guide_addMoreProfilesStep')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'options_guideDone' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'options_guideSkip' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideDone' }));
    expect(screen.queryByTestId('guided-tour-options')).toBeNull();
  });

  it('flips a top popover below the target when there is no room above', async () => {
    installRectStub({ top: 40, left: 60, width: 120, height: 30 });
    await startOptionsTour();

    // Step 2 with top=20: 20-160-14 = -154 < MARGIN -> flip to 20+50+14 = 84.
    installRectStub({ top: 20, left: 100, width: 200, height: 50 });
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('options_guide_fixedServersStep')).toBeInTheDocument();
    expect(popover()).toHaveStyle({ top: '84px', left: '30px', width: '340px' });
  });

  it('clamps the popover into the viewport on both axes', async () => {
    // Right placement far right (left clamps to 1024-340-14) and near the top.
    installRectStub({ top: 2, left: 900, width: 100, height: 30 });
    await startOptionsTour();
    // left = 900+100+14 = 1014 -> 670; top = 2+15-80 = -63 -> 14.
    expect(popover()).toHaveStyle({ top: '14px', left: '670px', width: '340px' });
  });

  it('falls back to a 1024x768 viewport when the window reports no size', async () => {
    const restore = stubViewportSize(0, 0);
    try {
      installRectStub({ top: 40, left: 60, width: 120, height: 30 });
      await startOptionsTour();
      // vw/vh fall back to 1024/768, so the clamps match the default viewport:
      // left = 60+120+14 = 194; top = 40+15-80 = -25 -> 14.
      expect(popover()).toHaveStyle({ top: '14px', left: '194px', width: '340px' });
    } finally {
      restore();
    }
  });

  it('falls back to a full scrim when the target has a zero rect', async () => {
    // No rect stub: jsdom reports 0x0 rects, so no spotlight is drawn.
    await startOptionsTour();
    const tour = screen.getByTestId('guided-tour-options');
    expect(tour.querySelector('.as-tour-spotlight')).toBeNull();
    expect(tour.querySelectorAll('.as-tour-scrim')).toHaveLength(1);
  });

  it('stops the tour on Escape, the close button and the skip button', async () => {
    // Escape closes the tour.
    const escapeView = await startOptionsTour();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('guided-tour-options')).toBeNull();
    escapeView.unmount();

    // The close (X) button stops the tour.
    const closeView = await startOptionsTour();
    fireEvent.click(screen.getByRole('button', { name: 'Close walkthrough' }));
    expect(screen.queryByTestId('guided-tour-options')).toBeNull();
    closeView.unmount();

    // Skip stops the tour.
    const skipView = await startOptionsTour();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideSkip' }));
    expect(screen.queryByTestId('guided-tour-options')).toBeNull();
    skipView.unmount();
  });

  it('re-measures the target on window resize and scroll', async () => {
    installRectStub({ top: 40, left: 60, width: 120, height: 30 });
    await startOptionsTour();
    const tour = screen.getByTestId('guided-tour-options');
    expect(tour.querySelector<HTMLElement>('.as-tour-spotlight')).toHaveStyle({
      top: '36px',
    });

    installRectStub({ top: 240, left: 60, width: 120, height: 30 });
    fireEvent(window, new Event('resize'));
    expect(tour.querySelector<HTMLElement>('.as-tour-spotlight')).toHaveStyle({
      top: '236px',
    });

    installRectStub({ top: 440, left: 60, width: 120, height: 30 });
    fireEvent(window, new Event('scroll'));
    expect(tour.querySelector<HTMLElement>('.as-tour-spotlight')).toHaveStyle({
      top: '436px',
    });
  });

  it('retries missing targets through requestAnimationFrame then uses a full scrim', async () => {
    const target = makeTarget();
    renderOptions(target, '/profile/auto');
    const tour = await screen.findByTestId('guided-tour-switch');
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    // Leave the profile page so the next step's target is missing.
    navTo('/ui');
    expect(
      await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 })
    ).toBeInTheDocument();

    const rafQueue: FrameRequestCallback[] = [];
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        rafQueue.push(cb);
        return rafQueue.length;
      });

    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('options_guide_conditionTypeStep')).toBeInTheDocument();
    // The first measure scheduled one retry frame.
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Drive the retry queue to completion (15 attempts max).
    let drained = 0;
    while (rafQueue.length > 0 && drained < 30) {
      const cb = rafQueue.shift()!;
      drained++;
      act(() => {
        cb(0);
      });
    }
    expect(rafSpy).toHaveBeenCalledTimes(15);
    expect(drained).toBe(15);

    // Retries exhausted: full scrim, no spotlight, tour still usable.
    expect(screen.getByTestId('guided-tour-switch')).toBeInTheDocument();
    expect(screen.queryByTestId('guided-tour-switch')!.querySelector('.as-tour-spotlight')).toBeNull();
    expect(screen.queryByTestId('guided-tour-switch')!.querySelectorAll('.as-tour-scrim')).toHaveLength(1);
    expect(tour).toBeInTheDocument();
  });
});

describe('GuidedTour: switch tour', () => {
  it('runs the 5-step switch tour with bottom placement and a top-right final popover', async () => {
    renderOptions(makeTarget(), '/profile/auto');
    await screen.findByTestId('guided-tour-switch');
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_conditionStep')).toBeInTheDocument();

    // Bottom placement: top = 100+40+14 = 154; left = 200+200-170 = 230.
    installRectStub({ top: 100, left: 200, width: 400, height: 40 });
    fireEvent(window, new Event('resize'));
    expect(popover()).toHaveStyle({ top: '154px', left: '230px', width: '340px' });

    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_conditionTypeStep')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_conditionProfileStep')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_switchDefaultStep')).toBeInTheDocument();

    // Final step has no selector: top-right popover and a full scrim.
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_applySwitchProfileStep')).toBeInTheDocument();
    expect(popover()).toHaveStyle({ top: '20px', right: '20px', width: '340px' });
    const tour = screen.getByTestId('guided-tour-switch');
    expect(tour.querySelector('.as-tour-spotlight')).toBeNull();
    expect(tour.querySelectorAll('.as-tour-scrim')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'options_guideDone' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_guideDone' }));
    expect(screen.queryByTestId('guided-tour-switch')).toBeNull();
  });

  it('resets the step index when a different tour starts', async () => {
    const target = makeTarget();
    await startOptionsTour(target);
    // Advance to the final options step.
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(screen.getByText('4 / 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_guideDone' }));
    await waitFor(() => expect(screen.queryByTestId('guided-tour-options')).toBeNull());

    // Visiting the switch profile starts the switch tour at step 1 again.
    navTo('/profile/auto');
    await screen.findByTestId('guided-tour-switch');
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    expect(screen.getByText('options_guide_conditionStep')).toBeInTheDocument();
  });

  it('renders no tour layer without an active tour', async () => {
    renderOptions(makeTarget(), '/ui');
    await screen.findByRole('heading', { name: 'options_tab_ui', level: 2 });
    expect(document.querySelector('.as-tour-layer')).toBeNull();
  });
});