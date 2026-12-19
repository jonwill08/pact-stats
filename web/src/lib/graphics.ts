import type { SeasonKey } from '../types.ts';
import type { Story } from './newsroom.ts';

export type GraphicRef = { src: string; poster?: string; alt: string };

function file(kind: 'preview' | 'poster', id: string) {
  return `graphics/${kind}/${id}.png`;
}

export function gameGraphicId(season: SeasonKey, key: string) {
  return `game-${season}-${key}`;
}

export function champGraphicId(season: SeasonKey) {
  return `champ-${season}`;
}

export function gameGraphic(season: SeasonKey, key: string, alt: string): GraphicRef {
  const id = gameGraphicId(season, key);
  return { src: file('preview', id), poster: file('poster', id), alt };
}

export function storyGraphic(story: Story): GraphicRef | null {
  if (story.category === 'game' && story.relatedGames[0]) {
    const teams = story.relatedTeams.join(' vs ') || 'two teams';
    return gameGraphic(story.season, story.relatedGames[0], `${story.headline} Graphic of ${teams}.`);
  }
  if (story.supporting?.champion && story.relatedGames[0]) {
    return {
      src: file('preview', champGraphicId(story.season)),
      poster: file('poster', champGraphicId(story.season)),
      alt: `${story.headline} Championship graphic.`,
    };
  }
  if (story.category === 'transaction') {
    if (story.kind === 'editorial' || !/^tx-[a-z0-9-]+$/.test(story.id)) return null;
    return {src:file('preview', story.id), alt:story.headline};
  }
  return null;
}

export function mediaGraphic(kind: 'power' | 'mvp' | 'dpoy' | 'stock' | 'fraud' | 'awards', season: SeasonKey, gamesLogged: number): GraphicRef {
  const id = `${kind}-${season}`;
  return {
    src: file('preview', id),
    poster: file('poster', id),
    alt: `Pact Network ${kind} graphic for ${season}${gamesLogged ? `, ${gamesLogged} logged games` : ''}. ${kind === 'awards' ? 'Official awards highlights.' : 'Unofficial reconstructed board.'}`,
  };
}
