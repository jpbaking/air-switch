import React from 'react';
import { Button, Card, Modal, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import type { OmegaCondition, OmegaOptions, OmegaProfile, OmegaRule } from '../../lib/types';
import { ipConditionToStr, getWeekdayList } from '../profiles/SwitchRuleRow';
import { ModalComponentProps } from './shared';

export interface RuleRemoveConfirmModalProps extends ModalComponentProps<string> {
  rule: OmegaRule;
  ruleProfile: OmegaProfile | undefined;
  options: OmegaOptions | null;
}

export function formatConditionSummary(condition: OmegaCondition): string {
  switch (condition.conditionType) {
    case 'IpCondition':
      return ipConditionToStr(condition);
    case 'HostLevelsCondition': {
      const min = condition.minValue ?? '';
      const max = condition.maxValue ?? '';
      return `${min} ${tr('options_hostLevelsBetween')} ${max}`.trim();
    }
    case 'TimeCondition': {
      const start = condition.startHour ?? '';
      const end = condition.endHour ?? '';
      return `${start} ${tr('options_hourBetween')} ${end}`.trim();
    }
    case 'WeekdayCondition': {
      const days = getWeekdayList(condition)
        .map((on, i) => (on ? tr('options_weekDayShort_' + i) : null))
        .filter(Boolean);
      return days.join(', ');
    }
    case 'FalseCondition':
    case 'NeverCondition':
      return condition.pattern || tr('condition_details_FalseCondition');
    default:
      return condition.pattern ?? '';
  }
}

export const RuleRemoveConfirmModal: React.FC<RuleRemoveConfirmModalProps> = ({
  rule,
  ruleProfile,
  options,
  onClose,
  onDismiss,
}) => {
  const saved = (rule as OmegaRule & { _savedCondition?: OmegaCondition })._savedCondition;
  const isDisabled = rule.condition.conditionType === 'FalseCondition';
  const effectiveCondition = isDisabled && saved ? saved : rule.condition;
  const detailText = formatConditionSummary(effectiveCondition);

  return (
    <Modal
      open
      size="md"
      onClose={onDismiss}
      title={tr('options_modalHeader_deleteRule')}
      footer={
        <>
          <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
          <Button variant="danger" onClick={() => onClose('ok')}>
            {tr('options_deleteRule')}
          </Button>
        </>
      }
    >
      <p>{tr('options_deleteRuleConfirm')}</p>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="as-badge as-badge-accent" style={{ flexShrink: 0 }}>
            {tr('condition_' + effectiveCondition.conditionType)}
          </span>
          {isDisabled && saved && (
            <span className="as-badge" style={{ flexShrink: 0 }}>
              {tr('condition_FalseCondition')}
            </span>
          )}
          <span className="as-mono" style={{ flex: '1 1 auto', overflowWrap: 'anywhere' }}>
            {detailText}
          </span>
          <span className="as-profile-inline" style={{ flexShrink: 0 }}>
            {ruleProfile && <ProfileIcon profile={ruleProfile} options={options} />}
            <span>{dispName(ruleProfile ?? rule.profileName)}</span>
          </span>
        </div>
      </Card>
    </Modal>
  );
};
