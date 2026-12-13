/**
 * Agent tests for omega-web/src/options/profiles/SwitchProfileEditor.tsx and
 * SwitchRuleRow.tsx (the two largest files in the repo, kept in their own spec).
 *
 * Main code is correct by definition: quirky behavior is asserted as-is and
 * noted in agentic-test-plan.md. Production code and user tests are never
 * modified; read-only helpers are imported from src/test/options/utils.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { OmegaPacGlobal } from '../../lib/pac';
import type { OmegaCondition, OmegaOptions, OmegaRule, SwitchProfile } from '../../lib/types';
import { baseOptions, makeTarget, renderOptions, setHash, type TestTarget } from '../options/utils';
import { diffPatcher } from '../../options/OptionsContext';
import { deepClone } from '../../options/helpers';
import { moveItem, newRuleFor } from '../../options/profiles/SwitchProfileEditor';
import {
  advancedConditionTypes,
  basicConditionTypes,
  conditionHasWarning,
  conditionPlaceholders,
  expandGroups,
  getWeekdayList,
  ipConditionFromStr,
  ipConditionToStr,
  isUrlConditionType,
  isValidIpInput,
  needsAdvancedConditionTypes,
  updateDay,
  validateCondition,
} from '../../options/profiles/SwitchRuleRow';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

// Load the real OmegaPac bundle through Node's require (the package has no type declarations).
const nodeModuleId = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ nodeModuleId)) as {
  createRequire: (url: string) => (id: string) => unknown;
};
const realOmegaPac = createRequire(import.meta.url)('omega-pac/omega_pac.min.js') as OmegaPacGlobal;

beforeEach(() => {
  localStorage.clear();
  delete window.OmegaPac;
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  setHash('');
});

function switchOptions(rules?: OmegaRule[], extra: Record<string, unknown> = {}): OmegaOptions {
  const options = baseOptions();
  options['+proxy2'] = {
    name: 'proxy2',
    profileType: 'FixedProfile',
    color: '#d63',
    bypassList: [],
    fallbackProxy: { scheme: 'socks5', host: '127.0.0.1', port: 1080 },
  };
  (options['+auto'] as SwitchProfile).rules =
    rules ?? [
      { condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'work' },
      {
        condition: { conditionType: 'UrlWildcardCondition', pattern: 'http://a/*' },
        profileName: 'proxy2',
      },
      { condition: { conditionType: 'HostWildcardCondition', pattern: 'b.com' }, profileName: 'direct' },
    ];
  return { ...options, ...extra };
}

async function openEditor(options: OmegaOptions = switchOptions(), prestate = true): Promise<TestTarget> {
  const target = makeTarget(deepClone(options));
  // Pre-set the guide flag so the first-run tour does not interfere by default.
  if (prestate) await target.state('web.switchGuide', 'shown');
  renderOptions(target, '/profile/auto');
  await screen.findByTestId('switch-rules');
  return target;
}

/** Applies options and returns the resulting options (base + generated patch). */
async function applyAndGetOptions(target: TestTarget, base: OmegaOptions): Promise<OmegaOptions> {
  fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
  await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
  const calls = target.optionsPatch.mock.calls;
  const patch = calls[calls.length - 1][0];
  return diffPatcher.patch(deepClone(base), patch as never) as OmegaOptions;
}

function rulesOf(options: OmegaOptions): OmegaRule[] {
  return (options['+auto'] as SwitchProfile).rules;
}

function patterns(options: OmegaOptions): Array<string | undefined> {
  return rulesOf(options).map((r) => r.condition.pattern);
}

function pickProfile(label: string, name: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.click(
    screen.getByRole('option', { name: new RegExp(`^${name}$`) }).querySelector('button')!
  );
}

function sourceArea(): HTMLTextAreaElement {
  return screen.getByLabelText('options_profileEditSource') as HTMLTextAreaElement;
}

