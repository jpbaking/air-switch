import React from 'react';
import { ArrowLeftRight, ExternalLink } from 'lucide-react';
import { Button, ProfileIcon, ProfileSelect } from '../components/ui';
import { dispName, tr } from '../lib/i18n';
import type { OmegaCondition } from '../lib/types';
import { CONDITION_TYPES } from './logic';
import type { PopupData } from './PopupApp';

export interface AddRuleDraft {
  condition: OmegaCondition;
  profileName: string;
}

export interface AddRuleViewProps {
  data: PopupData;
  rule: AddRuleDraft;
  onChangeType: (type: string) => void;
  onChangePattern: (pattern: string) => void;
  onChangeProfile: (profileName: string) => void;
  onToggleSubdomain: () => void;
  onHelp: () => void;
  onCancel: () => void;
  onSubmit: () => void;
}

export const AddRuleView: React.FC<AddRuleViewProps> = ({
  data,
  rule,
  onChangeType,
  onChangePattern,
  onChangeProfile,
  onToggleSubdomain,
  onHelp,
  onCancel,
  onSubmit,
}) => {
  const pattern = rule.condition.pattern ?? '';
  const valid = pattern.length > 0;

  return (
    <form
      className="as-popup-panel condition-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit();
      }}
    >
      <div className="as-popup-panel-title">
        <span>{tr('popup_addConditionTo')}</span>
        {data.currentProfile && (
          <span className="as-profile-inline">
            <ProfileIcon profile={data.currentProfile} options={data.availableProfiles} />
            <span>{dispName(data.currentProfile)}</span>
          </span>
        )}
      </div>

      <div className="as-field">
        <div className="as-popup-label-row">
          <label className="as-label" htmlFor="as-popup-condition-type">
            {tr('options_conditionType')}
          </label>
          <Button variant="ghost" size="sm" onClick={onHelp}>
            {tr('options_showConditionTypeHelp')} <ExternalLink size={12} />
          </Button>
        </div>
        <select
          id="as-popup-condition-type"
          className="as-select"
          value={rule.condition.conditionType}
          onChange={(e) => onChangeType(e.target.value)}
        >
          {CONDITION_TYPES.map((type) => (
            <option key={type} value={type}>
              {tr('condition_' + type)}
            </option>
          ))}
        </select>
      </div>

      <div className="as-field">
        <label className="as-label" htmlFor="as-popup-condition-details">
          {tr('options_conditionDetails')}
        </label>
        <div className="as-popup-input-group">
          <input
            id="as-popup-condition-details"
            className={`as-input condition-details ${valid ? '' : 'is-invalid'}`.trim()}
            type="text"
            required
            autoFocus
            value={pattern}
            onChange={(e) => onChangePattern(e.target.value)}
          />
          <Button iconOnly aria-label="Toggle subdomain level" title="Toggle subdomain level" onClick={onToggleSubdomain}>
            <ArrowLeftRight size={15} />
          </Button>
        </div>
      </div>

      <div className="as-field">
        <span className="as-label">{tr('options_resultProfile')}</span>
        <ProfileSelect
          profiles={data.validResultProfiles}
          value={rule.profileName}
          onChange={onChangeProfile}
          options={data.availableProfiles}
          ariaLabel={tr('options_resultProfile')}
        />
      </div>

      <div className="as-popup-actions condition-controls">
        <Button onClick={onCancel}>{tr('dialog_cancel')}</Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          {tr('popup_addCondition')}
        </Button>
      </div>
    </form>
  );
};
