export const THEME_KEY = 'pact-theme';
export type ThemeName = 'light' | 'dark';

export const THEME_COLOR: Record<ThemeName, string> = {
  light: '#FFFFFF',
  dark: '#081B38',
};

/** First visits default to light. An explicit saved dark choice is kept. */
export function resolveTheme(saved: string | null | undefined): ThemeName {
  return saved === 'dark' ? 'dark' : 'light';
}

export function readSavedTheme(): ThemeName {
  try {
    return resolveTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: ThemeName) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[theme]);
}

export function persistTheme(theme: ThemeName) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Storage can be blocked; the in-page choice still applies for this visit. */
  }
}