/** Flushes pending promise chains inside act() so async effects settle. */
async function flushPromises(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('newRuleFor and moveItem', () => {
  it('starts a default rule for an empty list', () => {
    expect(newRuleFor([], 'work')).toEqual({
      condition: { conditionType: 'HostWildcardCondition', pattern: '' },
      profileName: 'work',
    });
  });

  it('copies the last rule and clears its pattern', () => {
    const rules: OmegaRule[] = [
      { condition: { conditionType: 'HostWildcardCondition', pattern: 'a' }, profileName: 'work' },
    ];
    expect(newRuleFor(rules, 'direct')).toEqual({
      condition: { conditionType: 'HostWildcardCondition', pattern: '' },
      profileName: 'work',
    });
  });

  it('keeps pattern-less rules unchanged when copying', () => {
    const rules: OmegaRule[] = [
      { condition: { conditionType: 'TimeCondition', startHour: 1, endHour: 2 }, profileName: 'work' },
    ];
    expect(newRuleFor(rules, 'direct')).toEqual(rules[0]);
  });

  it('moves list items in place and ignores no-op/out-of-range moves', () => {
    const list = ['a', 'b', 'c', 'd'];
    moveItem(list, 0, 2);
    expect(list).toEqual(['b', 'c', 'a', 'd']);
    moveItem(list, 3, 0);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
    moveItem(list, 0, 9);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
    moveItem(list, 1, 1);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
    moveItem(list, 0, -1);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
  });
});

describe('SwitchRuleRow — condition helpers', () => {
  it('detects advanced condition types', () => {
    const rule = (conditionType: string): OmegaRule =>
      ({ condition: { conditionType }, profileName: 'work' }) as OmegaRule;
    expect(needsAdvancedConditionTypes(undefined)).toBe(false);
    expect(needsAdvancedConditionTypes([])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('TrueCondition')])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('FalseCondition')])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('HostWildcardCondition')])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('IpCondition')])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('UrlRegexCondition')])).toBe(false);
    expect(needsAdvancedConditionTypes([rule('KeywordCondition')])).toBe(true);
    expect(needsAdvancedConditionTypes([rule('HostRegexCondition')])).toBe(true);
    expect(needsAdvancedConditionTypes([rule('WeekdayCondition')])).toBe(true);
  });

  it('validates condition patterns', () => {
    expect(validateCondition({ conditionType: 'HostWildcardCondition' }, '')).toBe(false);
    expect(validateCondition({ conditionType: 'UrlRegexCondition' }, '(')).toBe(false);
    expect(validateCondition({ conditionType: 'UrlRegexCondition' }, '^a.*')).toBe(true);
    expect(validateCondition({ conditionType: 'HostWildcardCondition' }, '*.corp')).toBe(true);
  });

  it('flags host-wildcard patterns that look like URLs', () => {
    expect(conditionHasWarning({ conditionType: 'HostWildcardCondition', pattern: 'a:b' })).toBe(true);
    expect(conditionHasWarning({ conditionType: 'HostWildcardCondition', pattern: 'a/b' })).toBe(true);
    expect(conditionHasWarning({ conditionType: 'HostWildcardCondition', pattern: 'a.b' })).toBe(false);
    expect(conditionHasWarning({ conditionType: 'HostWildcardCondition' })).toBe(false);
    expect(conditionHasWarning({ conditionType: 'IpCondition', pattern: 'a/b' })).toBe(false);
  });

  it('exposes the condition type groups and placeholders', () => {
    expect(basicConditionTypes).toEqual([
      {
        group: 'default',
        types: ['HostWildcardCondition', 'IpCondition', 'UrlWildcardCondition', 'UrlRegexCondition'],
      },
    ]);
    expect(advancedConditionTypes.map((g) => g.group)).toEqual(['host', 'url', 'special']);
    expect(advancedConditionTypes.flatMap((g) => g.types)).toHaveLength(9);
    expect(isUrlConditionType).toEqual({
      UrlWildcardCondition: true,
      UrlRegexCondition: true,
    });
    expect(conditionPlaceholders['KeywordCondition']).toBe('e.g. example');
    expect(conditionPlaceholders['HostRegexCondition']).toBe('e.g. (^|\\.)example\\.com$');
  });

  it('expands condition groups into flat type entries', () => {
    const basic = expandGroups(basicConditionTypes);
    expect(basic).toHaveLength(4);
    expect(basic[0]).toEqual({ type: 'HostWildcardCondition', group: 'default' });
    const advanced = expandGroups(advancedConditionTypes);
    expect(advanced).toHaveLength(9);
    expect(advanced[4]).toEqual({ type: 'UrlWildcardCondition', group: 'url' });
    expect(advanced[6]).toEqual({ type: 'KeywordCondition', group: 'url' });
  });

  it('computes weekday lists from days strings, ranges and OmegaPac', () => {
    expect(
      getWeekdayList({ conditionType: 'WeekdayCondition', startDay: 1, endDay: 5 })
    ).toEqual([false, true, true, true, true, true, false]);
    expect(getWeekdayList({ conditionType: 'WeekdayCondition', days: '-M---F-' })).toEqual([
      false,
      true,
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(getWeekdayList({ conditionType: 'WeekdayCondition' })).toEqual(Array(7).fill(false));
    // A range with only one bound stays all-off.
    expect(getWeekdayList({ conditionType: 'WeekdayCondition', startDay: 1 })).toEqual(
      Array(7).fill(false)
    );
    window.OmegaPac = {
      Conditions: { getWeekdayList: () => [true, false] },
    } as never;
    expect(getWeekdayList({ conditionType: 'WeekdayCondition', days: 'S-----' })).toEqual([
      true,
      false,
    ]);
  });

  it('updates weekdays and switches range conditions to the days form', () => {
    const range = { conditionType: 'WeekdayCondition', startDay: 1, endDay: 5 };
    updateDay(range, 3, false);
    expect(range).toEqual({ conditionType: 'WeekdayCondition', days: '-MT-tF-' });
    const days = { conditionType: 'WeekdayCondition', days: '-M---F-' };
    updateDay(days, 0, true);
    expect(days.days).toBe('SM---F-');
  });

  it('formats IP conditions with and without OmegaPac', () => {
    expect(ipConditionToStr({ conditionType: 'IpCondition' })).toBe('');
    expect(ipConditionToStr({ conditionType: 'IpCondition', ip: '10.0.0.1' })).toBe('10.0.0.1');
    expect(
      ipConditionToStr({ conditionType: 'IpCondition', ip: '10.0.0.1', prefixLength: 8 })
    ).toBe('10.0.0.1/8');
    window.OmegaPac = {
      Conditions: { str: (condition: OmegaCondition) => `Ip: ${condition.ip}/24` },
    } as never;
    expect(ipConditionToStr({ conditionType: 'IpCondition', ip: '1.2.3.4' })).toBe('1.2.3.4/24');
    window.OmegaPac = { Conditions: { str: () => 'Ip:' } } as never;
    expect(ipConditionToStr({ conditionType: 'IpCondition', ip: '1.2.3.4' })).toBe('');
  });

  it('validates IP input with and without OmegaPac', () => {
    expect(isValidIpInput('')).toBe(false);
    expect(isValidIpInput('10.0.0.0/8')).toBe(true);
    expect(isValidIpInput('192.168.1.1')).toBe(true);
    expect(isValidIpInput('[fc00::1]')).toBe(true);
    expect(isValidIpInput('bogus')).toBe(false);
    window.OmegaPac = {
      Conditions: {
        parseIp: (value: string) =>
          value === '10.0.0.1' ? { ip: '10.0.0.1', prefixLength: 32 } : null,
      },
    } as never;
    expect(isValidIpInput('10.0.0.1')).toBe(true);
    expect(isValidIpInput('nope')).toBe(false);
  });

  it('parses IP input strings into full conditions', () => {
    expect(ipConditionFromStr('bogus')).toEqual({ conditionType: 'IpCondition' });
    expect(ipConditionFromStr('192.168.1.1')).toEqual({
      conditionType: 'IpCondition',
      ip: '192.168.1.1',
      prefixLength: 32,
    });
    expect(ipConditionFromStr('10.0.0.0/8')).toEqual({
      conditionType: 'IpCondition',
      ip: '10.0.0.0',
      prefixLength: 8,
    });
    expect(ipConditionFromStr('fc00::')).toEqual({
      conditionType: 'IpCondition',
      ip: 'fc00::',
      prefixLength: 128,
    });
    expect(ipConditionFromStr('[fc00::1]/7')).toEqual({
      conditionType: 'IpCondition',
      ip: 'fc00::1',
      prefixLength: 7,
    });
    window.OmegaPac = {
      Conditions: {
        parseIp: () => ({ ip: 'x', prefixLength: 1 }),
        fromStr: (str: string) =>
          str === 'Ip: ok'
            ? { conditionType: 'IpCondition', ip: 'ok', prefixLength: 2 }
            : null,
      },
    } as never;
    expect(ipConditionFromStr('ok')).toEqual({
      conditionType: 'IpCondition',
      ip: 'ok',
      prefixLength: 2,
    });
    // fromStr returning null falls through to the local parser.
    expect(ipConditionFromStr('10.0.0.1')).toEqual({
      conditionType: 'IpCondition',
      ip: '10.0.0.1',
      prefixLength: 32,
    });
  });
});

