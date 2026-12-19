import { useMemo, useState } from 'react';
import { SEASON_NAME, type SeasonKey } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { gameHash, playerHash, teamHash, viewHash } from '../lib/hash';
import { buildNewsroom, filterStories, type Story, type StoryKind } from '../lib/newsroom';
import { cx, shortTeam } from '../lib/format';
import { Empty, PageHead, TeamMark } from '../components/ui';

const FILTERS: { id: StoryKind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'move', label: 'Moves' },
  { id: 'record', label: 'Records' },
  { id: 'performance', label: 'Performances' },
  { id: 'result', label: 'Results' },
  { id: 'note', label: 'Notes' },
];

function storyHref(story: Story, season: SeasonKey) {
  if (story.hrefKind === 'game' && story.gameKey) return gameHash(story.season, story.gameKey);
  if (story.hrefKind === 'player' && story.player) return playerHash(story.season, story.player);
  if (story.hrefKind === 'team' && story.team) return teamHash(story.season, story.team);
  if (story.hrefKind === 'awards') return viewHash(story.season, 'league-awards');
  if (story.hrefKind === 'records') return viewHash(story.season, 'records-book');
  if (story.hrefKind === 'moves') return viewHash(season === 's1' ? 's2' : season, 'league-moves');
  return viewHash(story.season, 'league-news');
}

function StoryCard({ story, season }: { story: Story; season: SeasonKey }) {
  const href = storyHref(story, season);
  return (
    <article className="rounded-lg border border-line bg-panel px-3 py-3 shadow-card">
      <div className="flex items-start gap-3">
        {story.team ? <TeamMark team={story.team} className="mt-0.5 h-8 w-8" /> : <span className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-md bg-navy font-display text-[10px] font-extrabold text-gold">PN</span>}
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{story.dateLabel} · {story.kicker}</div>
          <h2 className="mt-1 font-display text-xl font-extrabold uppercase leading-tight tracking-wide">
            <a href={href} className="hit hover:text-accent">{story.title}</a>
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{story.body}</p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
            {story.player && <a className="hit text-accent" href={playerHash(story.season, story.player)}>{story.player}</a>}
            {story.team && <a className="hit text-accent" href={teamHash(story.season, story.team)}>{shortTeam(story.team)}</a>}
            {story.gameKey && <a className="hit text-accent" href={gameHash(story.season, story.gameKey)}>Box score</a>}
          </div>
        </div>
      </div>
    </article>
  );
}

export function Newsroom() {
  const { seasons, consts } = useLeague();
  const { season } = useRoute();
  const [kind, setKind] = useState<StoryKind | 'all'>('all');
  const feed = useMemo(() => buildNewsroom(season, seasons, consts.TX, consts), [season, seasons, consts]);
  const stories = filterStories(feed.stories, kind);
  const earlier = filterStories(feed.earlier, kind);

  return (
    <div>
      <PageHead
        kicker="Pact Network"
        title="Newsroom"
        sub={`${SEASON_NAME[season]} stories from logged games, records, and recorded transactions. A story appears only after the game or move is saved.`}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={cx('hit rounded-full border px-3 py-1 text-xs font-semibold', kind === f.id ? 'border-accent bg-accent text-ink' : 'border-line text-muted')}
            aria-pressed={kind === f.id}
            onClick={() => setKind(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {feed.emptyGames && (
        <Empty>
          No {SEASON_NAME[season]} games logged yet. Game recaps, records, and standout performances will land here after a game is saved.
          {stories.some((s) => s.kind === 'move' || s.kind === 'note') ? ' Season transactions are listed below.' : ''}
        </Empty>
      )}

      <ol className="mt-4 grid gap-3">
        {stories.map((story) => (
          <li key={story.id}><StoryCard story={story} season={season} /></li>
        ))}
      </ol>
      {!stories.length && !feed.emptyGames && <Empty>No {kind === 'all' ? '' : kind + ' '}stories for {SEASON_NAME[season]} yet.</Empty>}
      {!stories.length && feed.emptyGames && kind !== 'all' && kind !== 'move' && kind !== 'note' && (
        <p className="mt-3 text-sm text-muted">No {kind} stories for {SEASON_NAME[season]} until games are logged.</p>
      )}

      {feed.emptyGames && earlier.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Earlier seasons</h2>
          <p className="mt-1 text-sm text-muted">Champions, records, and standout games from seasons that already have logged results.</p>
          <ol className="mt-3 grid gap-3">
            {earlier.map((story) => (
              <li key={'earlier-' + story.id}><StoryCard story={story} season={season} /></li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
