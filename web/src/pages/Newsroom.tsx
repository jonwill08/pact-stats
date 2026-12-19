import { useEffect, useMemo, useState } from 'react';
import { SEASONS, SEASON_NAME, prevSeason } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { authorHash, awardsHash, gameHash, newsHash, playerHash, storyHash, teamHash, type NewsFilter } from '../lib/hash';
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
import { usePublishedEditorial, usePublishedEditorialState } from '../data/editorialFeed';
import { JournalistMark } from '../components/JournalistMark';
import { cx, shortTeam } from '../lib/format';
import { Empty, PageHead, TeamMark } from '../components/ui';
import { AnalysisDesk, ColumnistArchives, NewsroomRankTeaser, PowerRankingsBoard } from './PowerRankings';
import { FrontOfficeBoard, FrontOfficeStrip } from './FrontOffice';
import { GraphicDownload } from '../components/LeagueGraphic';
import { storyGraphic } from '../lib/graphics';

const FILTERS: { id: StoryFilter; label: string }[] = [
  { id: 'all', label: 'Latest Stories' },
  { id: 'rankings', label: 'Power Rankings' },
  { id: 'office', label: 'Front Office' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'award', label: 'Awards Coverage' },
  { id: 'transaction', label: 'Transactions' },
  { id: 'editorial', label: 'Columnist archives' },
];

