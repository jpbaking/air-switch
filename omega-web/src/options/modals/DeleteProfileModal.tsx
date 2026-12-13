import React from 'react';
import { Button, Card, Modal, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { ModalComponentProps } from './shared';

export interface DeleteProfileModalProps extends ModalComponentProps<string> {
  profile: OmegaProfile;
  options: OmegaOptions | null;
}

export const DeleteProfileModal: React.FC<DeleteProfileModalProps> = ({
  profile,
  options,
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    size="sm"
    onClose={onDismiss}
    title={tr('options_modalHeader_deleteProfile')}
    footer={
      <>
        <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
        <Button variant="danger" onClick={() => onClose('ok')}>
          {tr('options_deleteProfile')}
        </Button>
      </>
    }
  >
    <p>{tr('options_deleteProfileConfirm')}</p>
    <Card>
      <span className="as-profile-inline">
        <ProfileIcon profile={profile} options={options} />
        <span>{dispName(profile)}</span>
      </span>
    </Card>
  </Modal>
);
