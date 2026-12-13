import React, { useId, useState } from 'react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { ModalComponentProps, ProfileNameField, validateProfileName } from './shared';

export interface CloneProfileModalProps extends ModalComponentProps<string> {
  defaultName: string;
  profileExists: (name: string) => boolean;
}

export const CloneProfileModal: React.FC<CloneProfileModalProps> = ({
  defaultName,
  profileExists,
  onClose,
  onDismiss,
}) => {
  const formId = useId();
  const [newName, setNewName] = useState(defaultName);
  const error = validateProfileName(newName, profileExists);

  return (
    <Modal
      open
      onClose={onDismiss}
      title={tr('options_modalHeader_cloneProfile')}
      footer={
        <>
          <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
          <Button variant="primary" type="submit" form={formId} disabled={!!error}>
            {tr('options_cloneProfile')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) onClose(newName);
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
