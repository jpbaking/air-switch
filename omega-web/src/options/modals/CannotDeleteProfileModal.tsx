import React from 'react';
import { Button, Card, Modal, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { ModalComponentProps, stack } from './shared';

export interface CannotDeleteProfileModalProps extends ModalComponentProps<void> {
  refs: OmegaProfile[];
  options: OmegaOptions | null;
}

export const CannotDeleteProfileModal: React.FC<CannotDeleteProfileModalProps> = ({
  refs,
  options,
  onDismiss,
}) => (
  <Modal
    open
    size="sm"
    onClose={onDismiss}
    title={tr('options_modalHeader_cannotDeleteProfile')}
    footer={<Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>}
  >
    <p>{tr('options_profileReferredBy')}</p>
    <Card>
      <ul style={{ ...stack(6), listStyle: 'none', margin: 0, padding: 0 }}>
        {refs.map((p) => (
          <li key={p.name}>
            <span className="as-profile-inline">
              <ProfileIcon profile={p} options={options} />
              <span>{dispName(p)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
    <p>{tr('options_modifyReferringProfiles')}</p>
  </Modal>
);
