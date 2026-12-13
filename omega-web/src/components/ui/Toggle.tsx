import React, { useId } from 'react';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  id?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}) => {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <label className="as-toggle-row" htmlFor={inputId}>
      <span className="as-toggle-text">
        <span className="as-label">{label}</span>
        {description && <span className="as-help">{description}</span>}
      </span>
      <span className="as-toggle-control">
        <input
          id={inputId}
          type="checkbox"
          className="as-toggle-input"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="as-toggle-track" aria-hidden="true">
          <span className="as-toggle-thumb" />
        </span>
      </span>
    </label>
  );
};
