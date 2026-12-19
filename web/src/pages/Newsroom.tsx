import { useMemo, useState } from 'react';
import { SEASONS, SEASON_NAME } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { gameHash, playerHash, storyHash, teamHash, viewHash } from '../lib/hash';
import {
  buildNewsroom,
  filterStories,
  layoutNewsroom,
  lookupStory,
  newsroomMoves,
  phaseCopy,
  type Story,
  type StoryFilter,
} from '../lib/newsroom';
import { cx, shortTeam } from '../lib/format';
import { Empty, PageHead, TeamMark } from '../components/ui';

const FILTERS: { id: StoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'transaction', label: 'Transactions' },
  { id: 'game', label: 'Games' },
  { id: 'record', label: 'Records' },
  { id: 'award', label: 'Awards' },
];

const CATEGORY_LABEL: Record<Story['category'], string> = {
  transaction: 'Transaction',
  game: 'Game',
  record: 'Record',
  award: 'Award',
};

function metaLine(story: Story) {
  const bits = [story.publishedAt, CATEGORY_LABEL[story.category], SEASON_NAME[story.season]].filter(Boolean);
  return bits.join(' · ');
}

export function StoryLinks({ story }: { story: Story }) {
  const { seasons, consts, live } = useLeague();
  function playerTarget(name: string) {
    const norm = (n: string) => n.trim().toLowerCase();
    const tag = norm(name);
    const roster = [
      ...consts.CONTRACTS4.flatMap(t => t.rows.map(r => r[1])),
      ...consts.FREE_AGENTS.map(r => r[1]), ...Object.values(consts.CAPT3),
      ...(live?.teams.map(t => t.captain_gamertag) ?? []),
    ].find(n => n && norm(n) === tag);
    if (story.season === 's4' && roster) return { name: roster, season: 's4' as const };
    for (const season of [story.season, ...SEASONS.slice().reverse()]) {
      const found = [...seasons[season].players, ...seasons[season].po_players].find(p => norm(p.player) === tag);
      if (found) return { name: found.player, season };
    }
    return null;
  }
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
      {story.relatedPlayers.map((name) => {
        const target = playerTarget(name);
        return target ? <a key={'p-' + name} className="hit text-accent" href={playerHash(target.season, target.name)}>{target.name}</a>
          : <span key={'p-' + name} className="text-muted">{name}</span>;
      })}
      {story.relatedTeams.map((team) => (
        <a key={'t-' + team} className="hit text-accent" href={teamHash(story.season, team)}>{shortTeam(team)}</a>
      ))}
      {story.relatedGames.map((key) => (
        <a key={'g-' + key} className="hit text-accent" href={gameHash(story.season, key)}>Box score</a>
      ))}
    </div>
  );
}

function StoryHeadline({ story, className }: { story: Story; className?: string }) {
  return (
    <a href={storyHash(story.season, story.id)} className={cx('hit hover:text-accent', className)}>
      {story.headline}
    </a>
  );
}

function TopStory({ story }: { story: Story }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-sm">
      {story.artwork && <a href={storyHash(story.season, story.id)} tabIndex={-1} aria-hidden="true"><img className="aspect-[16/8] w-full object-cover" src={story.artwork} alt="" /></a>}
      <div className={cx('flex flex-1 flex-col p-4 sm:p-6', !story.artwork && 'bg-soft')}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Top story · {metaLine(story)}</div>
      <div className="mt-2 flex gap-3">
        {story.relatedTeams[0] ? <TeamMark team={story.relatedTeams[0]} className="mt-1 h-10 w-10" /> : null}
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[1.65rem] font-extrabold leading-[1.12] tracking-tight sm:text-4xl">
            <StoryHeadline story={story} />
          </h2>
          {story.summary && <p className="mt-2 text-sm leading-relaxed text-muted">{story.summary}</p>}
          <StoryLinks story={story} />
        </div>
      </div>
      <div className="mt-auto pt-5"><a className="hit inline-flex rounded-md bg-accent px-3 py-2 text-xs font-bold text-ink" href={storyHash(story.season, story.id)}>Read full story →</a></div>
      </div>
    </article>
  );
}

function BreakingRow({ story }: { story: Story }) {
  return (
    <article className="border-b border-line py-2.5 last:border-b-0">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
      <h3 className="mt-0.5 font-display text-lg font-extrabold leading-snug tracking-tight">
        <StoryHeadline story={story} />
      </h3>
    </article>
  );
}

