import type { SeasonKey } from '../types.ts';

export type ShareKind = 'player' | 'team' | 'game';

/** File-safe and reversible, so two gamertags can never land on the same page. */
export function shareSlug(id: string) {
  return Array.from(new TextEncoder().encode(id), (b) => {
    const ch = String.fromCharCode(b);
    return /[A-Za-z0-9_-]/.test(ch) ? ch : '~' + b.toString(16).padStart(2, '0');
  }).join('');
}

/**
 * Chat apps never see what follows the # in a link, so a hash link cannot have its own preview.
 * scripts/build-share-pages.mjs writes a small page at each of these paths with the preview
 * tags, and it sends people on to the real page.
 */
export function sharePath(kind: ShareKind, season: SeasonKey, id: string) {
  return `share/${season}/${kind}/${shareSlug(id)}.html`;
}

/** Always names the season, so an old link still opens the same season after a new one starts. */
export function shareTarget(kind: ShareKind, season: SeasonKey, id: string) {
  if (kind === 'game') return `#${season}-game-${id}`;
  return `#${season}-${kind === 'player' ? 'p' : 't'}/${encodeURIComponent(id)}`;
}
