import React from 'react';
import { Activity, ArrowLeftRight } from 'lucide-react';
import { Button, ProfileIcon, ProfileSelect } from '../components/ui';
import { dispName, tr } from '../lib/i18n';
import type { RequestInfo } from '../lib/types';
import type { PopupData } from './PopupApp';

export interface RequestInfoViewProps {
  data: PopupData;
  canAddRule: boolean;
  requestInfo: RequestInfo | null;
  domainsForCondition: Record<string, boolean>;
  onToggleDomain: (domain: string, checked: boolean) => void;
  profileForDomains: string;
  onChangeProfile: (profileName: string) => void;
  onToggleSummaryDetail: () => void;
  onInspectNetwork: () => void;
  onCancel: () => void;
  onAddTempCondition: () => void;
  onAddCondition: () => void;
  onConfigureMonitor: () => void;
}

export const RequestInfoView: React.FC<RequestInfoViewProps> = ({
  data,
  canAddRule,
  requestInfo,
  domainsForCondition,
  onToggleDomain,
  profileForDomains,
  onChangeProfile,
  onToggleSummaryDetail,
  onInspectNetwork,
  onCancel,
  onAddTempCondition,
  onAddCondition,
  onConfigureMonitor,
}) => {
  const domains = requestInfo?.domains ?? [];

  return (
    <form
      className="as-popup-panel request-info-details"
      onSubmit={(e) => {
        e.preventDefault();
        if (canAddRule) onAddCondition();
      }}
    >
      <div className="as-popup-panel-title">
        {canAddRule ? (
          <>
            <span>{tr('popup_addConditionTo')}</span>
            {data.currentProfile && (
              <span className="as-profile-inline">
                <ProfileIcon profile={data.currentProfile} options={data.availableProfiles} />
                <span>{dispName(data.currentProfile)}</span>
              </span>
            )}
          </>
        ) : (
          <span>{tr('popup_requestErrorHeading')}</span>
        )}
      </div>

      <div className="as-popup-text-warning">{tr('popup_requestErrorWarning')}</div>
      <p className="as-help">{tr('popup_requestErrorWarningHelp')}</p>
      {canAddRule && <p className="as-help">{tr('popup_requestErrorAddCondition')}</p>}

      <div className="as-popup-toolbar">
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label="Toggle summary/detail"
          title="Toggle summary/detail"
          onClick={(e) => {
            e.preventDefault();
            onToggleSummaryDetail();
          }}
        >
          <ArrowLeftRight size={14} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label="Inspect network traffic"
          title="Inspect network traffic"
          onClick={(e) => {
            e.preventDefault();
            onInspectNetwork();
          }}
        >
          <Activity size={14} />
        </Button>
      </div>

      <ul className="as-popup-domain-list">
        {domains.map((d, index) => (
          <li key={d.domain}>
            <label className="as-popup-domain">
              <input
                type="checkbox"
                checked={!!domainsForCondition[d.domain]}
                autoFocus={index === 0}
                onChange={(e) => onToggleDomain(d.domain, e.target.checked)}
              />
              <span className="as-badge as-badge-warning">{d.errorCount}</span>
              <span className="as-popup-domain-name">{d.domain}</span>
            </label>
          </li>
        ))}
      </ul>

      {canAddRule ? (
        <div className="as-field">
          <span className="as-label">{tr('options_resultProfileForSelectedDomains')}</span>
          <ProfileSelect
            profiles={data.validResultProfiles}
            value={profileForDomains}
            onChange={onChangeProfile}
            options={data.availableProfiles}
            ariaLabel={tr('options_resultProfileForSelectedDomains')}
          />
        </div>
      ) : (
        <p className="as-help">{tr('popup_requestErrorCannotAddCondition')}</p>
      )}

      <div className="as-popup-actions condition-controls">
        <Button onClick={onCancel}>{tr('dialog_cancel')}</Button>
        {canAddRule ? (
          <>
            <Button onClick={onAddTempCondition}>Add temp condition</Button>
            <Button type="submit" variant="primary">
              {tr('popup_addCondition')}
            </Button>
          </>
        ) : (
          <Button onClick={onConfigureMonitor}>{tr('popup_configureMonitorWebRequests')}</Button>
        )}
      </div>
    </form>
  );
};
