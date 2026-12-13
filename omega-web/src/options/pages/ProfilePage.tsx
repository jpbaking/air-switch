import React, { useCallback } from 'react';
import { Copy, Download, Pencil, Trash2 } from 'lucide-react';
import { Button, ColorPicker, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import { getProfileColor } from '../../lib/profiles';
import type { OmegaProfile } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { nameAsKey, updateRevision } from '../helpers';
import { FixedProfileEditor } from '../profiles/FixedProfileEditor';
import { PacProfileEditor } from '../profiles/PacProfileEditor';
import { RuleListProfileEditor } from '../profiles/RuleListProfileEditor';
import { SwitchProfileEditor } from '../profiles/SwitchProfileEditor';
import { UnsupportedProfileEditor } from '../profiles/UnsupportedProfileEditor';
import { VirtualProfileEditor } from '../profiles/VirtualProfileEditor';
import { formatByType, type ProfileEditorProps, type ProfileMutator } from '../profiles/shared';

export interface ProfilePageProps {
  name: string;
}

const EDITORS: Record<string, React.FC<ProfileEditorProps>> = {
  FixedProfile: FixedProfileEditor,
  PacProfile: PacProfileEditor,
  VirtualProfile: VirtualProfileEditor,
  SwitchProfile: SwitchProfileEditor,
  RuleListProfile: RuleListProfileEditor,
};

/** Legacy Switchy/AutoProxy rule list types are edited as `RuleListProfile` with a `format`. */
export function editorTypeFor(profile: OmegaProfile): string {
  return formatByType[profile.profileType] ? 'RuleListProfile' : profile.profileType;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ name }) => {
  const { options, updateOptions, renameProfile, cloneProfile, deleteProfile, exportScript } =
    useOptions();
  const profile = options ? (options[nameAsKey(name)] as OmegaProfile | undefined) : undefined;

  const onChange = useCallback(
    (mutator: ProfileMutator) => {
      updateOptions((draft) => {
        const draftProfile = draft[nameAsKey(name)] as OmegaProfile | undefined;
        if (!draftProfile) return;
        mutator(draftProfile);
        updateRevision(draftProfile);
      });
    },
    [name, updateOptions]
  );

  if (!options) return null;

  if (!profile) {
    return (
      <div className="as-alert as-alert-warning" role="alert">
        {tr('options_profileNotFound', [name])}
      </div>
    );
  }

  const isVirtual = profile.profileType === 'VirtualProfile';
  const editorType = editorTypeFor(profile);
  const Editor = EDITORS[editorType] ?? UnsupportedProfileEditor;

  return (
    <>
      <header className="as-page-header">
        <div className="as-page-title-group">
          {isVirtual ? (
            <span
              className="as-color-swatch-btn"
              data-testid="profile-color-virtual"
              title={getProfileColor(profile, options)}
              aria-hidden="true"
            >
              <span
                className="as-color-swatch-fill"
                style={{ backgroundColor: getProfileColor(profile, options) ?? '#9ce' }}
              />
            </span>
          ) : (
            <ColorPicker
              value={profile.color ?? ''}
              onChange={(color) =>
                onChange((p) => {
                  p.color = color;
                })
              }
            />
          )}
          <div>
            <h2 className="as-page-title">
              {tr('options_profileTabPrefix')}
              {profile.name}
            </h2>
            <p className="as-page-subtitle">
              <span className="as-badge" data-testid="profile-page-placeholder">
                <ProfileIcon profile={profile} options={options} size={12} />{' '}
                {tr('options_profileType' + editorType)}
              </span>
              {dispName(profile) !== profile.name && <> {dispName(profile)}</>}
            </p>
          </div>
        </div>
        <div className="as-page-actions">
          <Button
            size="sm"
            title={tr('options_exportPacFileHelp')}
            onClick={(e) => void exportScript(e, profile.name)}
          >
            <Download size={14} /> {tr('options_profileExportPac')}
          </Button>
          <Button size="sm" onClick={() => void cloneProfile(profile.name)}>
            <Copy size={14} /> {tr('options_cloneProfile')}
          </Button>
          <Button size="sm" onClick={() => void renameProfile(profile.name)}>
            <Pencil size={14} /> {tr('options_renameProfile')}
          </Button>
          <Button size="sm" variant="danger-ghost" onClick={() => void deleteProfile(profile.name)}>
            <Trash2 size={14} /> {tr('options_deleteProfile')}
          </Button>
        </div>
      </header>
      <Editor key={profile.name} profile={profile} onChange={onChange} />
    </>
  );
};
