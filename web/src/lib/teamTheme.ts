import { preferenceKey } from './myPact.ts';
import { teamId, type AccountProfile } from './myPactAccount.ts';
import { playerMembership } from './myPact.ts';
import { syncAppearance } from './theme.ts';
import type { Consts } from '../types.ts';

export const TEAM_THEME_KEY = 'pact.team';
export const TEAM_THEME_EVENT = 'pact-team-theme';

export type TeamPalette = 'algorithm' | 'ahmad' | 'cut' | 'tone' | 'ej' | 'vee' | '';

const PALETTE: Record<string, TeamPalette> = {
  algorithm: 'algorithm',
  'team algorithm': 'algorithm',
  ahmad: 'ahmad',
  'team ahmad': 'ahmad',
  'beasley elite': 'ahmad',
  cut: 'cut',
  'team cut': 'cut',
  tone: 'tone',
  'team tone': 'tone',
  crashout: 'tone',
  'team crashout': 'tone',
  ej: 'ej',
  'team ej': 'ej',
  'wrist the syndicate': 'ej',
  'the syndicate': 'ej',
  vee: 'vee',
  'team vee': 'vee',
  'team v': 'vee',
};

export function paletteForTeam(team: string | null | undefined): TeamPalette {
  const key = String(team || '').trim().toLowerCase();
  return PALETTE[key] ?? '';
}

export type HeaderLogo = { key: 'pact' | 'algorithm' | 'cut' | 'ahmad' | 'tone' | 'ej' | 'vee'; src: string; /** Small copy for icons and the header. */ mark: string; alt: string };

/** Team artwork never falls back to the league identity. */
export function teamLogoForTeam(team: string | null | undefined): HeaderLogo | null {
  const palette = paletteForTeam(team);
  if (palette === 'algorithm') return { key: 'algorithm', src: 'images/algorithm-logo.webp', mark: 'images/algorithm-logo-mark.webp', alt: 'Team Algorithm' };
  if (palette === 'ej') return { key: 'ej', src: 'images/ej-wrist-syndicate-logo.webp', mark: 'images/ej-wrist-syndicate-logo-mark.webp', alt: 'Wrist The Syndicate (Team EJ)' };
  if (palette === 'vee') return { key: 'vee', src: 'images/vee-astronaut-logo.webp', mark: 'images/vee-astronaut-logo-mark.webp', alt: 'Team Vee' };
  if (palette === 'tone') return { key: 'tone', src: 'images/tone-crashout-logo.webp', mark: 'images/tone-crashout-logo-mark.webp', alt: 'Team Crashout (Team Tone)' };
  if (palette === 'cut') return { key: 'cut', src: 'images/cut-logo.webp', mark: 'images/cut-logo-mark.webp', alt: 'Team Cut' };
  if (palette === 'ahmad') return { key: 'ahmad', src: 'images/beasley-elite-logo.webp', mark: 'images/beasley-elite-logo-mark.webp', alt: 'Beasley Elite' };
  return null;
}

/** The site header may use league branding when no team artwork exists. */
export function headerLogoForTeam(team: string | null | undefined): HeaderLogo {
  return teamLogoForTeam(team) ?? { key: 'pact', src: 'images/pact-elite-logo.webp', mark: 'images/pact-elite-logo-mark.webp', alt: 'Pact Elite' };
}

/** The career hero uses actual current membership, not a viewer preference. */
export function careerCardTeam(player: string, membership: { team: string; conflict: boolean; freeAgent: boolean }, followed: string): string {
  if (!player) return followed;
  return membership.conflict || membership.freeAgent ? '' : membership.team;
}

export function datasetForTeam(team: string | null | undefined): string {
  const palette = paletteForTeam(team);
  if (palette) return palette;
  const slug = String(team || '')
    .replace(/^Team\s+/i, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug;
}

export function readGuestFavoriteTeam(): string {
  try {
    const raw = localStorage.getItem(preferenceKey);
    const data = raw ? JSON.parse(raw) : {};
    return typeof data?.team === 'string' ? data.team : '';
  } catch {
    return '';
  }
}

export function readPersistedThemeTeam(): string {
  try {
    return localStorage.getItem(TEAM_THEME_KEY) || readGuestFavoriteTeam();
  } catch {
    return '';
  }
}

export function rosterTeamForPlayer(consts: Consts, player: string, liveCaptains?: Record<string, string>): string {
  if (!player) return '';
  const membership = playerMembership(liveCaptains ? { ...consts, CAPT3: liveCaptains } : consts, player);
  return membership.conflict ? '' : membership.team;
}

export function favoriteTeamFromAccount(profile: AccountProfile | null, teams: string[]): string {
  if (!profile?.preferences.favorite_team_id) return '';
  return teams.find((team) => teamId(team) === profile.preferences.favorite_team_id) || '';
}

/** Favorite chosen in My Pact wins. Signed-in roster team is next. Guests use the local favorite. */
export function resolveThemeTeam(input: {
  signedIn: boolean;
  favoriteTeam: string;
  rosterTeam: string;
  guestFavorite: string;
}): string {
  if (input.favoriteTeam) return input.favoriteTeam;
  if (input.signedIn && input.rosterTeam) return input.rosterTeam;
  if (!input.signedIn && input.guestFavorite) return input.guestFavorite;
  return '';
}

export function applyTeamTheme(team: string) {
  const root = document.documentElement;
  const dataset = datasetForTeam(team);
  if (dataset) root.dataset.team = dataset;
  else delete root.dataset.team;
  try {
    if (team) localStorage.setItem(TEAM_THEME_KEY, team);
    else localStorage.removeItem(TEAM_THEME_KEY);
  } catch {
    /* Storage can be blocked; the in-page theme still applies for this visit. */
  }
  syncAppearance(team);
}

export function notifyFavoritesChanged() {
  window.dispatchEvent(new Event(TEAM_THEME_EVENT));
}
