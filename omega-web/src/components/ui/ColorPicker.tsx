import React, { useEffect, useRef, useState } from 'react';
import { profileColors } from '../../lib/profiles';

export interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  palette?: string[];
  ariaLabel?: string;
}

function normalizeHex(color: string): string {
  const c = (color || '').trim();
  if (/^#[0-9a-fA-F]{3}$/.test(c)) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  }
  if (/^#[0-9a-fA-F]{6}$/.test(c)) {
    return c;
  }
  return '#0e7490';
}

export const ColorPicker: React.FC<ColorPickerProps> = ({
  value,
  onChange,
  palette = profileColors,
  ariaLabel = 'Choose profile color',
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || '#9ce');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(value || '#9ce');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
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

  return (
    <div className="as-color-picker" ref={rootRef}>
      <button
        type="button"
        className="as-color-swatch-btn"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="as-color-swatch-fill" style={{ backgroundColor: value || '#9ce' }} />
      </button>

      {open && (
        <div className="as-color-popover" role="dialog" aria-label={ariaLabel}>
          <div className="as-color-grid">
            {palette.map((hex) => {
              const selected = normalizeHex(hex).toLowerCase() === normalizeHex(value).toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  className={`as-color-chip ${selected ? 'is-selected' : ''}`.trim()}
                  style={{ backgroundColor: hex }}
                  aria-label={`Color ${hex}`}
                  onClick={() => {
                    onChange(hex);
                    setOpen(false);
                  }}
                />
              );
            })}
          </div>

          <div className="as-color-custom-row">
            <input
              type="color"
              className="as-color-native"
              aria-label="Custom color picker"
              value={normalizeHex(draft)}
              onChange={(e) => {
                setDraft(e.target.value);
                onChange(e.target.value);
              }}
            />
            <input
              type="text"
              className="as-input as-mono"
              aria-label="Hex color value"
              value={draft}
              onChange={(e) => {
                const next = e.target.value;
                setDraft(next);
                if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(next.trim())) {
                  onChange(next.trim());
                }
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
