import React, { useId } from 'react';
import { Info } from 'lucide-react';
import { tr } from '../../lib/i18n';
import { isProfileNameHidden, isProfileNameReserved } from '../../lib/profiles';

export const dangerText: React.CSSProperties = { color: 'var(--as-danger)' };

export const stack = (gap = 12): React.CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  gap,
});

export interface ModalComponentProps<R = unknown> {
  onClose: (result: R) => void;
  onDismiss: () => void;
}

export type NameError = 'required' | 'reserved' | 'conflict' | null;

export function validateProfileName(
  value: string,
  exists: (name: string) => boolean,
  allowName?: string
): NameError {
  if (!value) return 'required';
  if (isProfileNameReserved(value)) return 'reserved';
  if (value !== allowName && exists(value)) return 'conflict';
  return null;
}

export const ProfileNameField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: NameError;
  autoFocus?: boolean;
}> = ({ label, value, onChange, error, autoFocus }) => {
  const id = useId();
  const helpId = `${id}-help`;
  return (
    <div className="as-field">
      <label className="as-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        className={`as-input ${error ? 'is-invalid' : ''}`.trim()}
        required
        autoFocus={autoFocus}
        value={value}
        aria-invalid={!!error}
        aria-describedby={helpId}
        onChange={(e) => onChange(e.target.value)}
      />
      <div id={helpId}>
        {error === 'required' && <p className="as-help" style={dangerText}>{tr('options_profileNameEmpty')}</p>}
        {error === 'reserved' && (
          <p className="as-help" style={dangerText}>{tr('options_profileNameReserved')}</p>
        )}
        {error === 'conflict' && (
          <p className="as-help" style={dangerText}>{tr('options_profileNameConflict')}</p>
        )}
        {!error && value && isProfileNameHidden(value) && (
          <p className="as-help">
            <Info size={12} /> {tr('options_profileNameHidden')}
          </p>
        )}
      </div>
    </div>
  );
};

/**
 * Translates `key` and splices React nodes in place of its substitutions, so
 * interactive controls can sit inside a localized sentence.
 */
export function trWithNodes(key: string, nodes: React.ReactNode[]): React.ReactNode[] {
  const markers = nodes.map((_, i) => `\u0000${i}\u0000`);
  const text = tr(key, markers);
  const parts = text.split(/\u0000(\d+)\u0000/);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <React.Fragment key={i}>{nodes[Number(part)]}</React.Fragment>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}
