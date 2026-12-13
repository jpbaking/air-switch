import React from 'react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { ModalComponentProps, dangerText } from './shared';

export const ResetOptionsConfirmModal: React.FC<ModalComponentProps<string>> = ({
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    size="sm"
    onClose={onDismiss}
    title={tr('options_modalHeader_resetOptions')}
    footer={
      <>
        <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
        <Button variant="danger" onClick={() => onClose('ok')}>
          {tr('options_reset')}
        </Button>
      </>
    }
  >
    <p style={dangerText}>{tr('options_resetOptionsConfirm')}</p>
  </Modal>
);
