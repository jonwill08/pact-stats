export const THEME_KEY = 'pact-theme';
export type ThemeName = 'light' | 'dark';

function paletteKey(team: string | null | undefined): '' | 'algorithm' | 'ahmad' | 'cut' | 'tone' | 'ej' | 'vee' {
  const key = String(team || '').trim().toLowerCase();
  if (key === 'algorithm' || key === 'team algorithm') return 'algorithm';
  if (key === 'ahmad' || key === 'team ahmad' || key === 'beasley elite') return 'ahmad';
  if (['ej', 'team ej', 'wrist the syndicate', 'the syndicate'].includes(key)) return 'ej';
  if (['vee', 'team vee', 'team v'].includes(key)) return 'vee';
  if (['tone', 'team tone', 'crashout', 'team crashout'].includes(key)) return 'tone';
  if (key === 'cut' || key === 'team cut') return 'cut';
  return '';
}

export const THEME_COLOR: Record<string, string> = {
  light: '#FFFFFF',
  dark: '#002048',
  'light-algorithm': '#F6F1FB',
  'light-ahmad': '#F6F1FB',
  'dark-algorithm': '#160B28',
  'dark-ahmad': '#160B28',
  'light-cut': '#FFF5FA',
  'dark-cut': '#1A0C14',
  'light-tone': '#FFF5EC',
  'dark-tone': '#100E0D',
  'light-ej': '#F1F7FB',
  'dark-ej': '#060D17',
  'light-vee': '#F5F5F3',
  'dark-vee': '#08090B',
};

/** Algorithm, Ahmad, Cut, Tone, EJ, and Vee use a dark base. Every other visit starts light. */
export function baseThemeForTeam(team: string | null | undefined): ThemeName {
  return paletteKey(team) ? 'dark' : 'light';
}

/** An explicit light or dark choice wins. Otherwise the team scheme sets the base. */
export function resolveTheme(saved: string | null | undefined, team?: string | null): ThemeName {
  if (saved === 'light' || saved === 'dark') return saved;
  return baseThemeForTeam(team);
}

export function readSavedTheme(team?: string | null): ThemeName {
  try {
    return resolveTheme(localStorage.getItem(THEME_KEY), team);
  } catch {
    return baseThemeForTeam(team);
  }
}

export function themeColorFor(theme: ThemeName, team?: string | null): string {
  const palette = paletteKey(team);
  if (palette) return THEME_COLOR[`${theme}-${palette}`] || THEME_COLOR[theme];
  return THEME_COLOR[theme];
}

export function applyTheme(theme: ThemeName, team?: string | null) {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  const currentTeam = team ?? document.documentElement.dataset.team ?? '';
  if (meta) meta.setAttribute('content', themeColorFor(theme, currentTeam));
}

export function persistTheme(theme: ThemeName) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Storage can be blocked; the in-page choice still applies for this visit. */
  }
}

export function syncAppearance(team: string) {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  applyTheme(resolveTheme(saved, team), team);
}
