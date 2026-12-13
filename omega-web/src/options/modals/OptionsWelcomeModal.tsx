import React from 'react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import { ModalComponentProps } from './shared';

export interface OptionsWelcomeModalProps extends ModalComponentProps<'skip' | 'show'> {
  upgrade: boolean;
}

export const OptionsWelcomeModal: React.FC<OptionsWelcomeModalProps> = ({
  upgrade,
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    staticBackdrop
    onClose={onDismiss}
    title={tr('options_modalHeader_welcome')}
    footer={
      <>
        <Button onClick={() => onClose('skip')}>{tr('options_guideSkip')}</Button>
        <Button variant="primary" onClick={() => onClose('show')}>
          {tr('options_guideNext')}
        </Button>
      </>
    }
  >
    {upgrade ? (
      <>
        <p>{tr('options_welcomeUpgrade')}</p>
        <p>{tr('options_welcomeUpgradeGuide')}</p>
      </>
    ) : (
      <>
        <p>{tr('options_welcomeNormal')}</p>
        <p>{tr('options_welcomeNormalGuide')}</p>
      </>
    )}
  </Modal>
);
