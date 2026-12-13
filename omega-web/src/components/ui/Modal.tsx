import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  staticBackdrop?: boolean;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  staticBackdrop = false,
}) => {
  useEffect(() => {
    if (!open || staticBackdrop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, staticBackdrop, onClose]);

  if (!open) return null;

  const sizeClass = size === 'sm' ? 'as-modal-sm' : size === 'lg' ? 'as-modal-lg' : '';

  return (
    <div
      className="as-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (!staticBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`as-modal ${sizeClass}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        <div className="as-modal-header">
          <h3 className="as-modal-title">{title}</h3>
          {!staticBackdrop && (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label="Close"
              onClick={onClose}
            >
              <X size={16} />
            </Button>
          )}
        </div>
        <div className="as-modal-body">{children}</div>
        {footer && <div className="as-modal-footer">{footer}</div>}
      </div>
    </div>
  );
};
