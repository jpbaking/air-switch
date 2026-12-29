import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronsUp,
  FileCode,
  HelpCircle,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import { Button, Card, InputWithClear, ProfileSelect } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import { getOmegaPac } from '../../lib/pac';
import { useOmegaTarget } from '../../lib/omegaTarget';
import type { OmegaRule, SwitchProfile } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { deepClone, profileByName } from '../helpers';
import { RuleRemoveConfirmModal } from '../modals/RuleRemoveConfirmModal';
import { RuleResetConfirmModal } from '../modals/RuleResetConfirmModal';
import { findHiddenRules } from './hiddenRules';
import { RuleTester } from './RuleTester';
import {
  getSwitchyRuleList,
  parseOmegaRules,
  type RuleParseError,
} from './switchyRules';
import { validResultProfiles, type ProfileEditorProps } from './shared';
import {
  advancedConditionTypes,
  basicConditionTypes,
  expandGroups,
  isUrlConditionType,
  needsAdvancedConditionTypes,
  SwitchRuleRow,
  type RuleMutator,
} from './SwitchRuleRow';

type RuleWithNote = OmegaRule & { note?: string };

const visuallyHidden: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/** Port of legacy `addRule`: copies the last rule (pattern cleared) or starts a new one. */
export function newRuleFor(rules: OmegaRule[], defaultProfileName: string): OmegaRule {
  if (rules.length > 0) {
    const rule = deepClone(rules[rules.length - 1]);
    if (rule.condition.pattern) rule.condition.pattern = '';
    return rule;
  }
  return {
    condition: { conditionType: 'HostWildcardCondition', pattern: '' },
    profileName: defaultProfileName,
  };
}

/** What the rule search looks at: the condition as text, the profile and the note. */
function ruleText(rule: OmegaRule): string {
  const { _savedCondition, note } = rule as RuleWithNote & { _savedCondition?: OmegaRule['condition'] };
  const condition = _savedCondition ?? rule.condition;
  const text = condition.pattern ?? getOmegaPac()?.Conditions.str(condition) ?? '';
  return [text, dispName(rule.profileName), note ?? ''].join('\n').toLowerCase();
}

const SEARCH_FROM = 6;

