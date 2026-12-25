import { useState } from 'react';
import { useGameCenter } from '../data/gameCenterFeed';
import { useLeague } from '../data/LeagueContext';
import { useMyPactAuth } from '../data/MyPactAuth';
import { Card, Empty, GameLink, PageHead, SectionHead, TeamMark } from '../components/ui';
import { boardNow, countsKnown, gamesWord, leftText, problemText, resultsWord, type BoardMatch } from '../lib/gameCenter';
import { shortTeam } from '../lib/format';
import { SEASON_NAME, SEASONS, type SeasonKey } from '../types';

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** 'YYYY-MM-DD' is a calendar day, so it is read as local noon and never shifts a day by time zone. */
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString([], { month: 'long', day: 'numeric' });

export function GameCenter() {
  const { feed, now } = useGameCenter();
  const { seasons, unavailable } = useLeague();
  const own = useMyPactAuth().profile?.captain_team_name || '';
  const [team, setTeam] = useState<string | null>(null);
  const board = boardNow(feed, now, own);
  const season = SEASONS.find((s) => s === board?.season);
  const head = (sub: string) => <PageHead kicker={season ? `Games · ${SEASON_NAME[season]}` : 'Games'} title="Game Center" sub={sub} />;
  const intro = 'Who can play right now. Captains challenge each other in Discord.';

  if (!board) return <div>{head(intro)}<Empty>{feed.loading ? 'Loading the board…' : 'Board unavailable. It will come back on its own when the connection does.'}</Empty></div>;
  if (!board.enabled) return <div>{head(intro)}<Empty>Game Center isn’t open yet.</Empty></div>;
  if (!season) return <div>{head(intro)}<Empty>The board is for a season this page doesn’t have. Refresh to get the latest site.</Empty></div>;

  const paused = problemText(board.problem);
  const picked = team ?? own;
  const teams = [...new Set(board.remaining.flatMap((p) => p.teams))].sort();
  const shown = board.remaining.filter((p) => !picked || p.teams.includes(picked));
  const started = unavailable.includes(season) || seasons[season].games.some((g) => !g.playoff);
  return (
    <div>
      {head(`${intro} ${feed.failed ? '' : `Updated ${clock(feed.at)}.`}`)}
      {feed.failed && <p role="status" className="mb-3 rounded-lg border border-gold bg-soft px-3 py-2 text-sm font-semibold">Can’t refresh right now. This is the board from {clock(feed.at)}, so check Discord before you play.</p>}
      {paused && <p role="status" className="mb-3 rounded-lg border border-line bg-soft px-3 py-2 text-sm font-semibold">{paused}</p>}
      <div className="grid gap-6">
        {board.confirmed.length > 0 && <section><SectionHead title="Confirmed" /><div className="mt-2 grid gap-2 lg:grid-cols-2">
          {board.confirmed.map((m) => <Match key={m.teams.join() + m.updatedAt} m={m} own={own} season={season} />)}
        </div></section>}
        <section><SectionHead title="Ready now" /><div className="mt-2 grid gap-2 lg:grid-cols-2">
          {board.ready.map((r) => (
            <Card key={r.team} className="flex flex-wrap items-center gap-3">
              <TeamMark team={r.team} className="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl font-bold uppercase leading-tight">{shortTeam(r.team)}{r.team === own && <span className="ml-2 text-sm text-muted">Your team</span>}</h3>
                <p className="text-sm font-semibold text-good">{r.minutes} minute{r.minutes === 1 ? '' : 's'} left</p>
              </div>
              <a className="hit inline-flex min-h-11 items-center rounded-md bg-fg px-3 py-2 text-sm font-semibold text-bg" href={board.boardUrl} target="_blank" rel="noreferrer" aria-label={`Open Discord to challenge ${shortTeam(r.team)}`}>Open Discord ↗</a>
            </Card>
          ))}
          {!board.ready.length && <div className="lg:col-span-2"><Empty>{paused ? 'Nobody can be listed while booking is paused.' : <>No team is ready right now. Captains can type <strong className="text-fg">/ready</strong> in <a className="text-accent underline" href={board.boardUrl} target="_blank" rel="noreferrer">Discord</a> when five are online.</>}</Empty></div>}
        </div></section>
        {board.awaiting.length > 0 && <section><SectionHead title="Awaiting results" /><div className="mt-2 grid gap-2 lg:grid-cols-2">
          {board.awaiting.map((m) => <Match key={m.teams.join() + m.updatedAt} m={m} own={own} season={season} waiting />)}
        </div></section>}
        <section>
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">Remaining games</h2>
            {countsKnown(board.problem) && teams.length > 0 && (
              <select className="hit min-h-11 rounded-md border border-line bg-elev px-2 text-sm" aria-label="Show remaining games for" value={teams.includes(picked) ? picked : ''} onChange={(e) => setTeam(e.target.value)}>
                <option value="">All teams</option>
                {teams.map((t) => <option key={t} value={t}>{shortTeam(t)}</option>)}
              </select>
            )}
          </div>
          {!countsKnown(board.problem) ? <div className="mt-2"><Empty>The counts are hidden until the season is confirmed.</Empty></div> : board.remaining.length ? <>
            <p className="mt-1 text-sm text-muted">{started ? 'Official games each pair still has to play.' : `No ${SEASON_NAME[season]} games have been played yet, so every pair has all of theirs left.`}{board.deadline && ` The deadline is ${day(board.deadline)}.`}</p>
            <ul className="mt-2 grid gap-x-8 lg:grid-cols-2">
              {shown.map((p) => (
                <li key={p.teams.join()} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5">
                  <span className="font-semibold">{shortTeam(p.teams[0])} vs {shortTeam(p.teams[1])}</span>
                  <span className="nums shrink-0 text-sm text-muted">{leftText(p)}</span>
                </li>
              ))}
            </ul>
            {!shown.length && <div className="mt-2"><Empty>{shortTeam(picked)} has no regular-season games left.</Empty></div>}
          </> : <div className="mt-2"><Empty>Every regular-season game has been played.</Empty></div>}
        </section>
      </div>
    </div>
  );
}