const CATEGORY_LABEL: Record<Story['category'], string> = {
  transaction: 'Transaction',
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

function BreakingRow({ story }: { story: Story }) {
  return (
    <article className="border-b border-line py-2.5 last:border-b-0">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
      <h3 className="mt-0.5 font-display text-lg font-extrabold leading-snug tracking-tight">
        <StoryHeadline story={story} />
      </h3>
      {story.author && <div className="text-xs text-muted">{story.author}</div>}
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
        {story.author && <div className="text-[11px] text-muted">{story.author}</div>}
        <div className="text-[11px] text-muted">{story.publishedAt ? `${story.publishedAt} · ${SEASON_NAME[story.season]}` : SEASON_NAME[story.season]}</div>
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
      <span className="shrink-0 text-right text-[11px] font-semibold uppercase tracking-wider text-muted">
        {story.author || story.publishedAt || (story.kind === 'editorial' ? (story.authorColumn || 'Column') : CATEGORY_LABEL[story.category])}
        <span className="mt-0.5 block font-medium normal-case tracking-normal">{SEASON_NAME[story.season]}</span>
      </span>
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
  const { articles: editorial, loading } = usePublishedEditorialState();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const story = useMemo(() => lookupStory(id, season, seasons, newsroomMoves(consts.TX, live), consts, extra), [id, season, seasons, consts, live, extra]);
  const related = useMemo(() => {
    if (!story) return [];
    const feed = mergeEditorial(buildNewsroom(story.season, seasons, newsroomMoves(consts.TX, live), consts), extra);
    return relatedStories(story, feed.stories);
  }, [story, seasons, consts, live, extra]);
  if (!story) {
    if (loading) return <p role="status" className="p-4 text-sm text-muted">Loading story…</p>;
    return (
      <Empty>
        That story isn’t here. <a className="text-accent" href={newsHash(season)}>Back to the Newsroom</a>
      </Empty>
    );
  }
  const leftover = extraBody(story.summary, story.body);
  const blocks = story.paragraphs?.length ? story.paragraphs : leftover ? [{ kind: 'fact' as const, text: leftover }] : [];
  return (
    <article className="mx-auto max-w-2xl">
      <a href={newsHash(story.season)} className="hit text-sm font-semibold text-accent">← Newsroom</a>
      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{metaLine(story)}</div>
      <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl">{story.headline}</h1>
      <Byline story={story} />
      {story.artwork && (
        <img className="mt-4 w-full rounded-lg border border-line object-cover" src={story.artwork} alt="" />
      )}
      {story.summary && <p className="mt-4 text-base leading-relaxed">{story.summary}</p>}
      {blocks.map((p, i) => (
        <p key={i} className={cx('mt-3 text-sm leading-relaxed', p.kind === 'opinion' ? 'border-l-2 border-accent pl-3 text-fg' : 'text-muted')}>
          {p.kind === 'opinion' && <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-accent">Opinion</span>}
          {p.kind === 'fact' && story.kind === 'editorial' && <span className="mr-2 text-[10px] font-bold uppercase tracking-wider text-muted">Fact</span>}
          {p.text}
        </p>
      ))}
      {story.sampleSize && <p className="mt-4 text-xs text-muted">Sample: {story.sampleSize}</p>}
      {story.leagueRevision != null && <p className="text-xs text-muted">Source: league revision {story.leagueRevision}</p>}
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
  const editorial = usePublishedEditorial();
  const extra = useMemo(() => editorial.map(editorialToStory), [editorial]);
  const feed = useMemo(() => mergeEditorial(buildNewsroom(season, seasons, newsroomMoves(consts.TX, live), consts), extra), [season, seasons, consts, live, extra]);
  const stories = filterStories(feed.stories, kind);
  const earlier = filterStories(feed.earlier, kind);
  const layout = layoutNewsroom(stories, feed.phase);
  const copy = phaseCopy(feed.phase, season, feed.emptyGames);
  const showEmptyFilter = !stories.length;
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [kind, season]);
  const more = layout.latest.length - shown;
  const prior = prevSeason(season);
  const archiveHref = prior ? newsHash(prior, kind as NewsFilter) : newsHash(season);

  return (
    <div>
      <PageHead kicker="Pact Network" title="Newsroom" sub={copy.sub} />
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{copy.kicker}</p>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Story type">
        {FILTERS.map((f) => (
          <a
            key={f.id}
            href={newsHash(season, f.id)}
            className={cx('hit shrink-0 rounded-full border px-3 py-1 text-xs font-semibold', kind === f.id ? 'border-accent bg-accent text-ink' : 'border-line text-muted')}
            aria-current={kind === f.id ? 'page' : undefined}
          >
            {f.label}
          </a>
        ))}
      </nav>

      {kind === 'award' && <a className="hit mb-4 inline-block text-sm font-semibold text-accent" href={awardsHash(season)}>Awards Center →</a>}
      {kind === 'all' && <NewsroomRankTeaser season={season} />}
      {kind === 'all' && <FrontOfficeStrip season={season} />}
      {kind === 'rankings' && <PowerRankingsBoard season={season} />}
      {kind === 'office' && <FrontOfficeBoard season={season} />}
      {kind === 'analysis' && <AnalysisDesk season={season} />}
      {kind === 'editorial' && <ColumnistArchives season={season} />}
      {feed.emptyGames && kind === 'all' && (
        <p className="mb-4 text-sm text-muted">No {SEASON_NAME[season]} games logged yet. Transactions below are from the recorded league log.</p>
      )}

      {showEmptyFilter && kind !== 'rankings' && kind !== 'analysis' && kind !== 'office' && (
        <Empty>
          {kind === 'award' && <a className="hit mb-4 inline-block text-sm font-semibold text-accent" href={awardsHash(season)}>Awards Center →</a>}
      {feed.emptyGames && kind !== 'all' && kind !== 'transaction' && kind !== 'editorial'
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
            {layout.latest.slice(0, shown).map((story) => <LatestRow key={story.id} story={story} />)}
          </div>
          {more > 0 && (
            <button type="button" className="hit mt-3 rounded-md border border-line px-3 py-1.5 text-sm font-semibold" onClick={() => setShown((n) => n + PAGE)}>
              Load {Math.min(PAGE, more)} more · {more} remaining
            </button>
          )}
        </section>
      )}

      {feed.emptyGames && earlier.length > 0 && (
        <section className="mt-8 rounded-lg border border-line bg-soft px-3 py-4">
          <h2 className="font-display text-xl font-extrabold uppercase italic tracking-wide">From earlier seasons</h2>
          <p className="mt-1 text-sm text-muted">
            Not {SEASON_NAME[season]}. These {kind === 'all' || kind === 'analysis' ? 'stories' : FILTERS.find((f) => f.id === kind)?.label.toLowerCase()} are from seasons that already have logged results.
            {prior ? <> <a className="hit font-semibold text-accent" href={archiveHref}>Open the {SEASON_NAME[prior]} Newsroom</a> to read them in that season.</> : null}
          </p>
          <div className="mt-2">
            {earlier.slice(0, 8).map((story) => <LatestRow key={'earlier-' + story.id} story={story} />)}
          </div>
        </section>
      )}
    </div>
  );
}
