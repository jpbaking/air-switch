import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { Button, InputWithClear, Modal } from '../../components/ui';
import { tr } from '../../lib/i18n';
import type { ProxyAuth } from '../../lib/types';

export interface FixedAuthModalProps {
  open: boolean;
  auth?: ProxyAuth;
  /** False shows the "authentication not supported for this protocol" warning. */
  authSupported?: boolean;
  protocolDisp?: string;
  onSave: (auth: ProxyAuth | undefined) => void;
  onClose: () => void;
}

export const FixedAuthModal: React.FC<FixedAuthModalProps> = ({
  open,
  auth,
  authSupported = true,
  protocolDisp = '',
  onSave,
  onClose,
}) => {
  const [username, setUsername] = useState(auth?.username ?? '');
  const [password, setPassword] = useState(auth?.password ?? '');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(auth?.username ?? '');
    setPassword(auth?.password ?? '');
    setShowPassword(false);
  }, [open, auth]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    onSave(username ? { username, password } : undefined);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size={authSupported ? 'sm' : 'lg'}
      title={tr('options_modalHeader_proxyAuth')}
      footer={
        <>
          {(auth?.username || username || password) && (
            <Button
              variant="danger-ghost"
              style={{ marginRight: 'auto' }}
              onClick={() => onSave(undefined)}
            >
              Clear &amp; Save
            </Button>
          )}
          <Button onClick={onClose}>{tr('dialog_cancel')}</Button>
          <Button variant="primary" onClick={() => submit()}>
            {tr('dialog_save')}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!authSupported && (
          <div className="as-alert as-alert-danger" role="alert">
            <AlertTriangle size={14} /> {tr('options_proxy_authNotSupported', [protocolDisp])}
          </div>
        )}
        <label className="as-field">
          <span className="as-sr-only">{tr('options_proxyAuthUsername')}</span>
          <InputWithClear
            type="text"
            autoFocus
            aria-label={tr('options_proxyAuthUsername')}
            placeholder={tr('options_proxyAuthUsername')}
            value={username}
            onChange={setUsername}
          />
        </label>
        <div className="as-field" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {username ? (
            <input
              className="as-input"
              style={{ flex: 1 }}
              type={showPassword ? 'text' : 'password'}
              aria-label={tr('options_proxyAuthPassword')}
              placeholder={tr('options_proxyAuthPassword')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          ) : (
            <input
              className="as-input"
              style={{ flex: 1 }}
              type="text"
              value=""
              aria-label={tr('options_proxyAuthPassword')}
              placeholder={tr('options_proxyAuthNone')}
              disabled
            />
          )}
          <Button
            iconOnly
            disabled={!username}
            title={tr(showPassword ? 'options_proxyAuthHidePassword' : 'options_proxyAuthShowPassword')}
            aria-label={tr(showPassword ? 'options_proxyAuthHidePassword' : 'options_proxyAuthShowPassword')}
            onClick={() => setShowPassword((v) => !v)}
          >
            {showPassword ? <Eye size={14} /> : <EyeOff size={14} />}
          </Button>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
};