function Match({ m, own, season, waiting = false }: { m: BoardMatch; own: string; season: SeasonKey; waiting?: boolean }) {
  const { seasons } = useLeague();
  const done = m.gameIds.length;
  const short = Math.max(0, m.games - done);
  return (
    <Card>
      {m.teams.includes(own) && <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[color:var(--gold-ink)]">Your matchup</div>}
      <div className="flex items-center gap-3">
        {m.teams.map((t) => <TeamMark key={t} team={t} className="h-10 w-10" />)}
        <div className="min-w-0">
          <h3 className="font-display text-xl font-bold uppercase leading-tight">{shortTeam(m.teams[0])} vs {shortTeam(m.teams[1])}</h3>
          <p className="text-sm text-muted">{waiting ? `${resultsWord(short)} outstanding · updated ${clock(m.updatedAt)}` : `${gamesWord(m.games)} agreed`}</p>
        </div>
      </div>
      <p className="mt-3 text-sm font-semibold">{done} of {resultsWord(m.games)} recorded</p>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft" aria-hidden="true"><i className="block h-full bg-good" style={{ width: `${m.games ? (100 * done) / m.games : 0}%` }} /></div>
      {done > 0 && <ul className="mt-2 grid gap-1 text-sm">
        {m.gameIds.map((id) => {
          const g = seasons[season].games.find((x) => x.id === id);
          const [w, l] = g ? [...g.sides].sort((a, b) => b.pts - a.pts) : [];
          return <li key={id}>{g && w && l ? <GameLink gameKey={g.key} season={season} className="hit inline-flex min-h-11 items-center font-semibold text-accent underline sm:min-h-6">{shortTeam(w.team)} {w.pts}–{l.pts} {shortTeam(l.team)} · Box score</GameLink> : <span className="text-muted">Result approved. The box score is being published.</span>}</li>;
        })}
      </ul>}
      {m.needsAdmin && <p className="mt-2 text-sm text-muted">A league admin is checking a result.</p>}
    </Card>
  );
}
