import { useEffect, useMemo, useState } from 'react';
import { SEASONS, SEASON_NAME, prevSeason } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { authorHash, gameHash, newsHash, playerHash, storyHash, teamHash } from '../lib/hash';
import {
  buildNewsroom,
  extraBody,
  filterStories,
  layoutNewsroom,
  lookupStory,
  mergeEditorial,
  newsroomMoves,
  relatedStories,
  phaseCopy,
  type Story,
  type StoryFilter,
} from '../lib/newsroom';
import { editorialToStory, shareUrl } from '../lib/editorial';
import { usePublishedEditorialState } from '../data/editorialFeed';
import { ColumnArticle } from '../components/ColumnArticle';
import { JournalistMark } from '../components/JournalistMark';
import { cx, shortTeam } from '../lib/format';
import { Empty, PageHead, TeamMark } from '../components/ui';
import { AnalysisDesk, Columnists, PowerRankingsBoard } from './PowerRankings';
import { FrontOfficeBoard } from './FrontOffice';
import { GraphicDownload } from '../components/LeagueGraphic';
import { storyGraphic } from '../lib/graphics';

const FILTERS: { id: StoryFilter; label: string }[] = [
  { id: 'all', label: 'Latest' },
  { id: 'rankings', label: 'Rankings' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'editorial', label: 'Columns' },
];
/** Older links can still ask for one kind of story. It shows as an extra chip while it is on. */
const LINKED_FILTER: Partial<Record<StoryFilter, string>> = { transaction: 'Moves', award: 'Awards', game: 'Games', record: 'Records' };

const CATEGORY_LABEL: Record<Story['category'], string> = {
  transaction: 'Move',
  game: 'Game',
  record: 'Record',
  award: 'Award',
};

const PAGE = 16;

function metaLine(story: Story) {
  const bits = [
    story.publishedAt,
    story.kind === 'editorial' ? (story.authorColumn || 'Column') : CATEGORY_LABEL[story.category],
    SEASON_NAME[story.season],
  ].filter(Boolean);
  return bits.join(' · ');
}

