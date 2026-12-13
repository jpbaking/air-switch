import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { dispName } from '../../lib/i18n';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';
import { ProfileIcon } from './ProfileIcon';

export interface ProfileSelectProps {
  profiles: OmegaProfile[];
  value: string;
  onChange: (profileName: string) => void;
  options?: OmegaOptions | Record<string, OmegaProfile> | null;
  defaultText?: string;
  formatName?: (profile: OmegaProfile) => string;
  disabled?: boolean;
  ariaLabel?: string;
}

export const ProfileSelect: React.FC<ProfileSelectProps> = ({
  profiles,
  value,
  onChange,
  options,
  defaultText,
  formatName,
  disabled = false,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selected = profiles.find((p) => p.name === value);
  const getLabel = (p: OmegaProfile) => (formatName ? formatName(p) : dispName(p));

  return (
    <div className="as-profile-select" ref={containerRef}>
      <button
        type="button"
        className="as-btn as-profile-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="as-profile-inline">
          {selected && <ProfileIcon profile={selected} options={options} />}
          <span>{selected ? getLabel(selected) : defaultText ?? value ?? ''}</span>
        </span>
        <ChevronDown size={14} />
      </button>

      {open && (
        <ul className="as-profile-select-menu" role="listbox">
          {defaultText !== undefined && (
            <li role="option" aria-selected={value === ''}>
              <button
                type="button"
                className={`as-profile-select-option ${value === '' ? 'is-selected' : ''}`.trim()}
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                <span style={{ flex: 1 }}>{defaultText}</span>
                {value === '' && <Check size={14} />}
              </button>
            </li>
          )}
          {profiles.map((p) => {
            const isSelected = p.name === value;
            return (
              <li key={p.name} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`as-profile-select-option ${isSelected ? 'is-selected' : ''}`.trim()}
                  onClick={() => {
                    onChange(p.name);
                    setOpen(false);
                  }}
                >
                  <ProfileIcon profile={p} options={options} />
                  <span style={{ flex: 1 }}>{getLabel(p)}</span>
                  {isSelected && <Check size={14} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
