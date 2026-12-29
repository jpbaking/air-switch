import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { Button, ProfileSelect } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { getOmegaPac } from '../../lib/pac';
import type { OmegaCondition, OmegaOptions, OmegaProfile, OmegaRule } from '../../lib/types';

export interface ConditionTypeGroup {
  group: string;
  types: string[];
}

export const basicConditionTypes: ConditionTypeGroup[] = [
  {
    group: 'default',
    types: [
      'HostWildcardCondition',
      'IpCondition',
      'UrlWildcardCondition',
      'UrlRegexCondition',
    ],
  },
];

export const advancedConditionTypes: ConditionTypeGroup[] = [
  {
    group: 'host',
    types: ['HostWildcardCondition', 'HostRegexCondition', 'HostLevelsCondition', 'IpCondition'],
  },
  { group: 'url', types: ['UrlWildcardCondition', 'UrlRegexCondition', 'KeywordCondition'] },
  { group: 'special', types: ['WeekdayCondition', 'TimeCondition'] },
];

const basicTypeSet = new Set([
  ...basicConditionTypes.flatMap((g) => g.types),
  'FalseCondition',
]);

/** True when a rule uses a condition type only offered in the advanced list. */
export function needsAdvancedConditionTypes(rules: OmegaRule[] | undefined): boolean {
  return (rules ?? []).some(
    (rule) =>
      rule.condition.conditionType !== 'TrueCondition' &&
      !basicTypeSet.has(rule.condition.conditionType)
  );
}

export const isUrlConditionType: Record<string, boolean> = {
  UrlWildcardCondition: true,
  UrlRegexCondition: true,
};

export const conditionPlaceholders: Record<string, string> = {
  HostWildcardCondition: 'e.g. *.example.com',
  HostRegexCondition: 'e.g. (^|\\.)example\\.com$',
  UrlWildcardCondition: 'e.g. http://*.example.com/api/*',
  UrlRegexCondition: 'e.g. ^http://example\\.com/api/',
  KeywordCondition: 'e.g. example',
};

export function validateCondition(condition: OmegaCondition, pattern: string): boolean {
  if (!pattern) return false;
  if (condition.conditionType.indexOf('Regex') >= 0) {
    try {
      new RegExp(pattern);
    } catch {
      return false;
    }
  }
  return true;
}

export function conditionHasWarning(condition: OmegaCondition): boolean {
  if (condition.conditionType !== 'HostWildcardCondition') return false;
  const pattern = condition.pattern ?? '';
  return pattern.indexOf(':') >= 0 || pattern.indexOf('/') >= 0;
}

const WEEKDAY_CHARS = 'SMTWtFs';

export function getWeekdayList(condition: OmegaCondition): boolean[] {
  const pac = getOmegaPac() as
    | { Conditions: { getWeekdayList?: (c: OmegaCondition) => boolean[] } }
    | undefined;
  if (pac?.Conditions.getWeekdayList) return pac.Conditions.getWeekdayList(condition);
  if (condition.days) return Array.from({ length: 7 }, (_, i) => condition.days!.charCodeAt(i) > 64);
  const { startDay, endDay } = condition;
  return Array.from(
    { length: 7 },
    (_, i) => startDay != null && endDay != null && startDay <= i && i <= endDay
  );
}

/** Legacy `updateDay`: toggles one weekday, switching the condition to the `days` form. */
export function updateDay(condition: OmegaCondition, index: number, selected: boolean): void {
  const days = getWeekdayList(condition)
    .map((on, i) => (on ? WEEKDAY_CHARS[i] : '-'))
    .join('');
  const char = selected ? WEEKDAY_CHARS[index] : '-';
  condition.days = days.substr(0, index) + char + days.substr(index + 1);
  delete condition.startDay;
  delete condition.endDay;
}

const IP_RE = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[?[0-9a-fA-F:]*:[0-9a-fA-F:.]*\]?)(?:\/\d{1,3})?$/;

export function ipConditionToStr(condition: OmegaCondition): string {
  if (!condition.ip) return '';
  const pac = getOmegaPac();
  if (pac) return pac.Conditions.str(condition).split(' ', 2)[1] ?? '';
  return condition.prefixLength != null ? `${condition.ip}/${condition.prefixLength}` : condition.ip;
}

export function isValidIpInput(value: string): boolean {
  if (!value) return false;
  const pac = getOmegaPac();
  if (pac) return pac.Conditions.parseIp(value) != null;
  return IP_RE.test(value.trim());
}

