import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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

const MENU_GAP = 4;
const VIEWPORT_MARGIN = 8;
const MENU_MAX_HEIGHT = 260;
const MENU_MIN_WIDTH = 190;
const FLIP_THRESHOLD = 160;

function computeMenuStyle(trigger: HTMLElement): React.CSSProperties {
  const rect = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
  const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;
  const openAbove = spaceBelow < FLIP_THRESHOLD && spaceAbove > spaceBelow;
  const minWidth = Math.max(MENU_MIN_WIDTH, rect.width);
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(rect.left, window.innerWidth - minWidth - VIEWPORT_MARGIN)
  );

  if (openAbove) {
    return {
      bottom: window.innerHeight - rect.top + MENU_GAP,
      left,
      minWidth,
      maxHeight: Math.max(80, Math.min(MENU_MAX_HEIGHT, spaceAbove)),
    };
  }
  return {
    top: rect.bottom + MENU_GAP,
    left,
    minWidth,
    maxHeight: Math.max(80, Math.min(MENU_MAX_HEIGHT, spaceBelow)),
  };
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
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePosition = () => {
      if (triggerRef.current) {
        setMenuStyle(computeMenuStyle(triggerRef.current));
      }
    };
    const onScroll = (e: Event) => {
      if (e.target === menuRef.current) return;
      updatePosition();
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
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

  const menu = open ? (
    <ul className="as-profile-select-menu" role="listbox" ref={menuRef} style={menuStyle}>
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
  ) : null;

  return (
    <div className="as-profile-select" ref={containerRef}>
      <button
        ref={triggerRef}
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

      {menu && createPortal(menu, document.body)}
    </div>
  );
};
