import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { OmegaPacGlobal } from '../../lib/pac';
import type { OmegaOptions, OmegaRule, RuleListProfile, SwitchProfile } from '../../lib/types';
import { deepClone } from '../../options/helpers';
import { diffPatcher } from '../../options/OptionsContext';
import { moveItem, newRuleFor } from '../../options/profiles/SwitchProfileEditor';
import {
  getWeekdayList,
  ipConditionFromStr,
  needsAdvancedConditionTypes,
  updateDay,
} from '../../options/profiles/SwitchRuleRow';
import { baseOptions, makeTarget, renderOptions, setHash, type TestTarget } from '../options/utils';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

// Load the real OmegaPac bundle through Node's require (the package has no type declarations).
const nodeModuleId = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ nodeModuleId)) as {
  createRequire: (url: string) => (id: string) => unknown;
};
const realOmegaPac = createRequire(import.meta.url)('omega-pac/omega_pac.min.js') as OmegaPacGlobal;

const ATTACHED = '__ruleListOf_auto';

beforeEach(() => {
  localStorage.clear();
  delete window.OmegaPac;
});

afterEach(() => {
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  setHash('');
});

function switchOptions(extra: Partial<OmegaOptions> = {}): OmegaOptions {
  const options = baseOptions();
  options['+proxy2'] = {
    name: 'proxy2',
    profileType: 'FixedProfile',
    color: '#d63',
    bypassList: [],
    fallbackProxy: { scheme: 'socks5', host: '127.0.0.1', port: 1080 },
  };
  (options['+auto'] as SwitchProfile).rules = [
    { condition: { conditionType: 'HostWildcardCondition', pattern: '*.corp' }, profileName: 'work' },
    { condition: { conditionType: 'UrlWildcardCondition', pattern: 'http://a/*' }, profileName: 'proxy2' },
    { condition: { conditionType: 'HostWildcardCondition', pattern: 'b.com' }, profileName: 'direct' },
  ];
  return { ...options, ...extra };
}

async function openEditor(options: OmegaOptions = switchOptions()) {
  const target = makeTarget(deepClone(options));
  renderOptions(target, '/profile/auto');
  await screen.findByTestId('switch-rules');
  return target;
}

/** Applies options and returns the resulting options (base + generated patch). */
async function applyAndGetOptions(target: TestTarget, base: OmegaOptions): Promise<OmegaOptions> {
  fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
  await waitFor(() => expect(target.optionsPatch).toHaveBeenCalled());
  const patch = target.optionsPatch.mock.calls[target.optionsPatch.mock.calls.length - 1][0];
  return diffPatcher.patch(deepClone(base), patch as never) as OmegaOptions;
}

function rulesOf(options: OmegaOptions): OmegaRule[] {
  return (options['+auto'] as SwitchProfile).rules;
}

function patterns(options: OmegaOptions): Array<string | undefined> {
  return rulesOf(options).map((r) => r.condition.pattern);
}

function row(index: number) {
  return screen.getByTestId(`switch-rule-${index}`);
}

function pickProfile(label: string, name: string) {
  fireEvent.click(screen.getByRole('button', { name: label }));
  fireEvent.click(screen.getByRole('option', { name: new RegExp(`^${name}$`) }).querySelector('button')!);
}

describe('SwitchProfileEditor rules', () => {
  it('renders each rule with its condition type, details and result profile', async () => {
    await openEditor();
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);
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

  it('adds the first rule using the default profile', () => {
    expect(newRuleFor([], 'work')).toEqual({
      condition: { conditionType: 'HostWildcardCondition', pattern: '' },
      profileName: 'work',
    });
  });

  it('clones a rule right after the original', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('button', { name: 'options_cloneRule #1' }));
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
    fireEvent.dragStart(screen.getByTestId('switch-rule-handle-2'));
    expect(row(2)).toHaveClass('is-dragging');
    fireEvent.dragEnter(row(0));
    fireEvent.dragOver(row(0));
    fireEvent.drop(row(0));
    expect(row(0)).not.toHaveClass('is-dragging');

    const result = await applyAndGetOptions(target, base);
    expect(patterns(result)).toEqual(['b.com', '*.corp', 'http://a/*']);
  });

  it('moves list items in place', () => {
    const list = ['a', 'b', 'c', 'd'];
    moveItem(list, 0, 2);
    expect(list).toEqual(['b', 'c', 'a', 'd']);
    moveItem(list, 3, 0);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
    moveItem(list, 0, 9);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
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
    const base = switchOptions({ '-confirmDeletion': true });
    const target = await openEditor(base);

    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #1' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('options_deleteRuleConfirm')).toBeInTheDocument();
    expect(within(dialog).getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    expect(within(dialog).getByText('*.corp')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'dialog_cancel' }));
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #1' }));
    dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'options_deleteRule' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'options_resetRules_help' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('options_resetRulesConfirm')).toBeInTheDocument();
    expect(within(dialog).getByText('proxy2')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'options_resetRules' }));

    const result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).defaultProfileName).toBe('proxy2');
    expect(rulesOf(result).map((r) => r.profileName)).toEqual(['proxy2', 'proxy2', 'proxy2']);
  });

  it('shows a notes column once a note is requested', async () => {
    const base = switchOptions();
    const target = await openEditor(base);
    expect(screen.queryByRole('textbox', { name: 'options_ruleNote #1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'options_ruleNote #1' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'options_ruleNote #1' }), {
      target: { value: 'office' },
    });
    const result = await applyAndGetOptions(target, base);
    expect((rulesOf(result)[0] as OmegaRule & { note?: string }).note).toBe('office');
  });

  it('toggles the condition type help panel', async () => {
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'options_showConditionTypeHelp' }));
    const help = screen.getByTestId('condition-help');
    expect(within(help).getByText('condition_HostWildcardCondition')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'dialog_close' }));
    expect(screen.queryByTestId('condition-help')).not.toBeInTheDocument();
  });
});

