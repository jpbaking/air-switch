import React, { useMemo } from 'react';
import { Card, ProfileSelect } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { RuleListProfile } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { stackStyle } from '../pages/PageHeader';
import {
  formatByType,
  ruleListFormats,
  validResultProfiles,
  type ProfileEditorProps,
} from './shared';

export const RuleListProfileEditor: React.FC<ProfileEditorProps> = ({
  profile: rawProfile,
  onChange,
}) => {
  const profile = rawProfile as RuleListProfile;
  const { options } = useOptions();
  const resultProfiles = useMemo(() => validResultProfiles(profile, options), [profile, options]);
  const format = profile.format ?? formatByType[profile.profileType] ?? 'Switchy';

  return (
    <>
      <Card title={tr('options_group_ruleListConfig')}>
        <div style={stackStyle}>
          <div className="as-field">
            <span className="as-label">{tr('options_ruleListMatchProfile')}</span>
            <ProfileSelect
              ariaLabel={tr('options_ruleListMatchProfile')}
              profiles={resultProfiles}
              options={options}
              value={profile.matchProfileName ?? ''}
              onChange={(name) =>
                onChange((p) => {
                  p.matchProfileName = name;
                })
              }
            />
          </div>
          <div className="as-field">
            <span className="as-label">{tr('options_ruleListDefaultProfile')}</span>
            <ProfileSelect
              ariaLabel={tr('options_ruleListDefaultProfile')}
              profiles={resultProfiles}
              options={options}
              value={profile.defaultProfileName ?? ''}
              onChange={(name) =>
                onChange((p) => {
                  p.defaultProfileName = name;
                })
              }
            />
          </div>
          <fieldset className="as-field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="as-label">{tr('options_ruleListFormat')}</legend>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              {ruleListFormats.map((f) => (
                <label key={f} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="radio"
                    name="ruleListFormat"
                    value={f}
                    checked={format === f}
                    onChange={() =>
                      onChange((p) => {
                        if (formatByType[p.profileType]) p.profileType = 'RuleListProfile';
                        p.format = f;
                      })
                    }
                  />
                  {tr('ruleListFormat_' + f)}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>
      <Card title={tr('options_group_ruleListText')}>
        <textarea
          className="as-textarea as-mono"
          rows={20}
          spellCheck={false}
          aria-label={tr('options_group_ruleListText')}
          value={profile.ruleList ?? ''}
          onChange={(e) => {
            const value = e.target.value;
            onChange((p) => {
              p.ruleList = value;
            });
          }}
        />
      </Card>
    </>
  );
};
