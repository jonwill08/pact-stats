import { useMemo, useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useFreeAgentPosts } from '../data/freeAgentPosts';
import { useMyPactAuth } from '../data/MyPactAuth';
import { FreeAgentPostForm } from '../components/FreeAgentPostForm';
import { postFor, postLine } from '../lib/freeAgentPosts';
import { Card, PageHead, PlayerLink, Seg, TeamLink } from '../components/ui';
import { tagGames } from '../lib/career';
import { cx, fmt } from '../lib/format';
import { averages, freeAgentRows, hardware, type FaAvg, type FaRow } from '../lib/freeAgents';
import { legacyFmt } from '../lib/legacy';
import { SEASONS, seasonNum, type SeasonKey } from '../types';
import { useEraViews } from './Legacy';

type View = 'career' | 'po' | SeasonKey;
type Key = 'name' | 'last' | 'gp' | 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'fg' | 'tp' | 'ts' | 'gs' | 'legacy';

const STATS: { k: Key; label: string }[] = [
  { k: 'gp', label: 'GP' }, { k: 'pts', label: 'PTS' }, { k: 'reb', label: 'REB' }, { k: 'ast', label: 'AST' }, { k: 'stl', label: 'STL' },
  { k: 'blk', label: 'BLK' }, { k: 'to', label: 'TO' }, { k: 'fg', label: 'FG%' }, { k: 'tp', label: '3P%' }, { k: 'ts', label: 'TS%' },
  { k: 'gs', label: 'GmSc' },
];

/** Fewer games than this and the line gets a "small sample" mark. */
const SMALL = 5;

interface Row extends FaRow {
  avg: FaAvg | null;
  legacy: { total: number; rank: number } | null;
  hw: ReturnType<typeof hardware>;
}

