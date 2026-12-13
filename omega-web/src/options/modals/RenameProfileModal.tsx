import React, { useId, useState } from 'react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { ModalComponentProps, ProfileNameField, validateProfileName } from './shared';

export interface RenameProfileModalProps extends ModalComponentProps<string> {
  fromName: string;
  profileExists: (name: string) => boolean;
}

export const RenameProfileModal: React.FC<RenameProfileModalProps> = ({
  fromName,
  profileExists,
  onClose,
  onDismiss,
}) => {
  const formId = useId();
  const [newName, setNewName] = useState(fromName);
  const error = validateProfileName(newName, profileExists, fromName);

  return (
    <Modal
      open
      onClose={onDismiss}
      title={tr('options_modalHeader_renameProfile')}
      footer={
        <>
          <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} disabled={!!error || newName === fromName}>
            {tr('options_renameProfile')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          if (!error && newName !== fromName) onClose(newName);
        }}
      >
        <ProfileNameField
          label={tr('options_renameProfileName')}
          value={newName}
          onChange={setNewName}
          error={error}
          autoFocus
        />
      </form>
    </Modal>
  );
};
