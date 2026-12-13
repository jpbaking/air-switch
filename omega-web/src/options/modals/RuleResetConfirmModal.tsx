import React from 'react';
import { Button, Card, Modal, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { ModalComponentProps } from './shared';

export interface RuleResetConfirmModalProps extends ModalComponentProps<string> {
  ruleProfile: OmegaProfile | undefined;
  ruleProfileName: string;
  options: OmegaOptions | null;
}

export const RuleResetConfirmModal: React.FC<RuleResetConfirmModalProps> = ({
  ruleProfile,
  ruleProfileName,
  options,
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    size="sm"
    onClose={onDismiss}
    title={tr('options_modalHeader_resetRules')}
    footer={
      <>
        <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
        <Button variant="primary" onClick={() => onClose('ok')}>
          {tr('options_resetRules')}
        </Button>
      </>
    }
  >
    <p>{tr('options_resetRulesConfirm')}</p>
    <Card>
      <span className="as-profile-inline">
        {ruleProfile && <ProfileIcon profile={ruleProfile} options={options} />}
        <span>{dispName(ruleProfile ?? ruleProfileName)}</span>
      </span>
    </Card>
  </Modal>
);