describe('SwitchProfileEditor rules', () => {
  it('renders every rule with type, details, result and default row', async () => {
    await openEditor();
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);
    expect(screen.getByTestId('switch-profile-editor-stub')).toBeInTheDocument();
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('HostWildcardCondition');
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('*.corp');
    expect(screen.getByRole('button', { name: 'options_resultProfile #2' })).toHaveTextContent(
      'proxy2'
    );
    expect(screen.getByRole('button', { name: 'options_switchDefaultProfile' })).toHaveTextContent(
      'direct'
    );
    // A URL condition is present, so the full-URL limitation alert is shown.
    expect(screen.getByText('condition_alert_fullUrlLimitation')).toBeInTheDocument();
    expect(document.querySelector('[data-tour="condition-type-th"]')).not.toBeNull();
    expect(document.querySelector('[data-tour="switch-rule-row-target"]')).not.toBeNull();
    expect(screen.getByTestId('switch-rules').textContent).toContain(
      'options_group_switchRules (options_profileTypeSwitchProfile)'
    );
  });

  it('hides the URL alert when no rule uses a URL condition', async () => {
    const base = switchOptions([
      { condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'work' },
    ]);
    await openEditor(base);
    expect(screen.queryByText('condition_alert_fullUrlLimitation')).not.toBeInTheDocument();
  });

  it('edits a rule pattern, condition type and result profile', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    fireEvent.change(screen.getByLabelText('options_conditionDetails #1'), {
      target: { value: '*.example.com' },
    });
    fireEvent.change(screen.getByLabelText('options_conditionType #3'), {
      target: { value: 'UrlRegexCondition' },
    });
    pickProfile('options_resultProfile #3', 'work');

    const result = await applyAndGetOptions(target, base);
    expect(rulesOf(result)[0].condition.pattern).toBe('*.example.com');
    expect(rulesOf(result)[2]).toEqual({
      condition: { conditionType: 'UrlRegexCondition', pattern: 'b.com' },
      profileName: 'work',
    });
    expect((result['+auto'] as SwitchProfile).revision).toBeDefined();
  });

  it('flags invalid regex patterns', async () => {
    await openEditor();
    fireEvent.change(screen.getByLabelText('options_conditionType #1'), {
      target: { value: 'UrlRegexCondition' },
    });
    fireEvent.change(screen.getByLabelText('options_conditionDetails #1'), {
      target: { value: '(' },
    });
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  it('adds a rule copied from the last one with an empty pattern', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('button', { name: /options_addCondition/ }));
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(4);
    const added = screen.getByLabelText('options_conditionDetails #4');
    expect(added).toHaveFocus();
    expect(added).toHaveValue('');

    // The empty (required) pattern blocks applying until it is filled in.
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();

    fireEvent.change(added, { target: { value: 'c.com' } });
    const result = await applyAndGetOptions(target, base);
    expect(rulesOf(result)[3]).toEqual({
      condition: { conditionType: 'HostWildcardCondition', pattern: 'c.com' },
      profileName: 'direct',
    });
  });

  it('adds the first rule using the default profile when the list is empty', async () => {
    const base = switchOptions([]);
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('button', { name: /options_addCondition/ }));
    const added = screen.getByLabelText('options_conditionDetails #1');
    expect(added).toHaveFocus();
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('HostWildcardCondition');
    fireEvent.change(added, { target: { value: 'first.com' } });
    const result = await applyAndGetOptions(target, base);
    expect(rulesOf(result)).toEqual([
      { condition: { conditionType: 'HostWildcardCondition', pattern: 'first.com' }, profileName: 'direct' },
    ]);
  });

  it('clones a rule right after the original and focuses it', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('button', { name: 'options_cloneRule #1' }));
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(4);
    expect(screen.getByLabelText('options_conditionDetails #2')).toHaveFocus();
    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['*.corp', '*.corp', 'http://a/*', 'b.com']);
  });

  it('reorders rules with the move up/down buttons', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    expect(screen.getByRole('button', { name: 'Move up #1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down #3' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move down #1' }));
    expect(screen.getByLabelText('options_conditionDetails #2')).toHaveValue('*.corp');
    fireEvent.click(screen.getByRole('button', { name: 'Move up #3' }));

    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['http://a/*', 'b.com', '*.corp']);
  });

  it('reorders rules with native drag and drop', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    const setData = vi.fn();
    const handle = screen.getByTestId('switch-rule-handle-2');
    fireEvent.dragStart(handle, { dataTransfer: { setData, effectAllowed: '' } });
    expect(setData).toHaveBeenCalledWith('text/plain', '2');
    expect(screen.getByTestId('switch-rule-2')).toHaveClass('is-dragging');

    const row0 = screen.getByTestId('switch-rule-0');
    fireEvent.dragEnter(row0);
    // dragOver sets dropEffect when a dataTransfer is present.
    const dataTransfer = { dropEffect: 'none' };
    const overEvent = new MouseEvent('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(overEvent, 'dataTransfer', { value: dataTransfer });
    row0.dispatchEvent(overEvent);
    expect(dataTransfer.dropEffect).toBe('move');
    // A plain dragOver without dataTransfer takes the guard's false arm.
    fireEvent.dragOver(row0);

    fireEvent.drop(row0);
    expect(screen.getByTestId('switch-rule-0')).not.toHaveClass('is-dragging');

    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['b.com', '*.corp', 'http://a/*']);
  });

  it('ends drags without moving on self-drops, dragEnd, or drops without a drag', async () => {
    const base = switchOptions();
    const target = await openEditor(base);

    // Self-drop: dragIndex === index -> no move.
    fireEvent.dragStart(screen.getByTestId('switch-rule-handle-0'));
    fireEvent.drop(screen.getByTestId('switch-rule-0'));
    // Drag end clears the dragging state.
    fireEvent.dragStart(screen.getByTestId('switch-rule-handle-1'));
    expect(screen.getByTestId('switch-rule-1')).toHaveClass('is-dragging');
    fireEvent.dragEnd(screen.getByTestId('switch-rule-handle-1'));
    expect(screen.getByTestId('switch-rule-1')).not.toHaveClass('is-dragging');
    // Drop without an active drag: dragIndex null -> no move.
    fireEvent.drop(screen.getByTestId('switch-rule-2'));

    // Nothing moved, so applying is a no-op.
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('removes a rule immediately when deletion confirmation is off', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #2' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['*.corp', 'b.com']);
  });

  it('confirms rule removal with RuleRemoveConfirmModal', async () => {
    const base = switchOptions(undefined, { '-confirmDeletion': true });
    const target = await openEditor(base);

    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #1' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('options_deleteRuleConfirm')).toBeInTheDocument();
    expect(within(dialog).getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    expect(within(dialog).getByText('*.corp')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #1' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'options_deleteRule' })
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['http://a/*', 'b.com']);
  });

  it('changes the default profile and resets all rules to it after confirmation', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    pickProfile('options_switchDefaultProfile', 'proxy2');
    expect(screen.getByRole('button', { name: 'options_switchDefaultProfile' })).toHaveTextContent(
      'proxy2'
    );

    // Dismissing the reset dialog keeps the rules untouched.
    fireEvent.click(screen.getByRole('button', { name: 'options_resetRules_help' }));
    const dismissed = screen.getByRole('dialog');
    expect(within(dismissed).getByText('options_resetRulesConfirm')).toBeInTheDocument();
    expect(within(dismissed).getByText('proxy2')).toBeInTheDocument();
    fireEvent.click(within(dismissed).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'options_resetRules_help' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'options_resetRules' })
    );

    const result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).defaultProfileName).toBe('proxy2');
    expect(rulesOf(result).map((r) => r.profileName)).toEqual(['proxy2', 'proxy2', 'proxy2']);
  });

  it('shows a notes column once a note is requested, and removes emptied notes', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    expect(screen.queryByRole('textbox', { name: 'options_ruleNote #1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_ruleNote #1' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'options_ruleNote #1' }), {
      target: { value: 'office' },
    });
    const result = await applyAndGetOptions(target, base);
    expect((rulesOf(result)[0] as OmegaRule & { note?: string }).note).toBe('office');

    // Emptying the note deletes the property again.
    target.optionsPatch.mockClear();
    fireEvent.change(screen.getByRole('textbox', { name: 'options_ruleNote #1' }), {
      target: { value: '' },
    });
    const cleared = await applyAndGetOptions(target, base);
    expect((rulesOf(cleared)[0] as OmegaRule & { note?: string }).note).toBeUndefined();
  });

  it('keeps the notes column and hides the add-note button for rules that already have notes', async () => {
    const notedRule = {
      condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' },
      profileName: 'work',
      note: 'pre',
    } as OmegaRule & { note: string };
    await openEditor(switchOptions([notedRule]));
    expect(screen.getByRole('textbox', { name: 'options_ruleNote #1' })).toHaveValue('pre');
    expect(
      screen.queryByRole('button', { name: 'options_ruleNote #1' })
    ).not.toBeInTheDocument();
  });

  it('toggles the condition type help panel and expands its groups', async () => {
    await openEditor();
    const toggle = screen.getByRole('button', { name: 'options_showConditionTypeHelp' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const help = screen.getByTestId('condition-help');
    // Basic mode has a single group, expanded by default.
    const groupButton = within(help).getByRole('button', { name: /condition_group_default/ });
    expect(groupButton).toHaveAttribute('aria-expanded', 'true');
    expect(within(help).getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    // URL condition types carry the full-URL limitation note inside the help.
    expect(help).toHaveTextContent('condition_alert_fullUrlLimitation');
    fireEvent.click(screen.getByRole('button', { name: 'dialog_close' }));
    expect(screen.queryByTestId('condition-help')).not.toBeInTheDocument();
  });

  it('switches help between advanced groups and collapses the previous one', async () => {
    await openEditor(switchOptions(undefined, { '-showConditionTypes': 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'options_showConditionTypeHelp' }));
    const help = screen.getByTestId('condition-help');
    const groupButtons = within(help).getAllByRole('button', { name: /condition_group_/ });
    expect(groupButtons).toHaveLength(3);
    expect(groupButtons[0]).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(groupButtons[1]);
    expect(groupButtons[1]).toHaveAttribute('aria-expanded', 'true');
    expect(groupButtons[0]).toHaveAttribute('aria-expanded', 'false');
    expect(within(help).getByText('condition_KeywordCondition')).toBeInTheDocument();
  });
});

describe('SwitchProfileEditor condition editors', () => {
  it('offers only basic condition types by default', async () => {
    await openEditor();
    const select = screen.getByLabelText('options_conditionType #1');
    expect(
      within(select).queryByRole('option', { name: 'condition_HostLevelsCondition' })
    ).toBeNull();
    expect(within(select).getByRole('option', { name: 'condition_IpCondition' })).toBeInTheDocument();
    expect(select.querySelectorAll('optgroup')).toHaveLength(0);
  });

  it('renders advanced selects with optgroups and an option for unknown types', async () => {
    const base = switchOptions(undefined, { '-showConditionTypes': 1 });
    const target = makeTarget(deepClone(base));
    await target.state('web.switchGuide', 'shown');
    const first = renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    const select = screen.getByLabelText('options_conditionType #1');
    expect(select.querySelectorAll('optgroup')).toHaveLength(3);
    expect(
      within(select).getByRole('option', { name: 'condition_KeywordCondition' })
    ).toBeInTheDocument();
    first.unmount();

    // A rule type outside every list still renders its own option.
    const oddBase = switchOptions();
    rulesOf(oddBase)[0].condition = { conditionType: 'NeverCondition' };
    const oddTarget = makeTarget(deepClone(oddBase));
    await oddTarget.state('web.switchGuide', 'shown');
    renderOptions(oddTarget, '/profile/auto');
    await screen.findByTestId('switch-rules');
    const oddSelect = screen.getByLabelText('options_conditionType #1');
    expect(oddSelect).toHaveValue('NeverCondition');
    expect(
      within(oddSelect).getByRole('option', { name: 'condition_NeverCondition' })
    ).toBeInTheDocument();
    // NeverCondition dims the result profile cell.
    const resultCell = screen.getByRole('button', { name: 'options_resultProfile #1' }).closest('td');
    expect(resultCell).toHaveStyle({ opacity: '0.5' });
  });

  it('switches to advanced condition types when a rule already uses one', async () => {
    const base = switchOptions();
    rulesOf(base)[0].condition = { conditionType: 'KeywordCondition', pattern: 'foo' };
    await openEditor(base);
    const select = screen.getByLabelText('options_conditionType #2');
    expect(
      within(select).getByRole('option', { name: 'condition_HostLevelsCondition' })
    ).toBeInTheDocument();
  });

  it('edits IP, host levels, time and weekday conditions in advanced mode', async () => {
    const base = switchOptions(undefined, { '-showConditionTypes': 1 });
    const target = await openEditor(base);
    const type = (i: number, value: string) =>
      fireEvent.change(screen.getByLabelText(`options_conditionType #${i}`), {
        target: { value },
      });

    type(1, 'IpCondition');
    const ip = screen.getByLabelText('options_conditionDetails #1');
    expect(ip).toHaveAttribute('placeholder', 'e.g. 10.0.0.0/8, 192.168.1.1, fc00::/7');
    expect(ip).toHaveValue('');
    fireEvent.change(ip, { target: { value: 'not-an-ip' } });
    expect(ip).toHaveAttribute('aria-invalid', 'true');
    // The draft survives while invalid.
    expect(ip).toHaveValue('not-an-ip');
    fireEvent.change(ip, { target: { value: '10.0.0.1' } });
    expect(ip).toHaveAttribute('aria-invalid', 'false');

    type(2, 'HostLevelsCondition');
    fireEvent.change(screen.getByLabelText('options_conditionDetails #2 min'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('options_conditionDetails #2 max'), {
      target: { value: '4' },
    });

    type(3, 'WeekdayCondition');
    const days = within(screen.getByRole('group', { name: 'options_conditionDetails #3' }));
    fireEvent.click(days.getByLabelText('options_weekDayShort_1'));
    fireEvent.click(days.getByLabelText('options_weekDayShort_5'));

    const conditions = rulesOf(await applyAndGetOptions(target, base)).map((r) => r.condition);
    expect(conditions[0]).toMatchObject({
      conditionType: 'IpCondition',
      ip: '10.0.0.1',
      prefixLength: 32,
    });
    expect(conditions[1]).toMatchObject({
      conditionType: 'HostLevelsCondition',
      minValue: 2,
      maxValue: 4,
    });
    expect(conditions[2]).toMatchObject({ conditionType: 'WeekdayCondition', days: '-M---F-' });
  });

  it('edits TimeCondition start and end hours', async () => {
    const base = switchOptions(
      [{ condition: { conditionType: 'TimeCondition', startHour: 1, endHour: 2 }, profileName: 'work' }],
      { '-showConditionTypes': 1 }
    );
    const target = await openEditor(base);
    const start = screen.getByLabelText('options_conditionDetails #1 start');
    const end = screen.getByLabelText('options_conditionDetails #1 end');
    expect(start).toHaveValue(1);
    expect(end).toHaveValue(2);
    fireEvent.change(start, { target: { value: '9' } });
    fireEvent.change(end, { target: { value: '17' } });
    const condition = rulesOf(await applyAndGetOptions(target, base))[0]
      .condition as Record<string, unknown>;
    expect(condition).toMatchObject({ conditionType: 'TimeCondition', startHour: 9, endHour: 17 });
  });

  it('clears numeric condition fields back to undefined', async () => {
    const base = switchOptions([
      {
        condition: { conditionType: 'HostLevelsCondition', minValue: 2, maxValue: 4 },
        profileName: 'work',
      },
    ]);
    const target = await openEditor(base);
    const min = screen.getByLabelText('options_conditionDetails #1 min');
    expect(min).toHaveValue(2);
    fireEvent.change(min, { target: { value: '' } });
    const result = await applyAndGetOptions(target, base);
    const condition = rulesOf(result)[0].condition as Record<string, unknown>;
    expect(condition.minValue).toBeUndefined();
    expect(condition.maxValue).toBe(4);
  });

  it('renders weekday checkboxes from a days string', async () => {
    const base = switchOptions([
      { condition: { conditionType: 'WeekdayCondition', days: 'SMTWTF-' }, profileName: 'work' },
    ]);
    await openEditor(base);
    const days = within(screen.getByRole('group', { name: 'options_conditionDetails #1' }));
    expect(days.getByLabelText('options_weekDayShort_0')).toBeChecked();
    expect(days.getByLabelText('options_weekDayShort_6')).not.toBeChecked();
  });

  it('disables and re-enables a rule via the toggle without losing its type or details', async () => {
    const base = switchOptions();
    const target = await openEditor(base);

    const toggle = screen.getByRole('checkbox', { name: 'Enable rule #1' });
    expect(toggle).toBeChecked();

    // Disable rule #1: the condition is snapshotted and replaced by FalseCondition.
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(screen.getByTestId('switch-rule-0')).toHaveClass('is-disabled');
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('HostWildcardCondition');
    expect(screen.getByLabelText('options_conditionType #1')).toBeDisabled();
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('*.corp');
    expect(screen.getByLabelText('options_conditionDetails #1')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'options_resultProfile #1' })).toBeDisabled();

    const disabled = await applyAndGetOptions(target, base);
    const disabledRule = rulesOf(disabled)[0] as OmegaRule & {
      _savedCondition?: OmegaCondition;
    };
    expect(disabledRule.condition.conditionType).toBe('FalseCondition');
    expect(disabledRule.condition.pattern).toBe('*.corp');
    expect(disabledRule._savedCondition).toEqual({
      conditionType: 'HostWildcardCondition',
      pattern: '*.corp',
    });

    // Re-enable rule #1 and verify full restoration.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    expect(screen.getByLabelText('options_conditionType #1')).not.toBeDisabled();
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('*.corp');
    target.optionsPatch.mockClear();
    const restored = await applyAndGetOptions(target, base);
    expect(rulesOf(restored)[0].condition).toEqual({
      conditionType: 'HostWildcardCondition',
      pattern: '*.corp',
    });
  });

  it('restores pattern-less conditions to HostWildcard when re-enabled', async () => {
    const base = switchOptions([
      { condition: { conditionType: 'FalseCondition', pattern: 'kept' }, profileName: 'work' },
    ]);
    await openEditor(base);
    // Without _savedCondition the disabled row shows the kept pattern, read-only.
    const details = screen.getByLabelText('options_conditionDetails #1');
    expect(details).toHaveValue('kept');
    expect(details).toBeDisabled();
    expect(details).toHaveAttribute('title', 'condition_details_FalseCondition');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('HostWildcardCondition');
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('kept');
  });

  it('shows the generic detail text for pattern-less FalseCondition rules', async () => {
    const base = switchOptions([
      { condition: { conditionType: 'FalseCondition' }, profileName: 'work' },
    ]);
    await openEditor(base);
    expect(screen.getByText('condition_details_FalseCondition')).toBeInTheDocument();
  });

  it('disables a pattern-less rule to a bare FalseCondition', async () => {
    const base = switchOptions([
      { condition: { conditionType: 'TimeCondition', startHour: 1, endHour: 2 }, profileName: 'work' },
    ]);
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    const disabled = await applyAndGetOptions(target, base);
    const condition = rulesOf(disabled)[0].condition as Record<string, unknown>;
    expect(condition.conditionType).toBe('FalseCondition');
    expect(Object.keys(condition)).toEqual(['conditionType']);
  });

  it('shows condition details for IP, HostLevels, Time and Weekday rules in delete confirmation', async () => {
    const base = switchOptions(
      [
        {
          condition: { conditionType: 'IpCondition', ip: '10.0.0.0', prefixLength: 8 },
          profileName: 'work',
        },
        { condition: { conditionType: 'HostLevelsCondition', minValue: 2, maxValue: 4 }, profileName: 'work' },
        { condition: { conditionType: 'TimeCondition', startHour: 9, endHour: 17 }, profileName: 'work' },
        { condition: { conditionType: 'WeekdayCondition', days: '-MTWTF-' }, profileName: 'work' },
      ],
      { '-confirmDeletion': true }
    );
    await openEditor(base);

    const expectDetailInConfirm = (rowIndex: number, expected: string) => {
      fireEvent.click(screen.getByRole('button', { name: `options_deleteRule #${rowIndex + 1}` }));
      const dlg = screen.getByRole('dialog');
      expect(within(dlg).getByText(expected)).toBeInTheDocument();
      fireEvent.click(within(dlg).getByRole('button', { name: 'dialog_cancel' }));
    };

    expectDetailInConfirm(0, '10.0.0.0/8');
    expectDetailInConfirm(1, '2 options_hostLevelsBetween 4');
    expectDetailInConfirm(2, '9 options_hourBetween 17');
    expectDetailInConfirm(
      3,
      'options_weekDayShort_1, options_weekDayShort_2, options_weekDayShort_3, options_weekDayShort_4, options_weekDayShort_5'
    );
  });

  it('adds the full-URL limitation link next to URL condition types', async () => {
    await openEditor();
    const urlSelect = screen.getByLabelText('options_conditionType #2');
    const link = urlSelect.parentElement?.querySelector('a');
    expect(link).toHaveAttribute('href', 'condition_alert_fullUrlLimitationLink');
    expect(link).toHaveAttribute(
      'title',
      'condition_alert_fullUrlLimitation'
    );
    // Non-URL types have no link.
    const plainSelect = screen.getByLabelText('options_conditionType #1');
    expect(plainSelect.parentElement?.querySelector('a')).toBeNull();
  });
});

