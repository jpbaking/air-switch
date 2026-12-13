import React, { useMemo } from 'react';
import { Search } from 'lucide-react';
import { Button, Card, ProfileSelect } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { useOptions } from '../OptionsContext';
import { profileInlineHtml } from '../helpers';
import { stackStyle } from '../pages/PageHeader';
import { validResultProfiles, type ProfileEditorProps } from './shared';

export const VirtualProfileEditor: React.FC<ProfileEditorProps> = ({ profile, onChange }) => {
  const { options, profileByName, replaceProfile } = useOptions();
  const resultProfiles = useMemo(() => validResultProfiles(profile, options), [profile, options]);
  const targetName = profile.defaultProfileName ?? '';
  const target = profileByName(targetName) ?? targetName;

  return (
    <>
      <Card title={tr('options_group_virtualProfile')} description={tr('options_virtualProfileTargetHelp')}>
        <div className="as-field">
          <span className="as-label">{tr('options_virtualProfileTarget')}</span>
          <ProfileSelect
            ariaLabel={tr('options_virtualProfileTarget')}
            profiles={resultProfiles}
            options={options}
            value={targetName}
            onChange={(name) =>
              onChange((p) => {
                p.defaultProfileName = name;
              })
            }
          />
        </div>
      </Card>
      <Card title={tr('options_group_virtualProfileReplace')}>
        <div style={stackStyle}>
          <p
            className="as-help"
            dangerouslySetInnerHTML={{
              __html: tr('options_virtualProfileReplaceHelp', [profileInlineHtml(target)]),
            }}
          />
          <div>
            <Button onClick={() => void replaceProfile(targetName, profile.name)}>
              <Search size={14} /> {tr('options_virtualProfileReplace')}
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
};