function AroundItem({ story }: { story: Story }) {
  return (
    <li className="flex gap-2 py-2">
      {story.relatedTeams[0] ? <TeamMark team={story.relatedTeams[0]} className="mt-0.5 h-6 w-6" /> : <span className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-md bg-navy font-display text-[9px] font-extrabold text-gold">PN</span>}
      <div className="min-w-0">
        <h3 className="font-semibold leading-snug">
          <StoryHeadline story={story} />
        </h3>
        {story.publishedAt && <div className="text-[11px] text-muted">{story.publishedAt}</div>}
      </div>
    </li>
  );
}

function LatestRow({ story }: { story: Story }) {
  return (
    <article className="grid grid-cols-[1fr_auto] items-baseline gap-3 border-b border-line py-2.5 last:border-b-0">
      <h3 className="font-display text-base font-bold leading-snug tracking-tight">
        <StoryHeadline story={story} />
      </h3>
      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-muted">{story.publishedAt || CATEGORY_LABEL[story.category]}</span>
    </article>
  );
}

export function LeagueStories({ stories, href, title = 'League stories' }: { stories: Story[]; href: string; title?: string }) {
  if (!stories.length) return null;
  return (
    <section>
      <div className="flex items-end justify-between gap-2">
        <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">{title}</h2>
        <a href={href} className="hit text-sm font-semibold text-accent">Newsroom →</a>
      </div>
      <ol className="mt-3 divide-y divide-line">
        {stories.map((story) => (
          <li key={story.id} className="py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
            <h3 className="mt-0.5 font-display text-lg font-extrabold leading-snug tracking-tight">
              <StoryHeadline story={story} />
            </h3>
            {story.summary && <p className="mt-1 text-sm leading-relaxed text-muted">{story.summary}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StoryPage({ id }: { id: string }) {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const story = useMemo(() => lookupStory(id, season, seasons, newsroomMoves(consts.TX, live), consts), [id, season, seasons, consts, live]);
  if (!story) {
    return (
      <Empty>
        That story isn’t here. <a className="text-accent" href={viewHash(season, 'league-news')}>Back to the Newsroom</a>
      </Empty>
    );
  }
  return (
    <article className="mx-auto max-w-2xl">
      <a href={viewHash(story.season, 'league-news')} className="hit text-sm font-semibold text-accent">← Newsroom</a>
      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
      <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">{story.headline}</h1>
      {story.author && <p className="mt-2 text-sm text-muted">{story.author}</p>}
      {story.artwork && (
        <img className="mt-4 w-full rounded-lg border border-line object-cover" src={story.artwork} alt="" />
      )}
      {story.summary && <p className="mt-4 text-base leading-relaxed">{story.summary}</p>}
      {story.body && story.body !== story.summary && <p className="mt-3 text-sm leading-relaxed text-muted">{story.body}</p>}
      <StoryLinks story={story} />
    </article>
  );
}

export function Newsroom() {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const [kind, setKind] = useState<StoryFilter>('all');
  const feed = useMemo(() => buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), [season, seasons, consts, live]);
  const stories = filterStories(feed.stories, kind);
  const earlier = filterStories(feed.earlier, kind);
  const layout = layoutNewsroom(stories, feed.phase);
  const copy = phaseCopy(feed.phase, season, feed.emptyGames);
  const showEmptyFilter = !stories.length;

  return (
    <div>
      <PageHead kicker="Pact Network" title="Newsroom" sub={copy.sub} />
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{copy.kicker}</p>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={cx('hit shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', kind === f.id ? 'border-accent bg-accent text-ink' : 'border-line text-muted')}
            aria-pressed={kind === f.id}
            onClick={() => setKind(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {showEmptyFilter && (
        <Empty>
          {feed.emptyGames && kind !== 'all' && kind !== 'transaction'
            ? `No ${FILTERS.find((f) => f.id === kind)?.label.toLowerCase()} stories for ${SEASON_NAME[season]} until games are logged.`
            : `No ${kind === 'all' ? '' : FILTERS.find((f) => f.id === kind)?.label.toLowerCase() + ' '}stories for ${SEASON_NAME[season]} yet.`}
        </Empty>
      )}

      {layout.top && layout.breaking.length > 0 && (
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <TopStory story={layout.top} />
          <section>
            <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">{copy.breaking}</h2>
            <div className="mt-1">
              {layout.breaking.map((story) => <BreakingRow key={story.id} story={story} />)}
            </div>
          </section>
        </div>
      )}
      {layout.top && layout.breaking.length === 0 && <TopStory story={layout.top} />}

      {layout.around.length > 0 && (
        <section className="mt-6">
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">{copy.around}</h2>
          <ul className="mt-1 divide-y divide-line">
            {layout.around.map((story) => <AroundItem key={story.id} story={story} />)}
          </ul>
        </section>
      )}

      {layout.latest.length > 0 && (
        <section className="mt-6">
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">Latest stories</h2>
          <div className="mt-1">
            {layout.latest.slice(0, 16).map((story) => <LatestRow key={story.id} story={story} />)}
          </div>
          {layout.latest.length > 16 && (
            <details className="mt-3">
              <summary className="hit cursor-pointer text-sm font-semibold text-accent">Show {layout.latest.length - 16} older stories</summary>
              {layout.latest.slice(16).map((story) => <LatestRow key={story.id} story={story} />)}
            </details>
          )}
        </section>
      )}

      {feed.emptyGames && kind === 'all' && earlier.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">From earlier seasons</h2>
          <p className="mt-1 text-sm text-muted">Champions, records, and logged games from seasons that already have results.</p>
          <div className="mt-2">
            {earlier.map((story) => <LatestRow key={'earlier-' + story.id} story={story} />)}
          </div>
        </section>
      )}
    </div>
  );
}
