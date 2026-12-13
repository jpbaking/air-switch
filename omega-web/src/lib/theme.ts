import type { ThemeEntry } from './types';

export async function loadThemesList(): Promise<ThemeEntry[]> {
  try {
    const res = await fetch('./lib/themes/themes.json');
    if (!res.ok) return [];
    const data = (await res.json()) as Record<string, { dark?: boolean; [k: string]: unknown }>;
    return Object.entries(data).map(([key, val]) => ({
      ...val,
      name: key,
      key: `others/base16-${key}`,
      displayName: `(${val.dark ? 'Dark' : 'Light'}) ${key}`,
    }));
  } catch {
    return [];
  }
}

export const THEME_MODE_PREFIX = '/* airswitch-mode:';

export function detectBuiltInThemeMode(css: string): 'auto' | 'dark' | 'light' | 'custom' {
  if (!css) return 'auto';
  if (css.startsWith(`${THEME_MODE_PREFIX}default-dark */`)) return 'dark';
  if (css.startsWith(`${THEME_MODE_PREFIX}default-light */`)) return 'light';
  return 'custom';
}

export async function buildThemeCss(themeKey: string): Promise<string> {
  if (!themeKey) return '';
  const getText = (url: string) => fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Failed to fetch ${url}`);
    return r.text();
  });
  const [variableCss, themeCss, baseCss] = await Promise.all([
    getText('./lib/themes/variable.css'),
    getText(`./lib/themes/${themeKey}.css`),
    getText('./lib/themes/base.css'),
  ]);
  const body = [variableCss, themeCss, baseCss].join('\n');
  if (themeKey === 'default-dark' || themeKey === 'default-light') {
    return `${THEME_MODE_PREFIX}${themeKey} */\n${body}`;
  }
  return body;
}

export function applyCustomCss(css: string): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.querySelector<HTMLStyleElement>('style.om-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.className = 'om-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css || '';
}
