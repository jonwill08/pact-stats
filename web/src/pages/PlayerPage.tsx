import { useMemo, useState } from 'react';
import { POS, SEASON_NAME, SEASONS, type NbaComp, type NbaLine, type PlayerAvg } from '../types';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { fmt, gameScore, shot, shortTeam, signed } from '../lib/format';
import { gameHash, playerHash, trophyHash, viewHash } from '../lib/hash';
import { qualifyMin } from '../lib/standings';
import { playsLike, qualifiedIn, simPool } from '../lib/similar';
import { archetype, rivalries, scoutReport } from '../lib/profiles';
import { CHAMPION } from '../lib/awards';
import { Card, Empty, PageHead, PlayerLink, StatCell, TeamLink, TeamMark, TeamWatermark, placeLabel } from '../components/ui';
import { GameLog, type LogRow } from '../components/GameLog';
import { BestRunCard, bestPlayoffRun } from './PlayoffRuns';
import { TeammateCard } from './Duos';
import { PlayerMilestoneLine } from './Milestones';
import { PlayerStreakLine } from './Streaks';
import { LegacyCard } from './Legacy';
import { careerCardTeam } from '../lib/teamTheme';
import { playerMembership } from '../lib/myPact';
import { PlayerAwardRaces } from './AwardRaces';
import { PlayerStockLine } from './PowerRankings';
import { PlayerValueLine } from './FrontOffice';
import { CareerCenter } from './CareerCenter';

function rank(pool: PlayerAvg[], name: string, key: keyof PlayerAvg, higher = true) {
  const me = pool.find((p) => p.player === name);
  const mine = me?.[key];
  if (mine == null || typeof mine !== 'number') return null;
  const arr = pool.filter((p) => typeof p[key] === 'number');
  const place = 1 + arr.filter((p) => (higher ? (p[key] as number) > mine : (p[key] as number) < mine)).length;
  return { place, of: arr.length };
}

function posOf(games: { playoff: boolean; sides: { players: { p: string }[] }[] }[], name: string) {
  const c: Record<string, number> = {};
  for (const g of games) {
    if (g.playoff) continue;
    for (const s of g.sides) {
      s.players.forEach((p, i) => {
        if (p.p === name && i < 5) c[POS[i]] = (c[POS[i]] || 0) + 1;
      });
    }
  }
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '–';
}