export function FreeAgents() {
  const { seasons, consts } = useLeague();
  const auth = useMyPactAuth();
  const loaded = useFreeAgentPosts();
  const [savedPosts, setSavedPosts] = useState<typeof loaded.posts | null>(null);
  const posts = savedPosts ?? loaded.posts;
  const views = useEraViews();
  const [view, setView] = useState<View>('career');
  const [key, setKey] = useState<Key>('gs');
  const [dir, setDir] = useState(-1);

  const played = SEASONS.filter((k) => seasons[k].games.length > 0);
  const all = useMemo<Row[]>(() => {
    const rows = freeAgentRows(consts.FREE_AGENTS, tagGames(seasons, SEASONS), SEASONS);
    const legacyRows = (views[0]?.rows ?? []).slice().sort((a, b) => b.total - a.total);
    return rows.map((r) => {
      const i = r.gamertag ? legacyRows.findIndex((x) => x.player === r.gamertag) : -1;
      return {
        ...r,
        avg: null,
        legacy: i >= 0 && legacyRows[i].total > 0 ? { total: legacyRows[i].total, rank: i + 1 } : null,
        hw: hardware(consts, r.gamertag),
      };
    });
  }, [seasons, consts, views]);

  const vets = all.filter((r) => r.played);
  const fresh = all.filter((r) => !r.played);

  const rows = vets
    .map((r) => ({ ...r, avg: averages(view === 'career' ? r.career : view === 'po' ? r.playoffs : r.bySeason[view]) }))
    .sort((a, b) => {
      const x = value(a, key);
      const y = value(b, key);
      if (x === null && y === null) return a.name.localeCompare(b.name);
      if (x === null) return 1;
      if (y === null) return -1;
      const cmp = typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y;
      return cmp * dir || a.name.localeCompare(b.name);
    });

  function sortBy(k: Key) {
    if (key === k) setDir((d) => -d);
    else {
      setKey(k);
      setDir(k === 'name' || k === 'last' || k === 'to' ? 1 : -1);
    }
  }

  const viewOptions = [
    { id: 'career', label: 'Career' },
    ...played.slice().reverse().map((k) => ({ id: k, label: `Season ${seasonNum(k)}` })),
    { id: 'po', label: 'Playoffs' },
  ];
  const viewLabel = view === 'career' ? 'career regular season' : view === 'po' ? 'career playoffs' : `Season ${seasonNum(view)} regular season`;
  const head: { k: Key; label: string }[] = [{ k: 'name', label: 'Player' }, { k: 'last', label: 'Last team' }, ...STATS, { k: 'legacy', label: 'Legacy' }];

  function cell(r: Row & { avg: FaAvg | null }, k: Key, i: number) {
    const cls = k === key ? 'sorted' : '';
    const a = r.avg;
    if (k === 'name') {
      return (
        <td key={k} className={cls}>
          <span className="nums mr-2 inline-block w-5 text-xs font-medium text-muted">{i + 1}</span>
          <PlayerLink name={r.gamertag!} season={r.lastSeason ?? undefined} />
          {r.name !== r.gamertag && <span className="block pl-7 text-[11px] font-normal text-muted">{r.name}</span>}
          {postLine(postFor(posts, r.gamertag)) && <span className="mt-0.5 block pl-7 text-[11px] font-normal text-muted">{postLine(postFor(posts, r.gamertag))}</span>}
          {postFor(posts, r.gamertag)?.note && <span className="mt-0.5 block pl-7 text-[11px] font-normal text-muted">{postFor(posts, r.gamertag)?.note}</span>}
        </td>
      );
    }
    if (k === 'last') {
      return (
        <td key={k} className={cx(cls, '!text-left')}>
          <TeamLink team={r.lastTeam} season={r.lastSeason ?? undefined} className="font-medium" />
          <span className="block text-[10px] font-normal text-muted">Season {seasonNum(r.lastSeason ?? 's1')} · played {r.seasons.map((s) => `S${seasonNum(s)}`).join(', ')}</span>
        </td>
      );
    }
    if (k === 'legacy') {
      return <td key={k} className={cls}>{r.legacy ? <>{legacyFmt(r.legacy.total)}<span className="block text-[10px] font-normal text-muted">#{r.legacy.rank} all-time</span></> : <span className="text-muted">–</span>}</td>;
    }
    if (!a) {
      if (k === 'gp' && view === 'career' && r.playoffs.gp) return <td key={k} className={cx(cls, 'text-muted')}>0<span className="block text-[10px] font-normal">playoffs only</span></td>;
      return <td key={k} className={cx(cls, 'text-muted')}>–</td>;
    }
    if (k === 'gp') {
      return (
        <td key={k} className={cls}>
          {a.gp}
          <span className={cx('block text-[10px] font-normal', a.gp < SMALL ? 'text-bad' : 'text-muted')}>{a.gp < SMALL ? 'small sample' : `${a.w}–${a.gp - a.w}`}</span>
        </td>
      );
    }
    if (k === 'fg' || k === 'tp') {
      return <td key={k} className={cls}>{a[k] === null ? '–' : fmt(a[k]!)}<span className="block text-[10px] font-normal text-muted">{k === 'fg' ? a.fgma : a.tpma}</span></td>;
    }
    if (k === 'ts') return <td key={k} className={cls}>{a.ts === null ? '–' : fmt(a.ts)}</td>;
    return <td key={k} className={cls}>{fmt(a[k as 'pts'])}</td>;
  }

  const note = consts.FREE_AGENTS_NOTE;
  const myTag = auth.profile?.linked ? auth.profile.gamertag || '' : '';
  const iAmFree = !!myTag && consts.FREE_AGENTS.some((row) => (row[1] || '').toLowerCase() === myTag.toLowerCase());
  return (
    <div>
      <PageHead
        kicker="League"
        title="Free agents"
        sub={`${all.length} currently available · ${vets.length} returning · ${fresh.length} without matched games. Stats below are ${viewLabel}, per game.`}
      >
        <Seg label="Stats from" value={view} onChange={(id) => setView(id as View)} options={viewOptions} />
      </PageHead>

      {note && <p className="mb-3 text-xs text-muted">Original snapshot: {note} See the <a className="text-accent hover:underline" href="#league-offseason">offseason projection</a> for who each team can still re-sign.</p>}
      {loaded.error && <p className="mb-3 text-sm text-muted">{loaded.error}</p>}
      <div className="mb-4"><FreeAgentPostForm key={myTag + (postFor(posts, myTag)?.build || '') + (postFor(posts, myTag)?.role || '')} posts={posts} freeAgent={iAmFree} onSaved={setSavedPosts} /></div>
      <p className="mb-2 text-xs text-muted sm:hidden">Swipe the table. The player column stays put.</p>

      <div className="scroll-table rounded-lg border border-line bg-panel">
        <table>
          <thead>
            <tr>
              {head.map((c) => (
                <th key={c.k} className={key === c.k ? 'on' : ''} aria-sort={key === c.k ? (dir < 0 ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" className="sort hit" onClick={() => sortBy(c.k)}>{c.label}{key === c.k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</button>
                </th>
              ))}
              <th>Hardware</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.name}>
                {head.map((c) => cell(r, c.k, i))}
                <td className="!whitespace-normal !text-left font-normal">
                  {r.hw.length ? (
                    <div className="w-max max-w-[17rem] space-y-0.5 text-xs leading-snug">
                      {[...new Set(r.hw.map((h) => h.s))].map((s) => (
                        <div key={s}>
                          <span className="mr-1.5 font-semibold text-muted">{s}</span>
                          {r.hw.filter((h) => h.s === s).map((h, j) => (
                            <span key={h.t}>{j > 0 && ' · '}<span className={h.title ? 'font-bold text-accent' : ''}>{h.t}</span></span>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : <span className="text-muted">–</span>}
                </td>
                <td className="!whitespace-normal !text-left font-normal">
                  <div className="w-max min-w-[12rem] max-w-[24rem] whitespace-normal leading-snug text-muted">{r.note || '–'}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-1 mt-8 font-display text-2xl font-bold uppercase">No matched games</h2>
      <p className="mb-3 max-w-2xl text-sm text-muted">These names have no matching box scores. Some gamertags still need verification before the league can confirm reserve eligibility.</p>
      <Card>
        <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {fresh.map((r) => (
            <li key={r.name} className="min-w-0">
              <span className="font-semibold">{r.name}</span>
              {r.gamertag && r.gamertag !== r.name && <span className="ml-1 text-xs text-muted">({r.gamertag})</span>}
              {r.note && <span className="block text-xs leading-snug text-muted">{r.note}</span>}
              {postLine(postFor(posts, r.gamertag || r.name)) && <span className="block text-xs leading-snug text-muted">{postLine(postFor(posts, r.gamertag || r.name))}</span>}
              {postFor(posts, r.gamertag || r.name)?.note && <span className="block text-xs leading-snug text-muted">{postFor(posts, r.gamertag || r.name)?.note}</span>}
            </li>
          ))}
        </ul>
      </Card>

      <details className="mt-4 text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer font-semibold text-fg">How this page is built</summary>
        <div className="mt-2 grid max-w-3xl gap-2">
          <p>The count reflects current availability. The original Discord snapshot includes players who may have signed since then. We match names using box scores, contract sheets and known aliases. A player whose box scores used two spellings is counted once.</p>
          <p><b className="text-fg">Career</b> is every regular-season game across seasons. <b className="text-fg">Playoffs</b> is every playoff game. A game a player didn't finish (graded out, fouled out, lagged out) counts as a game with zeros, the same as the rest of the site.</p>
          <p><b className="text-fg">GmSc</b> is Game Score: PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA − FTM) + 0.5·REB + STL + 0.7·AST + 0.7·BLK − TO. <b className="text-fg">Legacy</b> is the all-time score from the Legacy page. Fewer than {SMALL} games is marked as a small sample.</p>
        </div>
      </details>
    </div>
  );
}

function value(r: Row & { avg: FaAvg | null }, k: Key): number | string | null {
  if (k === 'name') return r.gamertag ?? r.name;
  if (k === 'last') return r.lastTeam;
  if (k === 'legacy') return r.legacy?.total ?? null;
  const a = r.avg;
  if (!a) return null;
  return a[k] ?? null;
}
