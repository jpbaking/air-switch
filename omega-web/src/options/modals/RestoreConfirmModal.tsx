import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { BackupSummary } from '../backup';
import { ModalComponentProps, stack } from './shared';

export interface RestoreConfirmModalProps extends ModalComponentProps<string> {
  summary: BackupSummary;
  /** Set when this brings back the settings from before a restore. */
  undoDate?: string;
}

export const RestoreConfirmModal: React.FC<RestoreConfirmModalProps> = ({
  summary,
  undoDate,
  onClose,
  onDismiss,
}) => (
  <Modal
    open
    size="md"
    onClose={onDismiss}
    title={tr(undoDate ? 'options_undoRestore' : 'options_restoreLocal')}
    footer={
      <>
        <Button onClick={onDismiss}>{tr('dialog_cancel')}</Button>
        <Button variant="danger" onClick={() => onClose('ok')}>
          {tr('options_restoreConfirmButton')}
        </Button>
      </>
    }
  >
    <div style={stack()}>
      <p>
        {undoDate
          ? tr('options_undoRestoreConfirm', [new Date(undoDate).toLocaleString()])
          : tr('options_restoreConfirm')}
      </p>
      <p data-testid="restore-summary">
        {tr('options_restoreSummary', [String(summary.profiles), String(summary.rules)])}
      </p>
      {summary.missingPasswords && (
        <div className="as-alert as-alert-warning" role="alert">
          <AlertTriangle size={14} /> {tr('options_restoreNoPasswords')}
        </div>
      )}
      <p className="as-help">{tr('options_restoreUndoHint')}</p>
    </div>
  </Modal>
);