/** Legacy `omega-ip2str` parser: valid input becomes a full IpCondition. */
export function ipConditionFromStr(value: string): OmegaCondition {
  if (!isValidIpInput(value)) return { conditionType: 'IpCondition' };
  const pac = getOmegaPac();
  if (pac) {
    const parsed = pac.Conditions.fromStr('Ip: ' + value);
    if (parsed) return parsed;
  }
  const [ip, prefix] = value.trim().split('/');
  const isV6 = ip.indexOf(':') >= 0;
  return {
    conditionType: 'IpCondition',
    ip: ip.replace(/^\[|\]$/g, ''),
    prefixLength: prefix != null ? Number(prefix) : isV6 ? 128 : 32,
  };
}

export interface ExpandedConditionType {
  type: string;
  group: string;
}

export function expandGroups(groups: ConditionTypeGroup[]): ExpandedConditionType[] {
  return groups.flatMap((g) => g.types.map((type) => ({ type, group: g.group })));
}

const IpInput: React.FC<{
  condition: OmegaCondition;
  label: string;
  onChange: (condition: OmegaCondition) => void;
}> = ({ condition, label, onChange }) => {
  const formatted = ipConditionToStr(condition);
  const [draft, setDraft] = useState(formatted);
  useEffect(() => {
    setDraft((current) =>
      ipConditionToStr(ipConditionFromStr(current)) === formatted ? current : formatted
    );
  }, [formatted]);
  const valid = isValidIpInput(draft);
  return (
    <input
      className={`as-input ${valid ? '' : 'is-invalid'}`.trim()}
      type="text"
      required
      aria-label={label}
      aria-invalid={!valid}
      placeholder="e.g. 10.0.0.0/8, 192.168.1.1, fc00::/7"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(ipConditionFromStr(e.target.value));
      }}
    />
  );
};

const numberValue = (value: unknown) => (typeof value === 'number' && !Number.isNaN(value) ? value : '');

const parseNumber = (value: string): number | undefined => {
  if (value === '') return undefined;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? undefined : n;
};

const inlineFieldStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
};

const smallNumberStyle: React.CSSProperties = { width: 72 };

export type RuleMutator = (rule: OmegaRule) => void;

export interface SwitchRuleRowProps {
  rule: OmegaRule;
  index: number;
  count: number;
  conditionTypes: ExpandedConditionType[];
  resultProfiles: OmegaProfile[];
  options: OmegaOptions | null;
  showNotes: boolean;
  /** False while only some rules are listed: dragging would skip the others. */
  sortable?: boolean;
  /** The address in the tester matches this rule. */
  isTested?: boolean;
  /** Index of an earlier rule that matches everything this one does. */
  hiddenBy?: number;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onChange: (mutator: RuleMutator) => void;
  onMove: (from: number, to: number) => void;
  onClone: (index: number) => void;
  onRemove: (index: number) => void;
  onAddNote: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragEnter: (index: number) => void;
  onDrop: (index: number) => void;
  onDragEnd: () => void;
}

