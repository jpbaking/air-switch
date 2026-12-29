import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../components/ui';
import { tr } from '../lib/i18n';
import { useOmegaTarget } from '../lib/omegaTarget';
import type { OmegaTargetApi } from '../lib/types';

export interface ProxyNotControllableViewProps {
  reason: string;
  onCancel: () => void;
  onManage: () => void;
  onLearnMore: () => void;
}

/** Falls back to the generic details message when no reason-specific one exists. */
function detailsMessage(target: OmegaTargetApi, reason: string): string {
  const specificKey = 'popup_proxyNotControllableDetails_' + reason;
  let specific = '';
  try {
    specific = target.getMessage(specificKey);
  } catch {
    specific = '';
  }
  return specific || tr('popup_proxyNotControllableDetails');
}

export const ProxyNotControllableView: React.FC<ProxyNotControllableViewProps> = ({
  reason,
  onCancel,
  onManage,
  onLearnMore,
}) => {
  const target = useOmegaTarget();
  return (
  <div className="as-popup-panel proxy-not-controllable" role="alert">
    <div className="as-popup-panel-title as-popup-text-danger">
      <ShieldAlert size={16} />
      <span>{tr('popup_proxyNotControllable_' + reason)}</span>
    </div>
    <p className="as-help">{detailsMessage(target, reason)}</p>
    <div className="as-popup-actions proxy-not-controllable-controls">
      <Button onClick={onCancel}>{tr('dialog_cancel')}</Button>
      <Button variant="ghost" onClick={onLearnMore}>
        {tr('popup_learnMore')}
      </Button>
      <Button variant="primary" onClick={onManage}>
        {tr('popup_proxyNotControllableManage')}
      </Button>
    </div>
  </div>
  );
};
