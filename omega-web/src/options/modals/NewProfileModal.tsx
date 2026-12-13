import React, { useId, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Modal, ProfileIcon } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { OmegaProfile } from '../../lib/types';
import type { NewProfileSpec } from '../OptionsContext';
import { ModalComponentProps, ProfileNameField, dangerText, stack, validateProfileName } from './shared';

const PROFILE_TYPES = ['FixedProfile', 'SwitchProfile', 'PacProfile', 'VirtualProfile'] as const;

export interface NewProfileModalProps extends ModalComponentProps<NewProfileSpec> {
  profileExists: (name: string) => boolean;
  pacProfilesUnsupported?: boolean;
}

export const NewProfileModal: React.FC<NewProfileModalProps> = ({
  onClose,
  onDismiss,
  profileExists,
  pacProfilesUnsupported = false,
}) => {
  const formId = useId();
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);
  const [profileType, setProfileType] = useState<string>('FixedProfile');
  const error = validateProfileName(name, profileExists);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (error) return;
    onClose({ name, profileType });
  };

  return (
    <Modal
      open
      onClose={onDismiss}
      title={tr('options_modalHeader_newProfile')}
      footer={
        <>
          <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} disabled={!!error}>
            {tr('options_createProfile')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} style={stack(16)}>
        <ProfileNameField
          label={tr('options_newProfileName')}
          value={name}
          onChange={(v) => {
            setTouched(true);
            setName(v);
          }}
          error={touched ? error : null}
          autoFocus
        />
        <fieldset style={{ ...stack(10), border: 0, padding: 0, margin: 0 }}>
          <legend className="as-label">{tr('options_profileType')}</legend>
          {PROFILE_TYPES.map((type) => {
            const disabled = type === 'PacProfile' && pacProfilesUnsupported;
            return (
              <label key={type} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <input
                  type="radio"
                  name="profile-new-type"
                  value={type}
                  checked={profileType === type}
                  disabled={disabled}
                  onChange={() => setProfileType(type)}
                  style={{ marginTop: 3 }}
                />
                <span style={stack(2)}>
                  <span className="as-profile-inline as-label">
                    <ProfileIcon profile={{ name: '', profileType: type } as OmegaProfile} />
                    <span>{tr(`options_profileType${type}`)}</span>
                  </span>
                  <span className="as-help">{tr(`options_profileDesc${type}`)}</span>
                  {type === 'PacProfile' && !pacProfilesUnsupported && (
                    <span className="as-help">{tr('options_profileDescMorePacProfile')}</span>
                  )}
                  {type === 'PacProfile' && pacProfilesUnsupported && (
                    <span className="as-help" style={dangerText}>
                      <AlertTriangle size={12} /> {tr('options_pac_profile_unsupported_moz')}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
      </form>
    </Modal>
  );
};