export const SwitchRuleRow: React.FC<SwitchRuleRowProps> = ({
  rule,
  index,
  count,
  conditionTypes,
  resultProfiles,
  options,
  showNotes,
  sortable = true,
  isTested = false,
  hiddenBy,
  isDragging = false,
  isDropTarget = false,
  onChange,
  onMove,
  onClone,
  onRemove,
  onAddNote,
  onDragStart,
  onDragEnter,
  onDrop,
  onDragEnd,
}) => {
  const savedCondition = (rule as OmegaRule & { _savedCondition?: OmegaCondition })._savedCondition;
  const isDisabled = rule.condition.conditionType === 'FalseCondition';
  const condition = isDisabled && savedCondition ? savedCondition : rule.condition;
  const type = condition.conditionType;
  const rowLabel = `#${index + 1}`;
  const detailsLabel = `${tr('options_conditionDetails')} ${rowLabel}`;

  const toggleEnabled = (enabled: boolean) => {
    onChange((r) => {
      const extra = r as OmegaRule & { _savedCondition?: OmegaCondition };
      if (!enabled) {
        if (r.condition.conditionType === 'FalseCondition') return;
        const snapshot = JSON.parse(JSON.stringify(r.condition)) as OmegaCondition;
        extra._savedCondition = snapshot;
        r.condition = {
          conditionType: 'FalseCondition',
          ...(snapshot.pattern ? { pattern: snapshot.pattern } : {}),
        };
      } else {
        if (extra._savedCondition) {
          r.condition = JSON.parse(JSON.stringify(extra._savedCondition)) as OmegaCondition;
          delete extra._savedCondition;
        } else {
          r.condition = {
            conditionType: 'HostWildcardCondition',
            pattern: r.condition.pattern ?? '',
          };
        }
      }
    });
  };

  const typeKnown = conditionTypes.some((t) => t.type === type);
  const groups: Array<{ group: string; types: string[] }> = [];
  for (const t of conditionTypes) {
    const last = groups[groups.length - 1];
    if (last && last.group === t.group) last.types.push(t.type);
    else groups.push({ group: t.group, types: [t.type] });
  }

  const setCondition = (mutate: (c: OmegaCondition) => void) =>
    onChange((r) => {
      mutate(r.condition);
    });

  const renderDetails = () => {
    switch (type) {
      case 'FalseCondition':
      case 'NeverCondition':
        return condition.pattern ? (
          <input
            className="as-input"
            disabled
            aria-label={detailsLabel}
            title={tr('condition_details_FalseCondition')}
            value={condition.pattern}
          />
        ) : (
          <span className="as-help">{tr('condition_details_FalseCondition')}</span>
        );
      case 'HostLevelsCondition':
        return (
          <span style={inlineFieldStyle}>
            <input
              className="as-input"
              style={smallNumberStyle}
              type="number"
              min={1}
              max={99}
              required
              placeholder="1"
              aria-label={`${detailsLabel} min`}
              value={numberValue(condition.minValue)}
              onChange={(e) =>
                setCondition((c) => {
                  c.minValue = parseNumber(e.target.value);
                })
              }
            />
            <span>{tr('options_hostLevelsBetween')}</span>
            <input
              className="as-input"
              style={smallNumberStyle}
              type="number"
              min={1}
              max={99}
              required
              placeholder="3"
              aria-label={`${detailsLabel} max`}
              value={numberValue(condition.maxValue)}
              onChange={(e) =>
                setCondition((c) => {
                  c.maxValue = parseNumber(e.target.value);
                })
              }
            />
          </span>
        );
      case 'IpCondition':
        return (
          <IpInput
            condition={condition}
            label={detailsLabel}
            onChange={(next) =>
              onChange((r) => {
                r.condition = next;
              })
            }
          />
        );
      case 'TimeCondition':
        return (
          <span style={inlineFieldStyle}>
            <input
              className="as-input"
              style={smallNumberStyle}
              type="number"
              min={0}
              max={23}
              required
              placeholder="0"
              aria-label={`${detailsLabel} start`}
              value={numberValue(condition.startHour)}
              onChange={(e) =>
                setCondition((c) => {
                  c.startHour = parseNumber(e.target.value);
                })
              }
            />
            <span>{tr('options_hourBetween')}</span>
            <input
              className="as-input"
              style={smallNumberStyle}
              type="number"
              min={0}
              max={23}
              required
              placeholder="23"
              aria-label={`${detailsLabel} end`}
              value={numberValue(condition.endHour)}
              onChange={(e) =>
                setCondition((c) => {
                  c.endHour = parseNumber(e.target.value);
                })
              }
            />
          </span>
        );
      case 'WeekdayCondition':
        return (
          <span style={inlineFieldStyle} role="group" aria-label={detailsLabel}>
            {getWeekdayList(condition).map((selected, i) => (
              <label key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={(e) => setCondition((c) => updateDay(c, i, e.target.checked))}
                />
                {tr('options_weekDayShort_' + i)}
              </label>
            ))}
          </span>
        );
      default: {
        const pattern = condition.pattern ?? '';
        const valid = validateCondition(condition, pattern);
        const warning = conditionHasWarning(condition);
        return (
          <input
            className={`as-input ${valid ? '' : 'is-invalid'}`.trim()}
            type="text"
            required
            aria-label={detailsLabel}
            aria-invalid={!valid}
            placeholder={conditionPlaceholders[type] ?? ''}
            style={warning ? { borderColor: 'var(--as-warning)' } : undefined}
            value={pattern}
            onChange={(e) =>
              setCondition((c) => {
                c.pattern = e.target.value;
              })
            }
          />
        );
      }
    }
  };

  const rowStyle: React.CSSProperties | undefined = isDropTarget
    ? { boxShadow: 'inset 0 2px 0 var(--as-accent)' }
    : undefined;

  return (
    <tr
      className={`as-switch-rule-row ${isDragging ? 'is-dragging' : ''} ${isDisabled ? 'is-disabled' : ''} ${isTested ? 'is-tested' : ''}`.trim()}
      data-testid={`switch-rule-${index}`}
      data-rule-index={index}
      style={rowStyle}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        onDragEnter(index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(index);
      }}
    >
      <td style={{ whiteSpace: 'nowrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          <span
            draggable={sortable}
            role="button"
            tabIndex={-1}
            aria-label={`${tr('options_sort')} ${rowLabel}`}
            title={tr('options_sort')}
            data-testid={`switch-rule-handle-${index}`}
            style={{
              cursor: sortable ? 'grab' : 'default',
              display: 'inline-flex',
              color: 'var(--as-text-muted)',
              opacity: sortable ? 1 : 0.3,
            }}
            onDragStart={(e) => {
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(index));
              }
              onDragStart(index);
            }}
            onDragEnd={onDragEnd}
          >
            <GripVertical size={16} />
          </span>
          <span className="as-rule-number" aria-hidden="true">
            {index + 1}
          </span>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label={`Move up ${rowLabel}`}
            title="Move up"
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUp size={14} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label={`Move down ${rowLabel}`}
            title="Move down"
            disabled={index >= count - 1}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDown size={14} />
          </Button>
        </span>
      </td>
      <td className="as-rule-keep-opaque" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
        <label
          className="as-toggle-compact"
          title={isDisabled ? 'Enable rule' : 'Disable rule'}
        >
          <span className="as-toggle-control">
            <input
              type="checkbox"
              className="as-toggle-input"
              aria-label={`Enable rule ${rowLabel}`}
              checked={!isDisabled}
              onChange={(e) => toggleEnabled(e.target.checked)}
            />
            <span className="as-toggle-track" aria-hidden="true">
              <span className="as-toggle-thumb" />
            </span>
          </span>
        </label>
      </td>
      <td>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <select
            className="as-select"
            required
            disabled={isDisabled}
            aria-label={`${tr('options_conditionType')} ${rowLabel}`}
            value={type}
            onChange={(e) =>
              setCondition((c) => {
                c.conditionType = e.target.value;
              })
            }
          >
            {!typeKnown && <option value={type}>{tr('condition_' + type)}</option>}
            {groups.map((g) => {
              const groupLabel = tr('condition_group_' + g.group);
              const opts = g.types.map((t) => (
                <option key={t} value={t}>
                  {tr('condition_' + t)}
                </option>
              ));
              return groups.length > 1 ? (
                <optgroup key={g.group} label={groupLabel}>
                  {opts}
                </optgroup>
              ) : (
                <React.Fragment key={g.group}>{opts}</React.Fragment>
              );
            })}
          </select>
          {isUrlConditionType[type] && (
            <a
              href={tr('condition_alert_fullUrlLimitationLink')}
              target="_blank"
              rel="noreferrer"
              title={tr('condition_alert_fullUrlLimitation').replace(/<[^>]*>/g, '')}
              style={{ color: 'var(--as-danger)', display: 'inline-flex' }}
            >
              <AlertTriangle size={14} />
            </a>
          )}
        </span>
      </td>
      <td>
        <fieldset disabled={isDisabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          {renderDetails()}
        </fieldset>
        {hiddenBy !== undefined && (
          <p className="as-rule-hidden" data-testid={`switch-rule-hidden-${index}`}>
            <AlertTriangle size={12} /> {tr('options_ruleHidden', [String(hiddenBy + 1)])}
          </p>
        )}
      </td>
      <td
        data-tour={index === 0 ? 'switch-rule-row-target' : undefined}
        style={type === 'NeverCondition' ? { opacity: 0.5 } : undefined}
      >
        <ProfileSelect
          ariaLabel={`${tr('options_resultProfile')} ${rowLabel}`}
          profiles={resultProfiles}
          options={options}
          value={rule.profileName}
          disabled={isDisabled}
          onChange={(name) =>
            onChange((r) => {
              r.profileName = name;
            })
          }
        />
      </td>
      <td className="as-rule-keep-opaque" style={{ whiteSpace: 'nowrap' }}>
        <span style={{ display: 'inline-flex', gap: 4 }}>
          <Button
            size="sm"
            variant="danger-ghost"
            iconOnly
            title={tr('options_deleteRule')}
            aria-label={`${tr('options_deleteRule')} ${rowLabel}`}
            onClick={() => onRemove(index)}
          >
            <Trash2 size={14} />
          </Button>
          <Button
            size="sm"
            iconOnly
            title={tr('options_cloneRule')}
            aria-label={`${tr('options_cloneRule')} ${rowLabel}`}
            onClick={() => onClone(index)}
          >
            <Copy size={14} />
          </Button>
          {!showNotes && (
            <Button
              size="sm"
              iconOnly
              title={tr('options_ruleNote')}
              aria-label={`${tr('options_ruleNote')} ${rowLabel}`}
              onClick={() => onAddNote(index)}
            >
              <MessageSquare size={14} />
            </Button>
          )}
        </span>
      </td>
      {showNotes && (
        <td>
          <input
            className="as-input"
            type="text"
            aria-label={`${tr('options_ruleNote')} ${rowLabel}`}
            value={(rule as OmegaRule & { note?: string }).note ?? ''}
            onChange={(e) =>
              onChange((r) => {
                const value = e.target.value;
                const withNote = r as OmegaRule & { note?: string };
                if (value) withNote.note = value;
                else delete withNote.note;
              })
            }
          />
        </td>
      )}
    </tr>
  );
};