describe('SwitchProfileEditor condition editors', () => {
  it('offers only basic condition types unless advanced ones are enabled or in use', async () => {
    await openEditor();
    const select = screen.getByLabelText('options_conditionType #1');
    expect(within(select).queryByRole('option', { name: 'condition_HostLevelsCondition' })).toBeNull();
    expect(within(select).getByRole('option', { name: 'condition_IpCondition' })).toBeInTheDocument();
  });

  it('edits IP, host levels, time and weekday conditions in advanced mode', async () => {
    const base = switchOptions({ '-showConditionTypes': 1 });
    const target = await openEditor(base);
    const type = (i: number, value: string) =>
      fireEvent.change(screen.getByLabelText(`options_conditionType #${i}`), { target: { value } });

    type(1, 'IpCondition');
    const ip = screen.getByLabelText('options_conditionDetails #1');
    fireEvent.change(ip, { target: { value: 'not-an-ip' } });
    expect(ip).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(ip, { target: { value: '10.0.0.0/8' } });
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

    fireEvent.click(screen.getByRole('button', { name: /options_addCondition/ }));
    type(4, 'TimeCondition');
    fireEvent.change(screen.getByLabelText('options_conditionDetails #4 start'), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByLabelText('options_conditionDetails #4 end'), {
      target: { value: '17' },
    });

    const conditions = rulesOf(await applyAndGetOptions(target, base)).map((r) => r.condition);
    expect(conditions[0]).toEqual({ conditionType: 'IpCondition', ip: '10.0.0.0', prefixLength: 8 });
    expect(conditions[1]).toMatchObject({ conditionType: 'HostLevelsCondition', minValue: 2, maxValue: 4 });
    expect(conditions[2]).toMatchObject({ conditionType: 'WeekdayCondition', days: '-M---F-' });
    expect(conditions[3]).toMatchObject({ conditionType: 'TimeCondition', startHour: 9, endHour: 17 });
  });

  it('switches to advanced condition types when a rule already uses one', async () => {
    const base = switchOptions();
    rulesOf(base)[0].condition = { conditionType: 'KeywordCondition', pattern: 'foo' };
    await openEditor(base);
    const select = screen.getByLabelText('options_conditionType #2');
    expect(within(select).getByRole('option', { name: 'condition_HostLevelsCondition' })).toBeInTheDocument();
    expect(needsAdvancedConditionTypes(rulesOf(base))).toBe(true);
  });

  it('converts weekday and IP conditions consistently with OmegaPac', () => {
    window.OmegaPac = realOmegaPac;
    const range = { conditionType: 'WeekdayCondition', startDay: 1, endDay: 5 };
    expect(getWeekdayList(range)).toEqual([false, true, true, true, true, true, false]);
    updateDay(range, 3, false);
    expect(range).toEqual({ conditionType: 'WeekdayCondition', days: '-MT-tF-' });
    expect(ipConditionFromStr('192.168.1.1')).toEqual({
      conditionType: 'IpCondition',
      ip: '192.168.1.1',
      prefixLength: 32,
    });
    expect(ipConditionFromStr('bogus')).toEqual({ conditionType: 'IpCondition' });
  });
});

