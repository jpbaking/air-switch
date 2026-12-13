import React from 'react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { ModalComponentProps } from './shared';

export const ApplyOptionsConfirmModal: React.FC<ModalComponentProps<string>> = ({
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    size="sm"
    onClose={onDismiss}
    title={tr('options_modalHeader_applyOptions')}
    footer={
      <>
        <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
        <Button variant="primary" onClick={() => onClose('ok')}>
          {tr('options_apply')}
        </Button>
      </>
    }
  >
    <p>{tr('options_applyOptionsRequired')}</p>
    <p>{tr('options_applyOptionsConfirm')}</p>
  </Modal>
);