describe('SwitchProfileEditor source mode', () => {
  it('is unavailable without OmegaPac', async () => {
    await openEditor();
    expect(screen.getByRole('button', { name: /options_profileEditSource/ })).toBeDisabled();
  });

  it('round-trips rules through the source editor', async () => {
    window.OmegaPac = realOmegaPac;
    const base = switchOptions();
    const target = await openEditor(base);
    const toggle = screen.getByRole('button', { name: /options_profileEditSource/ });

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('switch-rules')).not.toBeInTheDocument();
    const code = sourceArea().value;
    expect(code).toContain('@with result');
    expect(code).toContain('*.corp +work');
    expect(code).toContain('* +direct');
    // The help link is offered while editing source.
    const helpLink = screen.getByRole('link', { name: 'options_profileEditSourceHelp' });
    expect(helpLink).toHaveAttribute('href', 'options_profileEditSourceHelpUrl');
    expect(helpLink).toHaveAttribute('target', '_blank');

    // Leaving source mode without edits keeps the rules unchanged.
    fireEvent.click(toggle);
    expect(screen.getByTestId('switch-rules')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);

    // Edit the source and leave again: the parsed rules replace the list.
    fireEvent.click(toggle);
    fireEvent.change(sourceArea(), {
      target: {
        value: sourceArea()
          .value.replace('*.corp +work', 'Ip: 10.0.0.0/8 +work')
          .replace('* +direct', '* +work'),
      },
    });
    expect(screen.queryByTestId('source-error')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('IpCondition');
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('10.0.0.0/8');

    const result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).defaultProfileName).toBe('work');
    expect(rulesOf(result)[0]).toEqual({
      condition: { conditionType: 'IpCondition', ip: '10.0.0.0', prefixLength: 8 },
      profileName: 'work',
    });
  });

  it('commits source edits live while typing', async () => {
    window.OmegaPac = realOmegaPac;
    const base = switchOptions();
    const target = await openEditor(base);
    const toggle = screen.getByRole('button', { name: /options_profileEditSource/ });
    fireEvent.click(toggle);
    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('b.com +direct', 'b.com +work') },
    });
    // The edit is already in the options draft: leaving keeps it.
    fireEvent.click(toggle);
    expect(screen.getByLabelText('options_conditionDetails #3')).toHaveValue('b.com');
    const result = await applyAndGetOptions(target, base);
    expect(rulesOf(result)[2].profileName).toBe('work');
  });

  it('shows parse errors live and blocks leaving source mode and applying', async () => {
    window.OmegaPac = realOmegaPac;
    const base = switchOptions();
    const target = await openEditor(base);
    const toggle = screen.getByRole('button', { name: /options_profileEditSource/ });
    fireEvent.click(toggle);

    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('*.corp +work', '*.corp +nobody') },
    });
    expect(screen.getByTestId('source-error')).toHaveTextContent(
      'ruleList_error_unknownProfile nobody'
    );

    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('*.corp +nobody', 'Bogus:: x +work') },
    });
    expect(screen.getByTestId('source-error')).toHaveTextContent('ruleList_error_invalidRule');

    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('@with result', '') },
    });
    expect(screen.getByTestId('source-error')).toHaveTextContent(
      'ruleList_error_resultNotEnabled'
    );

    // A parse error blocks leaving source mode and applying.
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('recovers from a source error when the text becomes valid again', async () => {
    window.OmegaPac = realOmegaPac;
    const base = switchOptions();
    const target = await openEditor(base);
    const toggle = screen.getByRole('button', { name: /options_profileEditSource/ });
    fireEvent.click(toggle);
    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('*.corp +work', '*.corp +nobody') },
    });
    expect(screen.getByTestId('source-error')).toBeInTheDocument();

    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('*.corp +nobody', '*.corp +work') },
    });
    expect(screen.queryByTestId('source-error')).not.toBeInTheDocument();
    // The recovered text matches the rules, so nothing changed: apply is a no-op.
    fireEvent.click(toggle);
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('re-composes the source when rules change from outside the editor', async () => {
    window.OmegaPac = realOmegaPac;
    const base = switchOptions();
    const target = await openEditor(base);
    const toggle = screen.getByRole('button', { name: /options_profileEditSource/ });
    fireEvent.click(toggle);
    // Editing the source commits to the draft (making it dirty).
    fireEvent.change(sourceArea(), {
      target: { value: sourceArea().value.replace('b.com +direct', 'b.com +work') },
    });
    expect(screen.queryByTestId('source-error')).not.toBeInTheDocument();
    // Discard reverts the draft; the rules change externally, so the source
    // editor re-composes from the reverted rules.
    fireEvent.click(screen.getByRole('button', { name: 'options_discard' }));
    await waitFor(() => expect(sourceArea().value).toContain('b.com +direct'));
    expect(target).toBeDefined();
  });

  it('persists the source-mode flag to target state', async () => {
    window.OmegaPac = realOmegaPac;
    const target = await openEditor();
    const spy = vi.spyOn(target, 'state');
    fireEvent.click(screen.getByRole('button', { name: /options_profileEditSource/ }));
    expect(spy).toHaveBeenCalledWith('web._profileEditor.auto', { editSource: true });
    fireEvent.click(screen.getByRole('button', { name: /options_profileEditSource/ }));
    expect(spy).toHaveBeenCalledWith('web._profileEditor.auto', { editSource: false });
  });

  it('restores source mode from the saved editor state', async () => {
    window.OmegaPac = realOmegaPac;
    const target = makeTarget(switchOptions());
    await target.state('web.switchGuide', 'shown');
    await target.state('web._profileEditor.auto', { editSource: true });
    renderOptions(target, '/profile/auto');
    await waitFor(() => expect(sourceArea().value).toContain('*.corp +work'));
    expect(screen.queryByTestId('switch-rules')).not.toBeInTheDocument();
  });

  it('starts the switch tour for a first-time viewer with rules', async () => {
    const target = await openEditor(switchOptions(), false);
    await waitFor(() => expect(screen.getByTestId('guided-tour-switch')).toBeInTheDocument());
    expect(target).toBeDefined();
  });

  it('does not start the tour when the guide was already shown', async () => {
    await openEditor(switchOptions(), true);
    await flushPromises();
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
  });

  it('does not start the tour on first run', async () => {
    // The batch read is the boundary the editor uses; stub it so the assertion
    // is deterministic (OptionsContext's own first-run flow clears the store).
    const target = makeTarget(switchOptions());
    const realState = target.state.bind(target) as unknown as (
      ...args: unknown[]
    ) => Promise<unknown>;
    target.state = vi.fn((...args: unknown[]) => {
      if (Array.isArray(args[0])) return Promise.resolve([undefined, true]);
      return realState(...args);
    }) as unknown as typeof target.state;
    renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    await flushPromises();
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
  });

  it('does not start the tour without rules', async () => {
    const target = makeTarget(switchOptions([]));
    renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    await flushPromises();
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
  });

  it('swallows batch state read failures', async () => {
    const target = makeTarget(switchOptions());
    const realState = target.state.bind(target) as unknown as (
      ...args: unknown[]
    ) => Promise<unknown>;
    target.state = vi.fn((...args: unknown[]) => {
      if (Array.isArray(args[0])) return Promise.reject(new Error('state boom'));
      return realState(...args);
    }) as unknown as typeof target.state;
    renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    await flushPromises();
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);
  });

  it('ignores non-array batch state results', async () => {
    const target = makeTarget(switchOptions());
    const realState = target.state.bind(target) as unknown as (
      ...args: unknown[]
    ) => Promise<unknown>;
    target.state = vi.fn((...args: unknown[]) => {
      if (Array.isArray(args[0])) return Promise.resolve({ not: 'array' });
      return realState(...args);
    }) as unknown as typeof target.state;
    renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    await flushPromises();
    expect(screen.queryByTestId('guided-tour-switch')).not.toBeInTheDocument();
  });
});