describe('SwitchProfileEditor source mode', () => {
  function sourceArea() {
    return screen.getByLabelText('options_profileEditSource') as HTMLTextAreaElement;
  }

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

    // Leaving source mode without edits keeps the rules unchanged.
    fireEvent.click(toggle);
    expect(screen.getByTestId('switch-rules')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(3);

    fireEvent.click(toggle);
    fireEvent.change(sourceArea(), {
      target: {
        value: sourceArea()
          .value.replace('b.com +direct', 'b.com +direct\nKeyword: news +proxy2')
          .replace('* +direct', '* +work'),
      },
    });
    expect(screen.queryByTestId('source-error')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getAllByTestId(/^switch-rule-\d+$/)).toHaveLength(4);
    expect(screen.getByLabelText('options_conditionType #4')).toHaveValue('KeywordCondition');

    const result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).defaultProfileName).toBe('work');
    expect(rulesOf(result)[3]).toEqual({
      condition: { conditionType: 'KeywordCondition', pattern: 'news' },
      profileName: 'proxy2',
    });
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
    expect(screen.getByTestId('source-error')).toHaveTextContent('ruleList_error_resultNotEnabled');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'options_apply' }));
    await act(async () => {});
    expect(target.optionsPatch).not.toHaveBeenCalled();
  });

  it('restores source mode from the saved editor state', async () => {
    window.OmegaPac = realOmegaPac;
    const target = makeTarget(switchOptions());
    await target.state('web._profileEditor.auto', { editSource: true });
    renderOptions(target, '/profile/auto');
    await waitFor(() => expect(sourceArea().value).toContain('*.corp +work'));
  });

  it('disables and re-enables a rule via the toggle without losing its type or details', async () => {
    const base = switchOptions();
    const target = await openEditor(base);

    const toggle = screen.getByRole('checkbox', { name: 'Enable rule #1' });
    expect(toggle).toBeChecked();

    // Disable rule #1
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    // Saved type and pattern remain visible (disabled)
    expect(screen.getByLabelText('options_conditionType #1')).toHaveValue('HostWildcardCondition');
    expect(screen.getByLabelText('options_conditionType #1')).toBeDisabled();
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('*.corp');
    expect(screen.getByLabelText('options_conditionDetails #1')).toBeDisabled();

    let result = await applyAndGetOptions(target, base);
    const disabledRule = (result['+auto'] as SwitchProfile).rules[0] as OmegaRule & {
      _savedCondition?: { conditionType: string; pattern?: string };
    };
    expect(disabledRule.condition.conditionType).toBe('FalseCondition');
    expect(disabledRule._savedCondition).toEqual({
      conditionType: 'HostWildcardCondition',
      pattern: '*.corp',
    });

    // Re-enable rule #1 and verify full restoration
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    expect(screen.getByLabelText('options_conditionType #1')).not.toBeDisabled();
    expect(screen.getByLabelText('options_conditionDetails #1')).toHaveValue('*.corp');
    target.optionsPatch.mockClear();
    result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).rules[0].condition).toEqual({
      conditionType: 'HostWildcardCondition',
      pattern: '*.corp',
    });
  });

  it('keeps a disabled IP rule intact through source mode', async () => {
    window.OmegaPac = realOmegaPac;
    const ip = { conditionType: 'IpCondition', ip: '10.0.0.0', prefixLength: 8 };
    const base = switchOptions({
      '+auto': {
        name: 'auto', profileType: 'SwitchProfile', color: '#9d9', defaultProfileName: 'direct',
        rules: [{ condition: ip, profileName: 'work' }],
      },
    });
    const target = await openEditor(base);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    const source = screen.getByRole('button', { name: /options_profileEditSource/ });
    fireEvent.click(source);
    expect(sourceArea().value).toContain('Disabled: Ip: 10.0.0.0/8 +work');
    fireEvent.click(source);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #1' }));
    fireEvent.click(screen.getByRole('button', { name: /options_addCondition/ }));
    const result = await applyAndGetOptions(target, base);
    expect((result['+auto'] as SwitchProfile).rules[0].condition).toEqual(ip);
  });

  it('shows condition details for IP, HostLevels, Time, Weekday and disabled rules in delete confirmation', async () => {
    const base = switchOptions({
      '-confirmDeletion': true,
      '-showConditionTypes': 1,
      '+auto': {
        name: 'auto',
        profileType: 'SwitchProfile',
        color: '#9d9',
        defaultProfileName: 'direct',
        rules: [
          { condition: { conditionType: 'IpCondition', ip: '10.0.0.0', prefixLength: 8 }, profileName: 'work' },
          { condition: { conditionType: 'HostLevelsCondition', minValue: 2, maxValue: 4 }, profileName: 'work' },
          { condition: { conditionType: 'TimeCondition', startHour: 9, endHour: 17 }, profileName: 'work' },
          { condition: { conditionType: 'WeekdayCondition', days: '-MTWTF-' }, profileName: 'work' },
        ],
      },
    });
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
    expectDetailInConfirm(3, 'options_weekDayShort_1, options_weekDayShort_2, options_weekDayShort_3, options_weekDayShort_4, options_weekDayShort_5');
  });
});
