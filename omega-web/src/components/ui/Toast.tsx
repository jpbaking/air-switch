import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { Button } from './Button';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  type: ToastType;
  message: string;
}

export interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'error'
      ? XCircle
      : toast.type === 'warning'
      ? AlertTriangle
      : Info;

  const iconColor =
    toast.type === 'success'
      ? 'var(--as-success)'
      : toast.type === 'error'
      ? 'var(--as-danger)'
      : toast.type === 'warning'
      ? 'var(--as-warning)'
      : 'var(--as-info)';

  return (
    <div className="as-toast-container" role="status" aria-live="polite">
      <div className={`as-toast as-toast-${toast.type}`}>
        <Icon size={18} color={iconColor} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1 }}>{toast.message}</span>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          aria-label="Dismiss"
          onClick={onDismiss}
        >
          <X size={14} />
        </Button>
      </div>
    </div>
  );
};
