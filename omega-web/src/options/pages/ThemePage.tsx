import React, { useEffect, useState } from 'react';
import { Code2, Contrast, Moon, Sun, X } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { detectBuiltInThemeMode, loadThemesList } from '../../lib/theme';
import type { ThemeEntry } from '../../lib/types';
import { useOptions } from '../OptionsContext';
import { PageHeader, rowStyle, stackStyle } from './PageHeader';

const SAVED_CUSTOM_CSS_KEY = 'airswitch.savedCustomCss';

function readSavedCustomCss(): string {
  try {
    return localStorage.getItem(SAVED_CUSTOM_CSS_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeSavedCustomCss(css: string): void {
  try {
    if (css) localStorage.setItem(SAVED_CUSTOM_CSS_KEY, css);
    else localStorage.removeItem(SAVED_CUSTOM_CSS_KEY);
  } catch {
    // ignore storage errors
  }
}

export const ThemePage: React.FC = () => {
  const { options, setOption, changeTheme } = useOptions();
  const [themeItems, setThemeItems] = useState<ThemeEntry[]>([]);
  const [selectedKey, setSelectedKey] = useState('');
  const [customUnlocked, setCustomUnlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadThemesList().then((items) => {
      if (!cancelled) setThemeItems(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentCss = (options?.['-customCss'] as string) ?? '';
  const detectedMode = detectBuiltInThemeMode(currentCss);

  // Remember any active custom CSS (handwritten or base16 preset) so switching back to Custom restores it.
  useEffect(() => {
    if (detectedMode === 'custom' && currentCss) {
      writeSavedCustomCss(currentCss);
    }
  }, [detectedMode, currentCss]);

  if (!options) return null;

  const mode: 'auto' | 'dark' | 'light' | 'custom' =
    customUnlocked || detectedMode === 'custom' ? 'custom' : detectedMode;
  const isBuiltInMode = mode !== 'custom';

  const selectAuto = () => {
    setSelectedKey('');
    setCustomUnlocked(false);
    void changeTheme('');
  };

  const selectBuiltIn = (key: 'default-dark' | 'default-light') => {
    setSelectedKey('');
    setCustomUnlocked(false);
    void changeTheme(key);
  };

  const selectCustom = () => {
    setCustomUnlocked(true);
    if (detectedMode !== 'custom') {
      const saved = readSavedCustomCss();
      setOption('-customCss', saved);
    }
  };

  const selectPreset = (key: string) => {
    setSelectedKey(key);
    if (!key) {
      selectAuto();
      return;
    }
    setCustomUnlocked(true);
    void changeTheme(key);
  };

  const clearCustom = () => {
    setSelectedKey('');
    writeSavedCustomCss('');
    setCustomUnlocked(false);
    void changeTheme('');
  };

  const placeholder =
    mode === 'auto'
      ? 'Following system light/dark theme automatically. Click Custom or choose a preset to edit CSS.'
      : mode === 'dark'
      ? 'Using built-in Dark theme. Click Custom or choose a preset to edit CSS.'
      : mode === 'light'
      ? 'Using built-in Light theme. Click Custom or choose a preset to edit CSS.'
      : '/* Enter custom CSS rules */';

  return (
    <>
      <PageHeader title="Theme" />
      <Card title="Theme">
        <div style={stackStyle}>
          <div style={rowStyle}>
            <Button variant={mode === 'auto' ? 'primary' : 'default'} onClick={selectAuto}>
              <Contrast size={15} /> Auto
            </Button>
            <Button
              variant={mode === 'dark' ? 'primary' : 'default'}
              onClick={() => selectBuiltIn('default-dark')}
            >
              <Moon size={15} /> Dark
            </Button>
            <Button
              variant={mode === 'light' ? 'primary' : 'default'}
              onClick={() => selectBuiltIn('default-light')}
            >
              <Sun size={15} /> Light
            </Button>
            <Button variant={mode === 'custom' ? 'primary' : 'default'} onClick={selectCustom}>
              <Code2 size={15} /> Custom
            </Button>
            {mode === 'custom' && (
              <Button variant="ghost" onClick={clearCustom}>
                <X size={15} /> Clear
              </Button>
            )}
            <select
              className="as-select"
              style={{ width: 'auto', minWidth: 200 }}
              aria-label="Theme preset"
              value={selectedKey}
              onChange={(e) => selectPreset(e.target.value)}
            >
              <option value="">Base16 presets…</option>
              {themeItems.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.displayName}
                </option>
              ))}
            </select>
          </div>
          <p className="as-help">
            <a href="https://en.wikipedia.org/wiki/CSS" target="_blank" rel="noreferrer">
              Cascading Style Sheets (CSS) Wiki
            </a>
          </p>
          <textarea
            className="as-textarea as-mono"
            aria-label="Custom CSS"
            rows={30}
            spellCheck={false}
            disabled={isBuiltInMode}
            placeholder={placeholder}
            value={isBuiltInMode ? '' : currentCss}
            onChange={(e) => {
              const next = e.target.value;
              writeSavedCustomCss(next);
              setOption('-customCss', next);
            }}
          />
        </div>
      </Card>
    </>
  );
};
