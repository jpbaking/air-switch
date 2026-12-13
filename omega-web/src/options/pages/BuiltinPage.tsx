import React from 'react';
import { Card, ColorPicker, ProfileIcon } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { profileColors } from '../../lib/profiles';
import type { OmegaProfile } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { deepClone, getBuiltinProfiles } from '../helpers';
import { PageHeader, rowStyle } from './PageHeader';

const BUILTIN_ROWS: Array<{ key: string; label: string }> = [
  { key: '+system', label: 'System' },
  { key: '+direct', label: 'Direct' },
];

export const BuiltinPage: React.FC = () => {
  const { options, setOption } = useOptions();
  if (!options) return null;

  const customBuiltinProfiles: Record<string, OmegaProfile> = Object.assign(
    {},
    deepClone(getBuiltinProfiles()),
    deepClone((options['-builtinProfiles'] as Record<string, OmegaProfile> | undefined) ?? {})
  );

  const moveColor = (color: string, key: string) => {
    const next = deepClone(customBuiltinProfiles);
    next[key] = { ...next[key], color };
    setOption('-builtinProfiles', next);
  };

  return (
    <>
      <PageHeader title={tr('options_builtinProfile')} />
      {BUILTIN_ROWS.map(({ key, label }) => {
        const profile = customBuiltinProfiles[key];
        return (
          <Card key={key}>
            <div style={rowStyle} data-testid={`builtin-${key.slice(1)}`}>
              <ColorPicker
                value={profile?.color ?? ''}
                onChange={(color) => moveColor(color, key)}
                palette={profileColors}
                ariaLabel={`${label} profile color`}
              />
              <ProfileIcon profile={profile} options={options} size={18} />
              <h3 className="as-card-title">
                {tr('options_profileTabPrefix')}
                {label}
              </h3>
            </div>
          </Card>
        );
      })}
    </>
  );
};