export function PlayerPage({ name }: { name: string }) {
  const league = useLeague();
  const { season } = useRoute();
  const { consts, seasons } = league;
  const data = seasons[season];
  const pool = useMemo(() => simPool(seasons), [seasons]);
  const byPos = useMemo(() => {
    const M: Record<string, { g: number; w: number; pts: number; reb: number; ast: number; stl: number; blk: number; to: number; fm: number; fa: number; tm: number; ta: number; gs: number }> = {};
    for (const g of data.games) {
      g.sides.forEach((s, si) => {
        const o = g.sides[1 - si];
        s.players.forEach((pl, i) => {
          if (pl.p !== name || i > 4 || !o) return;
          const k = POS[i];
          const a = (M[k] ||= { g: 0, w: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fm: 0, fa: 0, tm: 0, ta: 0, gs: 0 });
          a.g++;
          a.w += s.pts > o.pts ? 1 : 0;
          a.pts += pl.pts; a.reb += pl.reb; a.ast += pl.ast; a.stl += pl.stl; a.blk += pl.blk; a.to += pl.to;
          const [fm, fa] = shot(pl.fg);
          const [tm, ta] = shot(pl.tp);
          a.fm += fm; a.fa += fa || 0; a.tm += tm; a.ta += ta || 0; a.gs += gameScore(pl);
        });
      });
    }
    return POS.filter((k) => M[k]).map((k) => ({ k, a: M[k] }));
  }, [data.games, name]);
  const [copied, setCopied] = useState(false);
  if (consts.HIDDEN[name]) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-display text-4xl font-extrabold uppercase">{name}</h1>
        <p className="mt-6 font-display text-6xl font-extrabold text-bad">{consts.HIDDEN[name]}</p>
      </div>
    );
  }
  const reg = data.players.find((p) => p.player === name);
  const po = data.po_players.find((p) => p.player === name);
  const played = SEASONS.filter((k) => seasons[k].players.some((p) => p.player === name) || seasons[k].po_players.some((p) => p.player === name));
  const membership=season==='s4'?playerMembership(league.live?{...consts,CAPT3:Object.fromEntries(league.live.teams.filter(t=>t.captain_gamertag).map(t=>[t.name,t.captain_gamertag!]))}:consts,name):null;
  if (!reg && !po) {
    return (
      <div className="grid min-w-0 gap-4">
        {membership&&(membership.team||membership.freeAgent||membership.conflict)&&<section className="mp-hero p-5 sm:p-8">
          <TeamWatermark team={careerCardTeam(name,membership,'')}/><div className="relative z-10 min-w-0"><p className="mp-eyebrow">Season 4 · Player profile</p><h1 className="mp-name mt-2 break-words">{name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-white/90 font-semibold">{careerCardTeam(name,membership,'')&&<TeamMark team={membership.team} className="h-8 w-8"/>}{membership.conflict?'Contract sheets need review':membership.team?<><TeamLink team={membership.team} season="s4" className="text-white"/> · {membership.captain?'Captain':'Listed roster'}</>: 'Listed free agent'}</p>
          {membership.deal&&<p className="mt-2 text-sm text-white/80">{membership.deal.row[2]} · {membership.deal.row[3]||'Unknown years'} remaining</p>}
          <div className="mt-4 flex flex-wrap gap-2"><a className="hit rounded-lg bg-baby px-4 py-2 font-bold text-navy" href={trophyHash(season,name)}>Trophy case →</a>{membership.team&&<a className="hit rounded-lg border border-white/30 px-4 py-2 font-bold text-white" href="#s4-league-contracts">Contracts →</a>}</div></div>
        </section>}
        <Empty>
          {name} has no {SEASON_NAME[season]} line.
          {played.length > 0 && (
            <span> See {played.map((k) => <a key={k} className="mx-1 text-accent" href={playerHash(k, name)}>{SEASON_NAME[k]}</a>)}.</span>
          )}
        </Empty>
        <PlayerMilestoneLine name={name} />
        <PlayerStreakLine name={name} />
        <PlayerAwardRaces name={name} season={season} />
        <PlayerStockLine name={name} season={season} />
        <PlayerValueLine name={name} season={season} />
        <CareerCenter name={name} season={played[played.length - 1] || season} />
        <LegacyCard name={name} />
        <ProfileDock name={name} season={played[played.length - 1] || season} nba={null} />
      </div>
    );
  }
  const p = (reg || po)!;
  const qm = qualifyMin(data);
  const qual = data.players.filter((x) => x.gp >= qm);
  const poq = data.po_players.filter((x) => x.gp >= 2);
  const q = !!reg && reg.gp >= qm;
  const pos = posOf(data.games, name);
  const nick = consts.NICK[name];
  const draft = consts.DRAFT[name];
  const captainOf = Object.entries(consts.CAPT3).find(([, c]) => c === name)?.[0];
  const oldCap = consts.CAPTAINS[name];
  const events = consts.CAREER[name] || [];

  const badges: { t: string; s: string; win?: boolean }[] = [];
  if (consts.S1CHAMPS.includes(name)) badges.push({ t: 'Champion', s: 'Season 1 · Team Tone', win: true });
  if (consts.S2CHAMPS.includes(name)) badges.push({ t: 'Champion', s: 'Season 2 · Team EJ', win: true });
  if (consts.S3CHAMPS.includes(name)) badges.push({ t: 'Champion', s: 'Season 3 · Team Algorithm', win: true });
  for (const a of consts.AW) if (!a.team && a.players.some((x) => x[0] === name)) badges.push({ t: a.name, s: 'Season 1', win: true });
  for (const a of consts.AW2O) if (!a.pending && a.w?.includes(name)) badges.push({ t: a.name, s: 'Season 2', win: true });
  for (const a of consts.AW3O) if (!a.pending && a.w?.includes(name)) badges.push({ t: a.name, s: 'Season 3', win: true });
  if (reg && q) {
    for (const [k, label, hi] of [['pts', 'Scoring champ', true], ['reb', 'Glass cleaner', true], ['ast', 'Floor general', true], ['stl', 'Pickpocket', true], ['blk', 'Rim protector', true], ['to', 'Sure hands', false]] as const) {
      const r = rank(qual, name, k, hi);
      if (r?.place === 1) badges.push({ t: label, s: `Regular season · ${SEASON_NAME[season]}` });
    }
  }

  const like = playsLike(pool, name, season);
  const need = qualifiedIn(seasons, name, season);

  const log: LogRow[] = data.games.flatMap((g) => {
    if (!g.full) return [];
    return g.sides.flatMap((s, si) => {
      const pl = s.players.find((x) => x.p === name);
      if (!pl) return [];
      const o = g.sides[1 - si];
      const gs = gameScore(pl);
      return [{
        id: g.key,
        win: s.pts > (o?.pts ?? 0),
        label: g.label,
        values: { gs, pts: pl.pts, reb: pl.reb, ast: pl.ast },
        detail: (
          <span>
            <b>{s.pts > (o?.pts ?? 0) ? 'W' : 'L'} {s.pts}–{o?.pts}</b> vs {shortTeam(o?.team || '')} · <a className="hover:text-accent" href={gameHash(season, g.key)}>{g.label}</a>
            {g.playoff ? ' · playoffs' : ''}
            <span className="mt-1 block text-muted">{pl.note === 'Graded out' ? 'Graded out · ' : ''}{pl.pts} pts · {pl.reb} reb · {pl.ast} ast · {pl.stl} stl · {pl.blk} blk · {pl.fg} FG · {pl.tp} 3P · grade {pl.g} · GmSc {gs.toFixed(1)}</span>
          </span>
        ),
      }];
    });
  });

  async function share() {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  const gsr = reg && q && reg.gs != null ? rank(qual, name, 'gs', true) : null;

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="grid min-w-0 gap-4">
      <div>
        <a href={viewHash(season, 'players-stats')} className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-accent">Players</a>
        <PageHead kicker={pos} title={name} sub={[p.team, nick, `${reg ? reg.gp + ' regular-season games' : ''}`, SEASON_NAME[season]].filter(Boolean).join(' · ')}>
          <a href={trophyHash(season,name)} className="hit rounded-md border border-line bg-soft px-3 py-1.5 text-sm font-semibold text-accent">Trophy case</a>
          <button type="button" className="hit rounded-md bg-fg px-3 py-1.5 text-sm font-semibold text-bg" onClick={share}>{copied ? 'Link copied' : 'Share'}</button>
        </PageHead>
        {consts.TAGS[name] && <p className="-mt-2 mb-3"><span className="rounded bg-bad px-2 py-0.5 text-xs font-bold tracking-[0.14em] text-white">{consts.TAGS[name]}</span></p>}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {p.team&&<TeamMark team={p.team} className="h-9 w-9"/>}<TeamLink team={p.team} className="font-semibold" />
          {captainOf && <span className="rounded bg-soft px-2 py-0.5 text-xs font-semibold">Captain</span>}
          {oldCap && !captainOf && <span className="text-xs text-muted">Captain of {oldCap}</span>}
          {consts.FORMER[name] && <span className="text-xs text-muted">Former captain of {consts.FORMER[name]}</span>}
          {draft && <span className="text-xs text-muted">Draft pick {draft[0]} · {draft[1]}</span>}
          {events.map(([k, t, d]) => (
            <span key={t + d} className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${k === 'u' ? 'border-good text-good' : 'border-bad text-bad'}`}>{t} · {d}</span>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {played.map((k) => (
            <a key={k} href={playerHash(k, name)} className={`hit rounded-md border px-2 py-1 text-xs font-semibold ${k === season ? 'border-accent bg-accent text-ink' : 'border-line text-muted'}`}>{SEASON_NAME[k]}</a>
          ))}
        </div>
        <PlayerMilestoneLine name={name} />
        <PlayerStreakLine name={name} />
        {badges.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {badges.map((b) => (
              <span key={b.t + b.s} className={`rounded-md border px-2 py-1 text-xs ${b.win ? 'border-gold text-gold' : 'border-line'}`}>
                <span className="block font-semibold">{b.t}</span>
                <span className="text-[11px] text-muted">{b.s}</span>
              </span>
            ))}
          </div>
        )}
        <div className="mt-4 grid gap-4">
          <PlayerAwardRaces name={name} season={season} />
          <PlayerStockLine name={name} season={season} team={p.team} />
          <PlayerValueLine name={name} season={season} />
        </div>
      </div>

      {reg && (
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="font-display text-xl font-bold uppercase">Regular season</h2>
            {q ? <span className="rounded-full bg-soft px-2 py-0.5 text-xs">Qualified</span> : <span className="text-xs text-muted">Not qualified ({reg.gp} GP) — no league ranks</span>}
          </div>
          <div className="mb-3 grid grid-cols-3 gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted">Game Score</div>
              <div className="nums font-display text-4xl font-extrabold">{fmt(reg.gs)}</div>
              <div className="text-xs text-muted">{reg.gsp != null && <span className={reg.gsp >= 100 ? 'text-good' : 'text-bad'}>{reg.gsp} GmSc+ </span>}{gsr && <>{placeLabel(gsr.place, gsr.of)}</>}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted">PIE</div>
              <div className="nums font-display text-4xl font-extrabold">{reg.pie == null ? '–' : `${fmt(reg.pie)}%`}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted">Grade</div>
              <div className="font-display text-4xl font-extrabold">{reg.grd}</div>
            </div>
          </div>
          <Grid player={reg} pool={q ? qual : null} />
        </Card>
      )}

      {po && (
        <Card>
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Playoffs · {po.gp} game{po.gp === 1 ? '' : 's'}</h2>
          <div className="mb-3 grid grid-cols-3 gap-3">
            <div><div className="text-[10px] font-semibold uppercase tracking-widest text-muted">Game Score</div><div className="nums font-display text-4xl font-extrabold">{fmt(po.gs)}</div></div>
            <div><div className="text-[10px] font-semibold uppercase tracking-widest text-muted">PIE</div><div className="nums font-display text-4xl font-extrabold">{po.pie == null ? '–' : `${fmt(po.pie)}%`}</div></div>
            <div><div className="text-[10px] font-semibold uppercase tracking-widest text-muted">Grade</div><div className="font-display text-4xl font-extrabold">{po.grd}</div></div>
          </div>
          <Grid player={po} pool={po.gp >= 2 ? poq : null} />
        </Card>
      )}

      {log.length >= 2 && (
        <Card>
          <GameLog title="Game log" rows={log} metrics={[{ id: 'gs', label: 'GmSc' }, { id: 'pts', label: 'PTS' }, { id: 'reb', label: 'REB' }, { id: 'ast', label: 'AST' }]} />
        </Card>
      )}

      {reg && (
        <Card>
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Defense</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <StatCell label="Matchup +/−" value={signed(reg.mpm)} tone={reg.mpm != null ? (reg.mpm < 0 ? 'good' : reg.mpm > 0 ? 'bad' : undefined) : undefined} sub={q && rank(qual, name, 'mpm', false) ? placeLabel(rank(qual, name, 'mpm', false)!.place, rank(qual, name, 'mpm', false)!.of) : undefined} />
            <StatCell label="Matchup GmSc +/−" value={signed(reg.mgsd)} tone={reg.mgsd != null ? (reg.mgsd < 0 ? 'good' : 'bad') : undefined} />
            <StatCell label="DRtg+" value={reg.drp == null ? '–' : String(reg.drp)} tone={reg.drp != null ? (reg.drp > 100 ? 'good' : reg.drp < 100 ? 'bad' : undefined) : undefined} />
            <StatCell label="DRtg" value={fmt(reg.drtg)} />
            <StatCell label="Matchup FG%" value={fmt(reg.ofg)} />
            <StatCell label="Games counted" value={String(reg.mn)} />
          </div>
          {reg.mlog?.length > 0 && (
            <div className="scroll-table mt-3 rounded-md border border-line">
              <table>
                <thead><tr><th>Game</th><th>Guarded</th><th>PTS</th><th>FG</th><th>His usual</th><th>+/−</th></tr></thead>
                <tbody>
                  {reg.mlog.map((x, i) => (
                    <tr key={i}>
                      <td className="!font-normal">{x[0]} vs {shortTeam(x[1])}</td>
                      <td>{x[2]}{x[7] ? ' †' : ''}</td>
                      <td>{x[3]}</td>
                      <td>{x[4]}</td>
                      <td>{x[5] == null ? '–' : x[5].toFixed(1)}</td>
                      <td className={x[6] == null ? '' : x[6] < 0 ? 'text-good' : x[6] > 0 ? 'text-bad' : ''}>{x[6] == null ? 'skipped' : signed(x[6])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {reg.mlog?.some((x) => x[7]) && <p className="mt-2 text-xs text-muted">† Matchup reported by the team, not the box-score slot.</p>}
          <p className="mt-2 text-xs text-muted">DRtg is points scored by his matchup per 100 of that team’s possessions, times five. Lower is better. DRtg+ compares that to the slots he played. 100 is average, higher is better.</p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-display text-xl font-bold uppercase">Plays like</h2>
        {like.length ? (
          <div className="scroll-table">
            <table>
              <thead><tr><th>Player</th><th>Season</th><th>Pos</th><th>PTS</th><th>REB</th><th>AST</th><th>Match</th></tr></thead>
              <tbody>
                {like.map((h) => (
                  <tr key={h.o.n + h.o.s}>
                    <td>
                      <PlayerLink name={h.o.n} season={h.o.s} />
                      <span className="block text-[11px] font-normal text-muted">Same {h.same}</span>
                    </td>
                    <td>S{h.o.s.slice(1)}</td>
                    <td>{h.pos}</td>
                    <td>{fmt(h.o.p.pts)}</td>
                    <td>{fmt(h.o.p.reb)}</td>
                    <td>{fmt(h.o.p.ast)}</td>
                    <td className="font-semibold">{h.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">{need.player ? `Needs ${need.min}+ games in ${SEASON_NAME[season]} for a style match (has ${need.player.gp}).` : 'No qualified season to match against.'}</p>
        )}
        <p className="mt-2 text-xs text-muted">Compared with every qualified player-season. Each stat is measured against that season’s league.</p>
      </Card>

      {byPos.length >= 2 && (
        <Card>
          <h2 className="mb-2 font-display text-xl font-bold uppercase">By position</h2>
          <div className="scroll-table">
            <table>
              <thead><tr><th>Pos</th><th>GP</th><th>W–L</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>FG%</th><th>3P%</th><th>GmSc</th></tr></thead>
              <tbody>
                {byPos.map(({ k, a }) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{a.g}</td>
                    <td>{a.w}–{a.g - a.w}</td>
                    <td>{fmt(a.pts / a.g)}</td>
                    <td>{fmt(a.reb / a.g)}</td>
                    <td>{fmt(a.ast / a.g)}</td>
                    <td>{fmt(a.stl / a.g)}</td>
                    <td>{fmt(a.blk / a.g)}</td>
                    <td>{fmt(a.to / a.g)}</td>
                    <td>{a.fa ? fmt((100 * a.fm) / a.fa) : '–'}</td>
                    <td>{a.ta ? fmt((100 * a.tm) / a.ta) : '–'}</td>
                    <td>{fmt(a.gs / a.g)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Position is the lineup slot in the box score. Slot 1 is PG through slot 5, center.</p>
        </Card>
      )}
      {CHAMPION[season] && p.team === CHAMPION[season] && <p className="text-xs text-gold">Played for the {SEASON_NAME[season]} champions.</p>}
      <CareerCenter name={name} season={season} />
      <LegacyCard name={name} />
      </div>
      <ProfileDock name={name} season={season} nba={reg?.nba} />
      </div>
    </div>
  );
}

const DOCK_TABS = [
  { id: 'duo', label: 'Duo' },
  { id: 'run', label: 'Playoff run' },
  { id: 'nba', label: 'NBA comp' },
  { id: 'rivals', label: 'Rivalries' },
  { id: 'scout', label: 'Scout' },
] as const;

function ProfileDock({ name, season, nba }: { name: string; season: (typeof SEASONS)[number]; nba?: NbaComp | null }) {
  const { seasons } = useLeague();
  const [tab, setTab] = useState<(typeof DOCK_TABS)[number]['id']>('duo');
  const hasRun = !!bestPlayoffRun(seasons, name);
  return (
    <aside className="grid min-w-0 content-start gap-3 lg:sticky lg:top-44 lg:max-h-[calc(100vh-12rem)] lg:grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex gap-1 overflow-x-auto rounded-md border border-line bg-soft p-1" role="tablist" aria-label="Player extras">
        {DOCK_TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={`hit shrink-0 rounded px-2.5 py-1.5 text-xs font-semibold ${tab === item.id ? 'bg-navy text-white' : 'text-muted hover:text-fg'}`} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 lg:overflow-y-auto">
        {tab === 'duo' && <TeammateCard name={name} />}
        {tab === 'run' && (hasRun ? <BestRunCard name={name} /> : <Card><p className="text-sm text-muted">No playoff run on record yet.</p></Card>)}
        {tab === 'nba' && <NbaCard nba={nba} name={name} />}
        {tab === 'rivals' && <RivalryCard name={name} season={season} />}
        {tab === 'scout' && <ScoutCards name={name} season={season} />}
      </div>
    </aside>
  );
}

function ScoutCards({ name, season }: { name: string; season: (typeof SEASONS)[number] }) {
  const { seasons } = useLeague();
  const data = seasons[season];
  const reg = data?.players.find((player) => player.player === name);
  if (!reg) return <Card><p className="text-sm text-muted">No scouting line for this season.</p></Card>;
  const qm = data ? qualifyMin(data) : 5;
  const qualified = (data?.players || []).filter((player) => player.gp >= qm);
  const field = !qualified.some((player) => player.player === name) ? [...qualified, reg] : qualified;
  const role = archetype(reg, field);
  const notes = scoutReport(reg, field);
  return (
    <div className="grid gap-3">
      {role && (
        <Card>
          <div className="kicker">Archetype</div>
          <h2 className="mt-1 font-display text-2xl font-extrabold uppercase">{role.name}</h2>
          <p className="mt-2 text-sm text-muted">{role.why}</p>
        </Card>
      )}
      {notes.length > 0 && (
        <Card>
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Scouting report</h2>
          <ul className="grid gap-2">
            {notes.map((note) => (
              <li key={note.label} className="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-sm">
                <span className="font-semibold">{note.label}</span>
                <span className="text-right text-muted">{note.detail}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function RivalryCard({ name, season }: { name: string; season: (typeof SEASONS)[number] }) {
  const { seasons } = useLeague();
  const games = SEASONS.flatMap((key) => (seasons[key]?.games || []).map((game) => ({ season: key, game })));
  const rivals = rivalries(games, name);
  if (!rivals.length) return <Card><p className="text-sm text-muted">No opponent has been faced twice yet.</p></Card>;
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl font-bold uppercase">Rivalries</h2>
      <div className="scroll-table">
        <table>
          <thead><tr><th>Player</th><th>GP</th><th>W–L</th><th>PTS</th></tr></thead>
          <tbody>
            {rivals.map((rival) => (
              <tr key={rival.player}>
                <td><PlayerLink name={rival.player} season={season} /></td>
                <td>{rival.games}</td>
                <td>{rival.wins}–{rival.losses}</td>
                <td>{fmt(rival.pts)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">Opponents faced at least twice. Points are that opponent’s average in those games.</p>
    </Card>
  );
}

function Grid({ player, pool }: { player: PlayerAvg; pool: PlayerAvg[] | null }) {
  const cells: [keyof PlayerAvg, string, boolean][] = [
    ['pts', 'PTS', true], ['reb', 'REB', true], ['ast', 'AST', true], ['stl', 'STL', true],
    ['blk', 'BLK', true], ['to', 'TO', false], ['fg', 'FG%', true], ['tp', '3P%', true], ['ft', 'FT%', true],
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {cells.map(([k, label, hi]) => {
        const v = player[k];
        const r = pool ? rank(pool, player.player, k, hi) : null;
        const text = typeof v === 'number' ? (k === 'to' ? fmt(v) : fmt(v)) : '–';
        return <StatCell key={k} label={label} value={text} sub={r ? placeLabel(r.place, r.of) : undefined} />;
      })}
    </div>
  );
}

const NBA_STATS: { k: keyof NbaLine; label: string }[] = [
  { k: 'pts', label: 'PTS share' },
  { k: 'reb', label: 'REB share' },
  { k: 'ast', label: 'AST share' },
  { k: 'fg', label: 'FG%' },
  { k: 'tp', label: '3P%' },
];

function nbaPct(v: number | null | undefined) {
  if (v == null || Number.isNaN(v)) return '–';
  return `${(v * 100).toFixed(1)}%`;
}

function NbaCard({ nba, name }: { nba?: NbaComp | null; name: string }) {
  const top = nba?.comps?.[0];
  return (
    <Card>
      <div className="kicker">NBA comp</div>
      {!top || !nba?.you ? (
        <div>
          <h2 className="mt-1 font-display text-2xl font-extrabold uppercase leading-none">Not enough games yet</h2>
          <p className="mt-2 text-sm text-muted">Needs {nba?.min ?? 5} full games before a comparison. League games are 20 minutes, so this uses rate stats, not raw per-game totals.</p>
        </div>
      ) : (
        <div>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate font-display text-3xl font-extrabold uppercase leading-none">{top.name}</h2>
              <p className="mt-1 text-sm text-muted">{top.season} · {top.team}{top.pos ? ` · ${top.pos}` : ''}</p>
            </div>
            <div className="text-right">
              <div className="nums font-display text-4xl font-extrabold leading-none text-accent">{top.score}</div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Similarity</div>
            </div>
          </div>
          <p className="mt-3 text-sm">{top.why}</p>
          <div className="mt-3 grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-y-1 text-sm">
            <div />
            <div className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wider text-muted" title={name}>{name}</div>
            <div className="min-w-0 truncate text-[10px] font-semibold uppercase tracking-wider text-muted" title={top.team}>{top.team}</div>
            {NBA_STATS.map((s) => (
              <div key={s.k} className="contents">
                <div className="border-t border-line py-1 text-xs text-muted">{s.label}</div>
                <div className="nums border-t border-line py-1 font-mono">{nbaPct(nba.you?.[s.k])}</div>
                <div className="nums border-t border-line py-1 font-mono">{nbaPct(top.stats[s.k])}</div>
              </div>
            ))}
          </div>
          {nba.comps.length > 1 && (
            <ul className="mt-3 border-t border-line">
              {nba.comps.slice(1).map((c) => (
                <li key={c.name + c.season + c.team} className="flex min-w-0 items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-muted"> · {c.season} · {c.team}</span>
                    <span className="mt-0.5 block text-xs text-muted">{c.why}</span>
                  </span>
                  <span className="nums font-mono text-sm font-semibold">{c.score}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">Share of the team’s production while on the floor, plus shooting. Not per-game totals. Pool is NBA seasons since 1979-80, 50+ games and 15+ minutes.</p>
        </div>
      )}
    </Card>
  );
}