export function moveItem<T>(list: T[], from: number, to: number): void {
  if (from === to || to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

export const SwitchProfileEditor: React.FC<ProfileEditorProps> = ({
  profile: rawProfile,
  onChange,
}) => {
  const profile = rawProfile as SwitchProfile;
  const rules = useMemo(() => profile.rules ?? [], [profile.rules]);
  const { options, registerApplyGuard, startTour } = useOptions();
  const target = useOmegaTarget();
  const rootRef = useRef<HTMLDivElement>(null);

  const effectiveDefault = profile.defaultProfileName;

  const resultProfiles = useMemo(() => validResultProfiles(profile, options), [profile, options]);

  // == Condition types ==
  const advancedLatch = useRef(false);
  if (needsAdvancedConditionTypes(rules)) advancedLatch.current = true;
  const showAdvanced = Number(options?.['-showConditionTypes'] ?? 0) > 0 || advancedLatch.current;
  const conditionGroups = showAdvanced ? advancedConditionTypes : basicConditionTypes;
  const conditionTypes = useMemo(() => expandGroups(conditionGroups), [conditionGroups]);
  const hasUrlConditions = rules.some((r) => isUrlConditionType[r.condition.conditionType]);
  const [showHelp, setShowHelp] = useState(false);
  const [helpSection, setHelpSection] = useState(0);

  // == Notes ==
  const [notesRequested, setNotesRequested] = useState(false);
  const notesLatch = useRef(false);
  if (rules.some((r) => !!(r as RuleWithNote).note)) notesLatch.current = true;
  const showNotes = notesRequested || notesLatch.current;
  const columnCount = showNotes ? 7 : 6;

  // == Default profile ==
  const setDefaultProfile = useCallback(
    (name: string) => {
      onChange((p) => {
        p.defaultProfileName = name;
      });
    },
    [onChange]
  );

  // == Rules ==
  const updateRules = useCallback(
    (mutate: (rules: OmegaRule[]) => void) =>
      onChange((p) => {
        const sp = p as SwitchProfile;
        sp.rules ??= [];
        mutate(sp.rules);
      }),
    [onChange]
  );

  const updateRule = (index: number, mutate: RuleMutator) =>
    updateRules((list) => {
      if (list[index]) mutate(list[index]);
    });

  const hiddenBy = useMemo(() => findHiddenRules(rules), [rules]);
  const [testedRule, setTestedRule] = useState<number | undefined>();

  // == Search ==
  // The rules found stay listed while they are edited, even if they no longer fit the search.
  const [search, setSearch] = useState('');
  const [ruleOrder, setRuleOrder] = useState(0);
  const orderChanged = () => setRuleOrder((n) => n + 1);
  const found = useMemo(() => {
    const words = search.trim().toLowerCase();
    if (!words) return null;
    return new Set(rules.flatMap((rule, i) => (ruleText(rule).includes(words) ? [i] : [])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, ruleOrder, rules.length]);

  const [pendingFocus, setPendingFocus] = useState<number | null>(null);
  useEffect(() => {
    if (pendingFocus === null) return;
    const input = rootRef.current?.querySelector<HTMLInputElement>(
      `tr[data-rule-index="${pendingFocus}"] input:not([type="checkbox"])`
    );
    input?.focus();
    input?.select();
    setPendingFocus(null);
  }, [pendingFocus]);

  const addRule = () => {
    setSearch('');
    updateRules((list) => {
      list.push(newRuleFor(list, effectiveDefault));
    });
    setPendingFocus(rules.length);
  };

  const cloneRule = (index: number) => {
    orderChanged();
    updateRules((list) => {
      if (list[index]) list.splice(index + 1, 0, deepClone(list[index]));
    });
    setPendingFocus(index + 1);
  };

  const moveRule = (from: number, to: number) => {
    orderChanged();
    updateRules((list) => moveItem(list, from, to));
  };

  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const removeRuleNow = (index: number) => {
    orderChanged();
    updateRules((list) => {
      list.splice(index, 1);
    });
  };
  const removeRule = (index: number) => {
    if (options?.['-confirmDeletion']) setRemoveIndex(index);
    else removeRuleNow(index);
  };

  const [confirmReset, setConfirmReset] = useState(false);
  const resetRules = () => {
    setConfirmReset(false);
    updateRules((list) => {
      for (const rule of list) rule.profileName = effectiveDefault;
    });
  };

  // == Drag and drop ==
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const endDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };
  const dropAt = (index: number) => {
    if (dragIndex !== null && dragIndex !== index) moveRule(dragIndex, index);
    endDrag();
  };

  // == Source mode ==
  const switchy = getSwitchyRuleList();
  const stateKey = 'web._profileEditor.' + profile.name;
  const [editSource, setEditSource] = useState(false);
  const [sourceCode, setSourceCode] = useState('');
  const [sourceError, setSourceError] = useState<RuleParseError | undefined>();
  const rulesKey = JSON.stringify([rules, effectiveDefault]);
  const syncedKey = useRef<string | null>(null);

  const composeSource = useCallback(
    () =>
      getSwitchyRuleList()?.compose(
        { rules, defaultProfileName: effectiveDefault },
        { withResult: true }
      ) ?? '',
    [rules, effectiveDefault]
  );

  const parseSource = (code: string) => {
    const { rules: parsed, error } = parseOmegaRules(code.trim(), options, {
      requireResult: true,
    });
    if (error || !parsed) return { error: error ?? { message: 'Invalid rules' } };
    const defaultRule = parsed.pop();
    return { rules: parsed, defaultProfileName: defaultRule?.profileName ?? effectiveDefault };
  };

  const commitSource = (parsedRules: OmegaRule[], defaultProfileName: string) => {
    const key = JSON.stringify([parsedRules, defaultProfileName]);
    syncedKey.current = key;
    if (key === rulesKey) return;
    onChange((p) => {
      (p as SwitchProfile).rules = parsedRules;
      p.defaultProfileName = defaultProfileName;
    });
  };

  const persistEditSource = (value: boolean) => {
    void target.state(stateKey, { editSource: value });
  };

  const enterSource = () => {
    setSourceCode(composeSource());
    setSourceError(undefined);
    syncedKey.current = rulesKey;
    setEditSource(true);
    persistEditSource(true);
  };

  const leaveSource = () => {
    const result = parseSource(sourceCode);
    if (result.error) {
      setSourceError(result.error);
      return;
    }
    commitSource(result.rules, result.defaultProfileName);
    setSourceError(undefined);
    setEditSource(false);
    persistEditSource(false);
  };

  const onSourceChange = (code: string) => {
    setSourceCode(code);
    const result = parseSource(code);
    if (result.error) {
      setSourceError(result.error);
      return;
    }
    setSourceError(undefined);
    commitSource(result.rules, result.defaultProfileName);
  };

  // Re-compose when rules change from outside the source editor (e.g. revert).
  useEffect(() => {
    if (!editSource || rulesKey === syncedKey.current) return;
    syncedKey.current = rulesKey;
    setSourceCode(composeSource());
    setSourceError(undefined);
  }, [editSource, rulesKey, composeSource]);

  const enterSourceRef = useRef(enterSource);
  enterSourceRef.current = enterSource;
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve(target.state(stateKey)).then((saved) => {
      if (cancelled) return;
      const state = saved as { editSource?: boolean } | undefined;
      if (state?.editSource && getSwitchyRuleList()) {
        enterSourceRef.current();
      } else {
        void Promise.resolve(target.state(['web.switchGuide', 'firstRun']))
          .then((vals) => {
            if (cancelled || !Array.isArray(vals)) return;
            const [switchGuide, firstRun] = vals as [unknown, unknown];
            if (firstRun || switchGuide === 'shown') return;
            void Promise.resolve(target.state('web.switchGuide', 'shown')).catch(() => undefined);
            if ((profile.rules ?? []).length > 0) {
              startTour('switch');
            }
          })
          .catch(() => undefined);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  useEffect(() => {
    if (!editSource || !sourceError) return undefined;
    return registerApplyGuard(() => false);
  }, [editSource, sourceError, registerApplyGuard]);

  const removeTarget = removeIndex !== null ? rules[removeIndex] : undefined;

  return (
    <div
      ref={rootRef}
      className="as-switch-editor"
      data-testid="switch-profile-editor-stub"
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {showHelp && (
        <Card
          title={tr('options_group_conditionHelp')}
          headerRight={
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label={tr('dialog_close')}
              onClick={() => setShowHelp(false)}
            >
              <X size={14} />
            </Button>
          }
        >
          <div data-testid="condition-help">
            {conditionGroups.map((group, gi) => {
              const groupTitle = tr('condition_group_' + group.group);
              const expanded = helpSection === gi;
              return (
                <div key={group.group} style={{ marginBottom: 8 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={expanded}
                    onClick={() => setHelpSection(gi)}
                  >
                    {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {groupTitle}
                  </Button>
                  {expanded && (
                    <dl style={{ margin: '8px 0 0 12px' }}>
                      {group.types.map((type) => (
                        <React.Fragment key={type}>
                          <dt className="as-label">{tr('condition_' + type)}</dt>
                          <dd style={{ margin: '0 0 8px 0' }}>
                            <div
                              className="as-help"
                              dangerouslySetInnerHTML={{ __html: tr('condition_help_' + type) }}
                            />
                            {isUrlConditionType[type] && (
                              <div className="as-help" style={{ color: 'var(--as-danger)' }}>
                                <AlertTriangle size={12} />{' '}
                                <span
                                  dangerouslySetInnerHTML={{
                                    __html: tr('condition_alert_fullUrlLimitation'),
                                  }}
                                />
                              </div>
                            )}
                          </dd>
                        </React.Fragment>
                      ))}
                    </dl>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {options && getOmegaPac() && (
        <RuleTester profileName={profile.name} options={options} onMatch={setTestedRule} />
      )}

      <Card
        title={tr('options_group_switchRules')}
        headerRight={
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            {editSource && (
              <a
                className="as-btn as-btn-ghost as-btn-sm as-btn-icon"
                href={tr('options_profileEditSourceHelpUrl')}
                target="_blank"
                rel="noreferrer"
                title={tr('options_profileEditSourceHelp')}
                aria-label={tr('options_profileEditSourceHelp')}
              >
                <HelpCircle size={14} />
              </a>
            )}
            <Button
              size="sm"
              variant={editSource ? 'primary' : 'default'}
              aria-pressed={editSource}
              disabled={!switchy}
              onClick={() => (editSource ? leaveSource() : enterSource())}
            >
              <FileCode size={14} /> {tr('options_profileEditSource')}
            </Button>
          </span>
        }
      >
        {sourceError && (
          <div
            className="as-alert as-alert-danger"
            role="alert"
            data-testid="source-error"
            style={{ marginBottom: 12 }}
          >
            <XCircle size={14} /> {sourceError.message}
          </div>
        )}
        {hasUrlConditions && (
          <div className="as-alert as-alert-danger" style={{ marginBottom: 12 }}>
            <AlertTriangle size={14} />{' '}
            <span dangerouslySetInnerHTML={{ __html: tr('condition_alert_fullUrlLimitation') }} />
          </div>
        )}

        {!editSource && (rules.length >= SEARCH_FROM || search) && (
          <div className="as-rule-search">
            <InputWithClear
              type="text"
              aria-label={tr('options_searchRules')}
              placeholder={tr('options_searchRules')}
              value={search}
              onChange={setSearch}
            />
            <span className="as-help" role="status">
              {found && tr('options_searchRulesCount', [String(found.size), String(rules.length)])}
            </span>
          </div>
        )}

        {editSource ? (
          <textarea
            className={`as-textarea as-mono ${sourceError ? 'is-invalid' : ''}`.trim()}
            rows={20}
            spellCheck={false}
            aria-label={tr('options_profileEditSource')}
            aria-invalid={!!sourceError}
            value={sourceCode}
            onChange={(e) => onSourceChange(e.target.value)}
          />
        ) : (
          <div className="as-table-wrap">
            <table className="as-table" data-testid="switch-rules">
              <caption style={visuallyHidden}>
                {tr('options_group_switchRules')} ({tr('options_profileType' + profile.profileType)})
              </caption>
              <thead>
                <tr>
                  <th style={{ width: '1%', whiteSpace: 'nowrap' }}>{tr('options_sort')}</th>
                  <th style={{ width: '1%', whiteSpace: 'nowrap', textAlign: 'center' }}>On</th>
                  <th data-tour="condition-type-th" style={{ width: '185px', whiteSpace: 'nowrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {tr('options_conditionType')}
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        title={tr('options_showConditionTypeHelp')}
                        aria-label={tr('options_showConditionTypeHelp')}
                        aria-pressed={showHelp}
                        onClick={() => setShowHelp((v) => !v)}
                      >
                        <HelpCircle size={13} />
                      </Button>
                    </span>
                  </th>
                  <th>{tr('options_conditionDetails')}</th>
                  <th style={{ width: '175px' }}>{tr('options_resultProfile')}</th>
                  <th style={{ width: '1%', whiteSpace: 'nowrap' }}>{tr('options_conditionActions')}</th>
                  {showNotes && <th>{tr('options_ruleNote')}</th>}
                </tr>
              </thead>
              <tbody>
                {rules.map((rule, index) => (!found || found.has(index)) && (
                  <SwitchRuleRow
                    key={index}
                    rule={rule}
                    index={index}
                    count={rules.length}
                    conditionTypes={conditionTypes}
                    resultProfiles={resultProfiles}
                    options={options}
                    showNotes={showNotes}
                    sortable={!found}
                    isTested={testedRule === index}
                    hiddenBy={hiddenBy.get(index)}
                    isDragging={dragIndex === index}
                    isDropTarget={dragIndex !== null && overIndex === index && dragIndex !== index}
                    onChange={(mutate) => updateRule(index, mutate)}
                    onMove={moveRule}
                    onClone={cloneRule}
                    onRemove={removeRule}
                    onAddNote={() => setNotesRequested(true)}
                    onDragStart={setDragIndex}
                    onDragEnter={setOverIndex}
                    onDrop={dropAt}
                    onDragEnd={endDrag}
                  />
                ))}
              </tbody>
              <tbody>
                <tr>
                  <td />
                  <td />
                  <td colSpan={columnCount - 2}>
                    <Button size="sm" onClick={addRule}>
                      <Plus size={14} /> {tr('options_addCondition')}
                    </Button>
                  </td>
                </tr>
              </tbody>
              <tbody>
                <tr data-testid="switch-default-row">
                  <td />
                  <td />
                  <td colSpan={2}>{tr('options_switchDefaultProfile')}</td>
                  <td>
                    <ProfileSelect
                      ariaLabel={tr('options_switchDefaultProfile')}
                      profiles={resultProfiles}
                      options={options}
                      value={effectiveDefault ?? ''}
                      onChange={setDefaultProfile}
                    />
                  </td>
                  <td>
                    <Button
                      size="sm"
                      iconOnly
                      title={tr('options_resetRules_help')}
                      aria-label={tr('options_resetRules_help')}
                      onClick={() => setConfirmReset(true)}
                    >
                      <ChevronsUp size={14} />
                    </Button>
                  </td>
                  {showNotes && <td />}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {removeTarget && (
        <RuleRemoveConfirmModal
          rule={removeTarget}
          ruleProfile={profileByName(removeTarget.profileName, options)}
          options={options}
          onClose={() => {
            if (removeIndex !== null) removeRuleNow(removeIndex);
            setRemoveIndex(null);
          }}
          onDismiss={() => setRemoveIndex(null)}
        />
      )}
      {confirmReset && (
        <RuleResetConfirmModal
          ruleProfile={profileByName(effectiveDefault, options)}
          ruleProfileName={effectiveDefault}
          options={options}
          onClose={resetRules}
          onDismiss={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
};
