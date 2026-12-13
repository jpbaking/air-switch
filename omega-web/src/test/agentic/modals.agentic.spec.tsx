/**
 * Agent tests for omega-web/src/options/modals/* (shared helpers, ModalHost
 * dispatch, and the options modal components). Main code is correct by
 * definition: quirky behavior is asserted as-is and noted in
 * agentic-test-plan.md. Production code and user tests are never modified;
 * read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { baseOptions, makeTarget } from '../options/utils';
import type {
  OmegaCondition,
  OmegaOptions,
  OmegaProfile,
  OmegaRule,
} from '../../lib/types';
import {
  dangerText,
  stack,
  validateProfileName,
  ProfileNameField,
  trWithNodes,
} from '../../options/modals/shared';
import { ModalHost } from '../../options/modals/ModalHost';
import { ApplyOptionsConfirmModal } from '../../options/modals/ApplyOptionsConfirmModal';
import { ResetOptionsConfirmModal } from '../../options/modals/ResetOptionsConfirmModal';
import { OptionsWelcomeModal } from '../../options/modals/OptionsWelcomeModal';
import {
  RuleRemoveConfirmModal,
  formatConditionSummary,
} from '../../options/modals/RuleRemoveConfirmModal';
import { RuleResetConfirmModal } from '../../options/modals/RuleResetConfirmModal';
import { NewProfileModal } from '../../options/modals/NewProfileModal';
import { CloneProfileModal } from '../../options/modals/CloneProfileModal';
import { RenameProfileModal } from '../../options/modals/RenameProfileModal';
import { DeleteProfileModal } from '../../options/modals/DeleteProfileModal';
import { CannotDeleteProfileModal } from '../../options/modals/CannotDeleteProfileModal';
import { ReplaceProfileModal } from '../../options/modals/ReplaceProfileModal';
import {
  OptionsProvider,
  useOptions,
  MODAL_DISMISSED,
} from '../../options/OptionsContext';
import type { OptionsContextValue, ModalDescriptor } from '../../options/OptionsContext';
import { OmegaTargetProvider } from '../../lib/omegaTarget';

const workProfile: OmegaProfile = {
  name: 'work',
  profileType: 'FixedProfile',
  color: '#47b',
  bypassList: [],
};
const autoProfile: OmegaProfile = {
  name: 'auto',
  profileType: 'SwitchProfile',
  color: '#9d9',
  defaultProfileName: 'direct',
  rules: [],
};
const directProfile: OmegaProfile = { name: 'direct', profileType: 'DirectProfile' };

function dialog(): HTMLElement {
  return screen.getByRole('dialog');
}

beforeEach(() => {
  // Every `tr()` inside the modals resolves through getOmegaTarget(), which
  // reads window.OmegaTargetWeb; testGetMessage resolves messages to their keys.
  window.OmegaTargetWeb = makeTarget();
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
});

describe('shared.tsx', () => {
  it('exposes dangerText and a column stack with a default gap', () => {
    expect(dangerText).toEqual({ color: 'var(--as-danger)' });
    expect(stack()).toEqual({ display: 'flex', flexDirection: 'column', gap: 12 });
    expect(stack(4)).toEqual({ display: 'flex', flexDirection: 'column', gap: 4 });
  });

  it('validateProfileName reports required, reserved, conflict, allowName and ok', () => {
    const exists = (name: string) => name === 'work' || name === '__taken';
    expect(validateProfileName('', exists)).toBe('required');
    // Reserved wins over conflict even when the name "exists".
    expect(validateProfileName('__taken', exists)).toBe('reserved');
    expect(validateProfileName('__work', exists)).toBe('reserved');
    expect(validateProfileName('work', exists)).toBe('conflict');
    // The renamed profile's own name is not a conflict (allowName).
    expect(validateProfileName('work', exists, 'work')).toBeNull();
    expect(validateProfileName('work', exists, 'office')).toBe('conflict');
    expect(validateProfileName('home', exists)).toBeNull();
    // A name that does not exist is fine even without allowName.
    expect(validateProfileName('work', () => false)).toBeNull();
  });

  it('ProfileNameField wires label, input and onChange without an error', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ProfileNameField label="myLabel" value="abc" onChange={onChange} error={null} />
    );
    const input = screen.getByLabelText('myLabel');
    expect(input).toHaveValue('abc');
    expect(input.className).toBe('as-input');
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(container.querySelector('.as-help')).toBeNull();
    fireEvent.change(input, { target: { value: 'xyz' } });
    expect(onChange).toHaveBeenCalledWith('xyz');
  });

  it('ProfileNameField marks invalid inputs and shows each error message', () => {
    const { rerender, container } = render(
      <ProfileNameField label="lbl" value="" onChange={vi.fn()} error="required" />
    );
    const input = screen.getByLabelText('lbl');
    expect(input.className).toBe('as-input is-invalid');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('options_profileNameEmpty')).toBeInTheDocument();

    rerender(<ProfileNameField label="lbl" value="__x" onChange={vi.fn()} error="reserved" />);
    expect(screen.getByText('options_profileNameReserved')).toBeInTheDocument();

    rerender(<ProfileNameField label="lbl" value="_hidden" onChange={vi.fn()} error="conflict" />);
    expect(screen.getByText('options_profileNameConflict')).toBeInTheDocument();
    // An error suppresses the hidden-name hint even for a hidden name.
    expect(screen.queryByText('options_profileNameHidden')).toBeNull();
    expect(container.querySelectorAll('.as-help')).toHaveLength(1);
  });

  it('ProfileNameField hints hidden names only when valid and non-empty', () => {
    const { rerender, container } = render(
      <ProfileNameField label="lbl" value="_secret" onChange={vi.fn()} error={null} />
    );
    expect(screen.getByText('options_profileNameHidden')).toBeInTheDocument();

    // Empty value: no hint (the `value` operand is falsy).
    rerender(<ProfileNameField label="lbl" value="" onChange={vi.fn()} error={null} />);
    expect(container.querySelector('.as-help')).toBeNull();

    // Visible value: no hint.
    rerender(<ProfileNameField label="lbl" value="home" onChange={vi.fn()} error={null} />);
    expect(container.querySelector('.as-help')).toBeNull();
  });

  it('ProfileNameField autofocuses only when autoFocus is set', () => {
    const { unmount } = render(
      <ProfileNameField label="af" value="" onChange={vi.fn()} error={null} autoFocus />
    );
    expect(document.activeElement).toBe(screen.getByLabelText('af'));
    unmount();

    render(<ProfileNameField label="nf" value="" onChange={vi.fn()} error={null} />);
    expect(document.activeElement).not.toBe(screen.getByLabelText('nf'));
  });

  it('trWithNodes splices React nodes in place of the message substitutions', () => {
    // testGetMessage resolves to `key sub0 | sub1`, markers become nodes.
    render(
      <div data-testid="sentence">
        {trWithNodes('options_replaceProfileConfirm', [
          <b key="a">A</b>,
          <i key="b">B</i>,
        ])}
      </div>
    );
    expect(screen.getByTestId('sentence')).toHaveTextContent('options_replaceProfileConfirm A | B');
  });

  it('trWithNodes renders plain text when the translation keeps no markers', () => {
    window.OmegaTargetWeb = { ...makeTarget(), getMessage: () => '' };
    render(
      <div data-testid="sentence">{trWithNodes('someKey', [<b key="a">A</b>])}</div>
    );
    // tr() falls back to the key when the message is empty; no node is spliced.
    expect(screen.getByTestId('sentence')).toHaveTextContent('someKey');
    expect(screen.queryByText('A')).toBeNull();
  });
});

describe('ApplyOptionsConfirmModal', () => {
  function renderModal() {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <ApplyOptionsConfirmModal onClose={onClose} onDismiss={onDismiss} />
    );
    return { ...utils, onClose, onDismiss };
  }

  it('renders the confirmation copy and resolves "ok" on apply', () => {
    const { onClose, onDismiss } = renderModal();
    expect(screen.getByText('options_modalHeader_applyOptions')).toBeInTheDocument();
    expect(screen.getByText('options_applyOptionsRequired')).toBeInTheDocument();
    expect(screen.getByText('options_applyOptionsConfirm')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    expect(onClose).toHaveBeenCalledWith('ok');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancel, close button, Escape and backdrop clicks all dismiss', () => {
    const { onClose, onDismiss, container, unmount } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(3);

    const backdrop = container.querySelector('.as-modal-backdrop') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onDismiss).toHaveBeenCalledTimes(4);
    expect(onClose).not.toHaveBeenCalled();
    unmount();
  });
});

describe('ResetOptionsConfirmModal', () => {
  function renderModal() {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<ResetOptionsConfirmModal onClose={onClose} onDismiss={onDismiss} />);
    return { onClose, onDismiss };
  }

  it('renders the danger confirmation and resolves "ok" on reset', () => {
    const { onClose, onDismiss } = renderModal();
    expect(screen.getByText('options_modalHeader_resetOptions')).toBeInTheDocument();
    const body = screen.getByText('options_resetOptionsConfirm');
    expect(body).toHaveStyle({ color: 'var(--as-danger)' });
    fireEvent.click(screen.getByRole('button', { name: 'options_reset' }));
    expect(onClose).toHaveBeenCalledWith('ok');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels without resolving', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('OptionsWelcomeModal', () => {
  it('shows the normal welcome copy and resolves skip/show', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<OptionsWelcomeModal upgrade={false} onClose={onClose} onDismiss={onDismiss} />);
    expect(screen.getByText('options_modalHeader_welcome')).toBeInTheDocument();
    expect(screen.getByText('options_welcomeNormal')).toBeInTheDocument();
    expect(screen.getByText('options_welcomeNormalGuide')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_guideNext' }));
    expect(onClose).toHaveBeenCalledWith('show');
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'options_guideSkip' }));
    expect(onClose).toHaveBeenCalledWith('skip');
  });

  it('shows the upgrade copy when upgrade is true', () => {
    render(
      <OptionsWelcomeModal upgrade onClose={vi.fn()} onDismiss={vi.fn()} />
    );
    expect(screen.getByText('options_welcomeUpgrade')).toBeInTheDocument();
    expect(screen.getByText('options_welcomeUpgradeGuide')).toBeInTheDocument();
    expect(screen.queryByText('options_welcomeNormal')).toBeNull();
  });

  it('static backdrop: no close button, Escape and backdrop clicks are inert', () => {
    const onDismiss = vi.fn();
    const { container } = render(
      <OptionsWelcomeModal upgrade={false} onClose={vi.fn()} onDismiss={onDismiss} />
    );
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    const backdrop = container.querySelector('.as-modal-backdrop') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(dialog()).toBeInTheDocument();
  });
});

describe('RuleRemoveConfirmModal', () => {
  describe('formatConditionSummary', () => {
    it('formats IP conditions with and without a prefix length', () => {
      expect(formatConditionSummary({ conditionType: 'IpCondition', ip: '10.0.0.1' })).toBe(
        '10.0.0.1'
      );
      expect(
        formatConditionSummary({ conditionType: 'IpCondition', ip: '10.0.0.1', prefixLength: 24 })
      ).toBe('10.0.0.1/24');
      expect(formatConditionSummary({ conditionType: 'IpCondition' })).toBe('');
    });

    it('formats host-levels and time ranges, trimming missing bounds', () => {
      expect(
        formatConditionSummary({
          conditionType: 'HostLevelsCondition',
          minValue: 1,
          maxValue: 5,
        })
      ).toBe('1 options_hostLevelsBetween 5');
      expect(formatConditionSummary({ conditionType: 'HostLevelsCondition' })).toBe(
        'options_hostLevelsBetween'
      );
      expect(
        formatConditionSummary({ conditionType: 'TimeCondition', startHour: 9, endHour: 17 })
      ).toBe('9 options_hourBetween 17');
      expect(formatConditionSummary({ conditionType: 'TimeCondition' })).toBe(
        'options_hourBetween'
      );
    });

    it('formats weekday conditions from days or a start/end range', () => {
      expect(
        formatConditionSummary({ conditionType: 'WeekdayCondition', days: 'S--T--F' })
      ).toBe('options_weekDayShort_0, options_weekDayShort_3, options_weekDayShort_6');
      expect(
        formatConditionSummary({ conditionType: 'WeekdayCondition', days: '-------' })
      ).toBe('');
      expect(
        formatConditionSummary({
          conditionType: 'WeekdayCondition',
          startDay: 1,
          endDay: 3,
        })
      ).toBe('options_weekDayShort_1, options_weekDayShort_2, options_weekDayShort_3');
      // Only startDay without endDay selects nothing.
      expect(
        formatConditionSummary({ conditionType: 'WeekdayCondition', startDay: 1 })
      ).toBe('');
    });

    it('falls back for False/Never conditions and unknown types', () => {
      expect(
        formatConditionSummary({ conditionType: 'FalseCondition', pattern: 'kept' })
      ).toBe('kept');
      expect(formatConditionSummary({ conditionType: 'FalseCondition' })).toBe(
        'condition_details_FalseCondition'
      );
      expect(
        formatConditionSummary({ conditionType: 'NeverCondition', pattern: 'never' })
      ).toBe('never');
      expect(formatConditionSummary({ conditionType: 'NeverCondition' })).toBe(
        'condition_details_FalseCondition'
      );
      expect(
        formatConditionSummary({ conditionType: 'HostWildcardCondition', pattern: '*.corp' })
      ).toBe('*.corp');
      expect(formatConditionSummary({ conditionType: 'HostWildcardCondition' })).toBe('');
    });
  });

  function renderModal(
    rule: OmegaRule & { _savedCondition?: OmegaCondition },
    ruleProfile: OmegaProfile | undefined
  ) {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <RuleRemoveConfirmModal
        rule={rule}
        ruleProfile={ruleProfile}
        options={baseOptions() as OmegaOptions}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  it('shows the active condition, its profile and confirms removal', () => {
    const rule: OmegaRule = {
      condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' },
      profileName: 'work',
    };
    const { onClose, onDismiss } = renderModal(rule, workProfile);
    expect(screen.getByText('options_modalHeader_deleteRule')).toBeInTheDocument();
    expect(screen.getByText('options_deleteRuleConfirm')).toBeInTheDocument();
    expect(screen.getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    expect(screen.getByText('*.corp')).toBeInTheDocument();
    expect(screen.getByText('work')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule' }));
    expect(onClose).toHaveBeenCalledWith('ok');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels without closing', () => {
    const rule: OmegaRule = {
      condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' },
      profileName: 'work',
    };
    const { onClose, onDismiss } = renderModal(rule, workProfile);
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows the saved condition plus a False badge for disabled rules', () => {
    const rule: OmegaRule & { _savedCondition?: OmegaCondition } = {
      condition: { conditionType: 'FalseCondition' },
      profileName: 'work',
      _savedCondition: { conditionType: 'HostWildcardCondition', pattern: '*.saved' },
    };
    renderModal(rule, workProfile);
    expect(screen.getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    expect(screen.getByText('condition_FalseCondition')).toBeInTheDocument();
    expect(screen.getByText('*.saved')).toBeInTheDocument();
  });

  it('treats a disabled rule without a saved condition as plain False', () => {
    const rule: OmegaRule = {
      condition: { conditionType: 'FalseCondition' },
      profileName: 'work',
    };
    renderModal(rule, workProfile);
    expect(screen.getByText('condition_details_FalseCondition')).toBeInTheDocument();
    // Only the single False badge is shown (no saved condition to restore).
    expect(screen.getAllByText('condition_FalseCondition')).toHaveLength(1);
  });

  it('falls back to the rule profile name when the profile is gone', () => {
    const rule: OmegaRule = {
      condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' },
      profileName: 'ghost',
    };
    const { container } = renderModal(rule, undefined);
    expect(screen.getByText('ghost')).toBeInTheDocument();
    expect(container.querySelector('.as-profile-icon')).toBeNull();
  });
});

describe('RuleResetConfirmModal', () => {
  function renderModal(ruleProfile: OmegaProfile | undefined, ruleProfileName = 'work') {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <RuleResetConfirmModal
        ruleProfile={ruleProfile}
        ruleProfileName={ruleProfileName}
        options={baseOptions() as OmegaOptions}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  it('shows the resolved profile with an icon and resets on confirm', () => {
    const { onClose, onDismiss, container } = renderModal(workProfile);
    expect(screen.getByText('options_modalHeader_resetRules')).toBeInTheDocument();
    expect(screen.getByText('options_resetRulesConfirm')).toBeInTheDocument();
    expect(screen.getByText('work')).toBeInTheDocument();
    expect(container.querySelector('.as-profile-icon')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'options_resetRules' }));
    expect(onClose).toHaveBeenCalledWith('ok');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('falls back to the raw profile name when the profile is gone', () => {
    const { onClose, onDismiss, container } = renderModal(undefined, 'ghost');
    expect(screen.getByText('ghost')).toBeInTheDocument();
    expect(container.querySelector('.as-profile-icon')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('NewProfileModal', () => {
  const nameExists = (name: string) => name === 'work' || name === 'auto';

  function renderModal(pacProfilesUnsupported?: boolean) {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <NewProfileModal
        onClose={onClose}
        onDismiss={onDismiss}
        profileExists={nameExists}
        {...(pacProfilesUnsupported === undefined ? {} : { pacProfilesUnsupported })}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  function nameInput(): HTMLInputElement {
    return screen.getByLabelText('options_newProfileName') as HTMLInputElement;
  }

  it('starts with the name required: create disabled, no error shown until touched', () => {
    renderModal();
    expect(screen.getByRole('button', { name: 'options_createProfile' })).toBeDisabled();
    expect(screen.queryByText('options_profileNameEmpty')).toBeNull();
    expect(
      screen.getByRole('radio', { name: /options_profileTypeFixedProfile/ })
    ).toBeChecked();
  });

  it('validates duplicate, reserved and hidden names while typing', () => {
    renderModal();
    const create = screen.getByRole('button', { name: 'options_createProfile' });

    fireEvent.change(nameInput(), { target: { value: 'work' } });
    expect(screen.getByText('options_profileNameConflict')).toBeInTheDocument();
    expect(create).toBeDisabled();

    fireEvent.change(nameInput(), { target: { value: '__nope' } });
    expect(screen.getByText('options_profileNameReserved')).toBeInTheDocument();

    // Quirk (consistent with lib/profiles isValidNewProfileName): a hidden
    // "_"-prefixed name is a valid new profile name and stays enabled.
    fireEvent.change(nameInput(), { target: { value: '_secret' } });
    expect(screen.getByText('options_profileNameHidden')).toBeInTheDocument();
    expect(create).toBeEnabled();
  });

  it('creates the selected profile type on submit', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.change(nameInput(), { target: { value: 'home' } });
    fireEvent.click(screen.getByRole('radio', { name: /options_profileTypeSwitchProfile/ }));
    fireEvent.click(screen.getByRole('button', { name: 'options_createProfile' }));
    expect(onClose).toHaveBeenCalledWith({ name: 'home', profileType: 'SwitchProfile' });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels via the cancel button', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('blocks programmatic form submission while invalid and reveals the required error', () => {
    const { onClose } = renderModal();
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('options_profileNameEmpty')).toBeInTheDocument();
  });

  it('disables the PAC type and warns when pac profiles are unsupported', () => {
    renderModal(true);
    expect(
      screen.getByRole('radio', { name: /options_profileTypePacProfile/ })
    ).toBeDisabled();
    expect(screen.getByText('options_pac_profile_unsupported_moz')).toBeInTheDocument();
    expect(screen.queryByText('options_profileDescMorePacProfile')).toBeNull();
  });

  it('offers the PAC extra help when pac profiles are supported', () => {
    renderModal();
    expect(
      screen.getByRole('radio', { name: /options_profileTypePacProfile/ })
    ).toBeEnabled();
    expect(screen.getByText('options_profileDescMorePacProfile')).toBeInTheDocument();
    expect(screen.queryByText('options_pac_profile_unsupported_moz')).toBeNull();
  });
});

describe('CloneProfileModal', () => {
  const nameExists = (name: string) => name === 'work' || name === 'work (copy)';

  function renderModal(defaultName = 'work (copy)') {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(
      <CloneProfileModal
        defaultName={defaultName}
        profileExists={nameExists}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { onClose, onDismiss };
  }

  function nameInput(): HTMLInputElement {
    return screen.getByLabelText('options_renameProfileName') as HTMLInputElement;
  }

  it('flags a conflicting default name immediately and clones once unique', () => {
    const { onClose, onDismiss } = renderModal();
    expect(nameInput()).toHaveValue('work (copy)');
    expect(screen.getByText('options_profileNameConflict')).toBeInTheDocument();
    const submit = screen.getByRole('button', { name: 'options_cloneProfile' });
    expect(submit).toBeDisabled();

    fireEvent.change(nameInput(), { target: { value: 'work (copy 2)' } });
    expect(screen.queryByText('options_profileNameConflict')).toBeNull();
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(onClose).toHaveBeenCalledWith('work (copy 2)');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('accepts a non-conflicting default name without errors', () => {
    renderModal('fresh copy');
    expect(screen.queryByText('options_profileNameConflict')).toBeNull();
    expect(screen.getByRole('button', { name: 'options_cloneProfile' })).toBeEnabled();
  });

  it('reports empty and reserved names', () => {
    renderModal('fresh copy');
    fireEvent.change(nameInput(), { target: { value: '' } });
    expect(screen.getByText('options_profileNameEmpty')).toBeInTheDocument();
    fireEvent.change(nameInput(), { target: { value: '__x' } });
    expect(screen.getByText('options_profileNameReserved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'options_cloneProfile' })).toBeDisabled();
  });

  it('cancels and blocks invalid submission', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('RenameProfileModal', () => {
  const nameExists = (name: string) => name === 'work' || name === 'auto';

  function renderModal() {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(
      <RenameProfileModal
        fromName="work"
        profileExists={nameExists}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { onClose, onDismiss };
  }

  function nameInput(): HTMLInputElement {
    return screen.getByLabelText('options_renameProfileName') as HTMLInputElement;
  }

  it('starts from the current name without a conflict and renames to a free name', () => {
    const { onClose, onDismiss } = renderModal();
    expect(nameInput()).toHaveValue('work');
    expect(screen.getByRole('button', { name: 'options_renameProfile' })).toBeEnabled();
    fireEvent.change(nameInput(), { target: { value: 'office' } });
    fireEvent.click(screen.getByRole('button', { name: 'options_renameProfile' }));
    expect(onClose).toHaveBeenCalledWith('office');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('submits the unchanged name (the caller treats a no-op rename)', () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'options_renameProfile' }));
    expect(onClose).toHaveBeenCalledWith('work');
  });

  it('flags duplicates and empty names', () => {
    renderModal();
    const submit = screen.getByRole('button', { name: 'options_renameProfile' });
    fireEvent.change(nameInput(), { target: { value: 'auto' } });
    expect(screen.getByText('options_profileNameConflict')).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.change(nameInput(), { target: { value: '' } });
    expect(screen.getByText('options_profileNameEmpty')).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it('cancels and blocks invalid submission', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.change(nameInput(), { target: { value: 'auto' } });
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('DeleteProfileModal', () => {
  function renderModal() {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <DeleteProfileModal
        profile={workProfile}
        options={baseOptions() as OmegaOptions}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  it('shows the profile card and deletes on confirm', () => {
    const { onClose, onDismiss, container } = renderModal();
    expect(screen.getByText('options_modalHeader_deleteProfile')).toBeInTheDocument();
    expect(screen.getByText('options_deleteProfileConfirm')).toBeInTheDocument();
    expect(container.querySelector('.as-card .as-profile-icon')).not.toBeNull();
    expect(screen.getByText('work')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_deleteProfile' }));
    expect(onClose).toHaveBeenCalledWith('ok');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels without deleting', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CannotDeleteProfileModal', () => {
  function renderModal(refs: OmegaProfile[]) {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <CannotDeleteProfileModal
        refs={refs}
        options={baseOptions() as OmegaOptions}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  it('lists the referring profiles and only offers cancel', () => {
    const { onClose, onDismiss, container } = renderModal([autoProfile, workProfile]);
    expect(screen.getByText('options_modalHeader_cannotDeleteProfile')).toBeInTheDocument();
    expect(screen.getByText('options_profileReferredBy')).toBeInTheDocument();
    expect(screen.getByText('options_modifyReferringProfiles')).toBeInTheDocument();
    const card = container.querySelector('.as-card') as HTMLElement;
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(card.querySelectorAll('.as-profile-icon')).toHaveLength(2);
    expect(within(items[0]).getByText('auto')).toBeInTheDocument();
    expect(within(items[1]).getByText('work')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders an empty list when nothing refers to the profile', () => {
    const { container } = renderModal([]);
    expect(container.querySelectorAll('.as-card li')).toHaveLength(0);
  });
});

describe('ReplaceProfileModal', () => {
  const profiles = [workProfile, autoProfile, directProfile];

  function renderModal(fromName = 'work', toName = 'direct') {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    const utils = render(
      <ReplaceProfileModal
        fromName={fromName}
        toName={toName}
        profiles={profiles}
        options={baseOptions() as OmegaOptions}
        profileByName={(name) => profiles.find((p) => p.name === name)}
        onClose={onClose}
        onDismiss={onDismiss}
      />
    );
    return { ...utils, onClose, onDismiss };
  }

  function card(): HTMLElement {
    return document.querySelector('.as-card') as HTMLElement;
  }

  it('renders the sentence with both pickers and the from → to preview', () => {
    const { container } = renderModal();
    expect(screen.getByText('options_modalHeader_replaceProfile')).toBeInTheDocument();
    const sentence = screen.getByText(/^options_replaceProfileConfirm/);
    expect(within(sentence).getByLabelText('From profile')).toBeInTheDocument();
    expect(within(sentence).getByLabelText('To profile')).toBeInTheDocument();
    expect(card()).toHaveTextContent('work');
    expect(card()).toHaveTextContent('direct');
    const help = container.querySelector('.as-help') as HTMLElement;
    expect(help.innerHTML).toContain('<span class="as-profile-inline">work</span>');
    expect(help.innerHTML).toContain('<span class="as-profile-inline">direct</span>');
  });

  it('updates the preview when a picker changes and resolves the pair on confirm', () => {
    const { onClose, onDismiss } = renderModal();

    fireEvent.click(screen.getByLabelText('From profile'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', { name: 'auto' }));
    expect(card()).toHaveTextContent('auto');
    expect(card()).not.toHaveTextContent('work');

    fireEvent.click(screen.getByLabelText('To profile'));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('button', { name: 'work' }));
    expect(card()).toHaveTextContent('work');

    fireEvent.click(screen.getByRole('button', { name: 'options_replaceProfile' }));
    expect(onClose).toHaveBeenCalledWith({ fromName: 'auto', toName: 'work' });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels without resolving', () => {
    const { onClose, onDismiss } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_cancel' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('handles profiles that no longer exist by falling back to raw names', () => {
    const { container } = renderModal('ghost', 'phantom');
    expect(card()).toHaveTextContent('ghost');
    expect(card()).toHaveTextContent('phantom');
    const help = container.querySelector('.as-help') as HTMLElement;
    expect(help.innerHTML).toContain('ghost');
    expect(help.innerHTML).toContain('phantom');
    // The pickers fall back to the raw name when no profile matches.
    expect(screen.getByLabelText('From profile')).toHaveTextContent('ghost');
    expect(screen.getByLabelText('To profile')).toHaveTextContent('phantom');
  });
});

describe('ModalHost', () => {
  let ctx: OptionsContextValue | null = null;

  function Capture() {
    ctx = useOptions();
    return null;
  }

  function renderHost() {
    const target = makeTarget();
    window.OmegaTargetWeb = target;
    render(
      <OmegaTargetProvider target={target}>
        <OptionsProvider>
          <Capture />
          <ModalHost />
        </OptionsProvider>
      </OmegaTargetProvider>
    );
  }

  /** Opens a modal through the real context; keeps unhandled rejections away. */
  function openActive<R = unknown>(descriptor: ModalDescriptor): Promise<R> {
    let p!: Promise<R>;
    act(() => {
      p = (ctx as OptionsContextValue).openModal<R>(descriptor);
    });
    p.catch(() => {
      /* replaced or dismissed; individual tests assert what they expect */
    });
    return p;
  }

  async function waitOptions() {
    await waitFor(() => expect(ctx?.options).not.toBeNull());
  }

  beforeEach(() => {
    ctx = null;
  });

  it('renders nothing while no modal is active', async () => {
    renderHost();
    // Flush the provider's async customCss read inside act to keep output clean.
    await act(async () => {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dispatches applyOptionsConfirm and resolves "ok" on apply', async () => {
    renderHost();
    await waitOptions();
    const p = openActive<string>({ kind: 'applyOptionsConfirm' });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_applyOptions')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'options_apply' }));
    await expect(p).resolves.toBe('ok');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('dispatches resetOptionsConfirm and rejects with MODAL_DISMISSED on cancel', async () => {
    renderHost();
    const p = openActive<string>({ kind: 'resetOptionsConfirm' });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_resetOptions')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    await expect(p).rejects.toBe(MODAL_DISMISSED);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('dispatches optionsWelcome and resolves its choice', async () => {
    renderHost();
    const p = openActive<'skip' | 'show'>({ kind: 'optionsWelcome', upgrade: true });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_welcomeUpgrade')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'options_guideSkip' }));
    await expect(p).resolves.toBe('skip');
  });

  it('dispatches newProfile and rejects on cancel', async () => {
    renderHost();
    await waitOptions();
    const p = openActive({ kind: 'newProfile' });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_newProfile')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    await expect(p).rejects.toBe(MODAL_DISMISSED);
  });

  it('dispatches renameProfile with the source name', async () => {
    renderHost();
    await waitOptions();
    const p = openActive<string>({ kind: 'renameProfile', fromName: 'work' });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_renameProfile')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    await expect(p).rejects.toBe(MODAL_DISMISSED);
  });

  it('dispatches cloneProfile with the default name', async () => {
    renderHost();
    await waitOptions();
    const p = openActive<string>({ kind: 'cloneProfile', fromName: 'work', defaultName: 'work (copy)' });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_cloneProfile')).toBeInTheDocument();
    expect((within(dlg).getByLabelText('options_renameProfileName') as HTMLInputElement).value).toBe(
      'work (copy)'
    );
    fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    await expect(p).rejects.toBe(MODAL_DISMISSED);
  });

  it('dispatches deleteProfile and resolves "ok" on confirm', async () => {
    renderHost();
    await waitOptions();
    const p = openActive<string>({ kind: 'deleteProfile', profile: workProfile });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_deleteProfile')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'options_deleteProfile' }));
    await expect(p).resolves.toBe('ok');
  });

  it('dispatches cannotDeleteProfile listing the referring profiles', async () => {
    renderHost();
    await waitOptions();
    const p = openActive({ kind: 'cannotDeleteProfile', profile: workProfile, refs: [autoProfile] });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_cannotDeleteProfile')).toBeInTheDocument();
    expect(within(dlg).getByText('auto')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    await expect(p).rejects.toBe(MODAL_DISMISSED);
  });

  it('dispatches replaceProfile and resolves the picked pair', async () => {
    renderHost();
    await waitOptions();
    const p = openActive<{ fromName: string; toName: string }>({
      kind: 'replaceProfile',
      fromName: 'work',
      toName: 'direct',
    });
    const dlg = await screen.findByRole('dialog');
    expect(within(dlg).getByText('options_modalHeader_replaceProfile')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: 'options_replaceProfile' }));
    await expect(p).resolves.toEqual({ fromName: 'work', toName: 'direct' });
  });

  it('renders nothing for an unknown modal kind (default branch)', async () => {
    renderHost();
    openActive({ kind: 'notARealKind' } as unknown as ModalDescriptor);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});