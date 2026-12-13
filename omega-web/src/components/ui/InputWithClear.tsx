import React, { useState } from 'react';
import { X, RotateCcw } from 'lucide-react';

export interface InputWithClearProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}

export const InputWithClear: React.FC<InputWithClearProps> = ({
  value,
  onChange,
  invalid = false,
  className = '',
  ...rest
}) => {
  const [previousValue, setPreviousValue] = useState('');

  const handleToggle = () => {
    if (value) {
      setPreviousValue(value);
      onChange('');
    } else if (previousValue) {
      onChange(previousValue);
      setPreviousValue('');
    }
  };

  return (
    <div className="as-input-clear-wrap">
      <input
        className={`as-input ${invalid ? 'is-invalid' : ''} ${className}`.trim()}
        value={value}
        onChange={(e) => {
          if (e.target.value) setPreviousValue('');
          onChange(e.target.value);
        }}
        {...rest}
      />
      {(value || previousValue) && (
        <button
          type="button"
          className="as-input-clear-btn"
          aria-label={value ? 'Clear input' : 'Restore input'}
          onClick={handleToggle}
        >
          {value ? <X size={14} /> : <RotateCcw size={13} />}
        </button>
      )}
    </div>
  );
};