function CopyLink({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="hit text-sm font-semibold text-accent"
      onClick={() => {
        void navigator.clipboard.writeText(shareUrl(hash)).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

function Byline({ story }: { story: Story }) {
  if (!story.authorId && !story.author) return null;
  return (
    <div className="mt-2 flex items-center gap-2 text-sm">
      {story.authorId && <JournalistMark id={story.authorId} className="h-8 w-8" />}
      {story.authorId
        ? <a className="hit font-semibold text-accent" href={authorHash(story.season, story.authorId)}>{story.author}</a>
        : <span className="font-semibold">{story.author}</span>}
      {story.authorColumn && <span className="text-muted">{story.authorColumn}</span>}
      {story.kind === "editorial" && <span className="text-xs text-muted">AI columnist</span>}
    </div>
  );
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
  const eventGames = (story.sourceEventIds ?? []).flatMap(event => {
    const match = /^game:s?(\d+):(\d+)$/.exec(event);
    if (!match || `s${match[1]}` !== story.season) return [];
    const found = seasons[story.season].games.find(game => Number(game.id) === Number(match[2]));
    return found ? [found.key] : [];
  });
  const gameKeys = [...new Set([...story.relatedGames, ...eventGames])];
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
      {gameKeys.map((key) => (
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
          <Byline story={story} />
          {story.summary && <p className="mt-2 text-sm leading-relaxed text-muted">{story.summary}</p>}
          <StoryLinks story={story} />
        </div>
      </div>
      <div className="mt-auto pt-5"><a className="hit inline-flex rounded-md bg-accent px-3 py-2 text-xs font-bold text-ink" href={storyHash(story.season, story.id)}>Read full story →</a></div>
      </div>
    </article>
  );
}

function StoryRow({ story }: { story: Story }) {
  return (
    <li className="flex gap-3 py-3">
      {story.authorId ? <JournalistMark id={story.authorId} className="mt-0.5 h-8 w-8 shrink-0" />
        : story.relatedTeams[0] ? <TeamMark team={story.relatedTeams[0]} className="mt-0.5 h-8 w-8" />
        : <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-navy font-display text-[10px] font-extrabold text-gold">PN</span>}
      <div className="min-w-0">
        <h3 className="font-display text-lg font-bold leading-snug tracking-tight"><StoryHeadline story={story} /></h3>
        <div className="mt-0.5 text-xs text-muted">
          {[story.author || CATEGORY_LABEL[story.category], story.publishedAt].filter(Boolean).join(' · ')}
        </div>
      </div>
    </li>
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
            {story.author && <div className="mt-0.5 text-xs text-muted">{story.author}{story.authorColumn ? ` · ${story.authorColumn}` : ''}</div>}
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
  const { articles: editorial, loading, failed } = usePublishedEditorialState();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const story = useMemo(() => lookupStory(id, season, seasons, newsroomMoves(consts.TX, live), consts, extra), [id, season, seasons, consts, live, extra]);
  const related = useMemo(() => {
    if (!story) return [];
    const feed = mergeEditorial(buildNewsroom(story.season, seasons, newsroomMoves(consts.TX, live), consts), extra);
    return relatedStories(story, feed.stories);
  }, [story, seasons, consts, live, extra]);
  if (!story) {
    if (loading) return <p role="status" className="p-4 text-sm text-muted">Loading story…</p>;
    if (failed) return <p role="status" className="p-4 text-sm text-muted">Pact Network columns aren’t loading right now. Trying again…</p>;
    return (
      <Empty>
        That story isn’t here. <a className="text-accent" href={newsHash(season)}>Back to the Newsroom</a>
      </Empty>
    );
  }
  const leftover = extraBody(story.summary, story.body);
  return (
    <article className="mx-auto max-w-2xl">
      <a href={newsHash(story.season)} className="hit text-sm font-semibold text-accent">← Newsroom</a>
      {story.kind === 'editorial' ? <div className="mt-4"><ColumnArticle column={story} /></div> : (
        <>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
          <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">{story.headline}</h1>
          <Byline story={story} />
          {story.artwork && (
            <img className="mt-4 w-full rounded-lg border border-line object-cover" src={story.artwork} alt="" />
          )}
          {story.summary && <p className="mt-4 text-base leading-relaxed">{story.summary}</p>}
          {leftover && <p className="mt-3 text-sm leading-relaxed text-muted">{leftover}</p>}
          {story.sampleSize && <p className="mt-4 text-xs text-muted">Sample: {story.sampleSize}</p>}
          {story.leagueRevision != null && <p className="text-xs text-muted">Source: league revision {story.leagueRevision}</p>}
        </>
      )}
      <StoryLinks story={story} />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <CopyLink hash={storyHash(story.season, story.id)} />
        <GraphicDownload graphic={storyGraphic(story)} />
      </div>
      {related.length > 0 && (
        <section className="mt-8 border-t border-line pt-4">
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">Related stories</h2>
          <ul className="mt-2 divide-y divide-line">
            {related.map((item) => (
              <li key={item.id} className="py-2">
                <a className="hit font-semibold hover:text-accent" href={storyHash(item.season, item.id)}>{item.headline}</a>
                <div className="text-[11px] text-muted">{metaLine(item)}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export function Newsroom() {
  const { seasons, consts, live } = useLeague();
  const route = useRoute();
  const season = route.season;
  const kind: StoryFilter = route.kind === 'view' ? (route.filter ?? 'all') : 'all';
  const { articles: editorial, failed } = usePublishedEditorialState();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const feed = useMemo(() => mergeEditorial(buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), extra), [season, seasons, consts, live, extra]);
  const stories = filterStories(feed.stories, kind);
  const layout = layoutNewsroom(stories, feed.phase);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [kind, season]);
  const more = layout.latest.length - shown;
  const prior = prevSeason(season);
  // The two rankings share one page, with the one that was asked for on top.
  const ranks = kind === 'rankings' || kind === 'office';
  const chip = ranks ? 'rankings' : kind;
  const linked = LINKED_FILTER[kind];
  const filters = linked ? [...FILTERS, { id: kind, label: linked }] : FILTERS;

  return (
    <div>
      <PageHead kicker="Pact Network" title="Newsroom" sub={phaseCopy(feed.phase, season, feed.emptyGames)} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Story type">
        {filters.map((f) => (
          <a
            key={f.id}
            href={newsHash(season, f.id)}
            className={cx('hit shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', chip === f.id ? 'border-accent bg-accent text-ink' : 'border-line text-muted')}
            aria-current={chip === f.id ? 'page' : undefined}
          >
            {f.label}
          </a>
        ))}
      </nav>

      {failed && !editorial.length && (kind === 'all' || kind === 'editorial') && (
        <p role="status" className="mb-4 text-sm text-muted">Pact Network columns aren’t loading right now. Trying again…</p>
      )}

      {ranks && (
        <div className="grid gap-10">
          {kind === 'office' ? <><FrontOfficeBoard season={season} /><PowerRankingsBoard season={season} /></> : <><PowerRankingsBoard season={season} /><FrontOfficeBoard season={season} /></>}
        </div>
      )}

      {kind === 'analysis' && !feed.emptyGames && <div className="mb-8"><AnalysisDesk season={season} /></div>}
      {layout.top && <TopStory story={layout.top} />}
      {layout.latest.length > 0 && (
        <>
          <ol className="mt-4 divide-y divide-line">
            {layout.latest.slice(0, shown).map((story) => <StoryRow key={story.id} story={story} />)}
          </ol>
          {more > 0 && (
            <button type="button" className="hit mt-3 rounded-md border border-line px-3 py-1.5 text-sm font-semibold" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, more)} more · {more} older
            </button>
          )}
        </>
      )}
      {!stories.length && !ranks && kind !== 'analysis' && (
        <Empty>No {kind === 'all' ? 'stories' : (linked ?? 'Columns').toLowerCase()} from {SEASON_NAME[season]} yet.</Empty>
      )}

      {kind === 'analysis' && feed.emptyGames && <AnalysisDesk season={season} />}
      {kind === 'editorial' && <Columnists season={season} />}

      {feed.emptyGames && prior && !ranks && (
        <a className="hit mt-6 inline-block text-sm font-semibold text-accent" href={newsHash(prior, kind)}>{SEASON_NAME[prior]} stories →</a>
      )}
    </div>
  );
}
