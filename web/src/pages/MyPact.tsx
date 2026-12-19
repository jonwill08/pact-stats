import { useState } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { SEASONS, SEASON_NAME } from '../types';
import { gameHash, playerHash, teamHash, viewHash } from '../lib/hash';
import { preferences, preferenceKey, recentGames } from '../lib/myPact';
import { shortTeam } from '../lib/format';
import { tradeBook } from '../lib/trades';

const card = 'min-w-0 rounded-xl border border-line bg-panel p-5';
const title = 'mt-2 break-words font-display text-3xl font-extrabold uppercase italic';
const link = 'inline-block py-2 font-bold text-accent hover:underline';

export function MyPact() {
  const { seasons, consts } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const book = tradeBook(consts.CONTRACTS4, consts.CAPT3);
  const players = [...new Set([...SEASONS.flatMap(k => [...seasons[k].players, ...seasons[k].po_players].map(p => p.player)),
    ...book.flatMap(t => t.contracts.map(c => c.gamertag || ''))].filter(p => p && !consts.HIDDEN[p]))].sort((a,b) => a.localeCompare(b));
  const teams = [...new Set([...SEASONS.flatMap(k => seasons[k].standings.map(t => t.team)), ...book.map(t => t.team)])].sort();
  const [prefs, setPrefs] = useState(() => {
    try { return preferences(localStorage.getItem(preferenceKey), players, teams); }
    catch { return preferences(null, players, teams); }
  });
  const [failed, setFailed] = useState(false);
  function update(next: typeof prefs) {
    setPrefs(next);
    try {
      if (next.player || next.team) localStorage.setItem(preferenceKey, JSON.stringify(next));
      else localStorage.removeItem(preferenceKey);
      setFailed(false);
    } catch { setFailed(true); }
  }
  const { player, team } = prefs;
  const stats = data.players.find(p => p.player === player);
  const standing = data.standings.find(t => t.team === team);
  const games = recentGames(data.games, player, team);
  const sheet = season === 's4' ? book.find(t => t.team === team) : undefined;
  const previous = SEASONS.slice(0, SEASONS.indexOf(season)).reverse().find(k => seasons[k].players.some(p => p.player === player));
  return <div className="grid gap-5">
    <div><p className="kicker">{SEASON_NAME[season]} · Favorites</p>
      <h1 className="font-display text-5xl font-extrabold uppercase italic">My Pact</h1>
      <p className="mt-2 text-sm text-muted" role="status">{failed ? 'Storage unavailable. Picks may reset when you leave this page.' : 'Follow a player, a team or both. Picks save automatically in this browser.'}</p>
    </div>
    <div className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-soft p-4">
      {(['player','team'] as const).map(key => <label key={key} className="min-w-0 flex-[1_1_14rem] text-sm font-bold">
        {key === 'player' ? 'Favorite player' : 'Favorite team'}
        <select className="mt-2 block w-full rounded-md border border-line bg-panel p-3 text-base text-fg" value={prefs[key]} onChange={e => update({...prefs,[key]:e.target.value})}>
          <option value="">Choose a {key}</option>
          {(key === 'player' ? players : teams).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>)}
      <button className="hit p-3 text-sm font-bold disabled:opacity-50" disabled={!player && !team} onClick={() => update({player:'',team:''})}>Clear picks</button>
    </div>
    {(player || team) && <>
      <div className={player && team ? 'grid gap-4 md:grid-cols-2' : 'grid'}>
        {player && <section className={card}><p className="kicker">Player · Regular season</p><h2 className={title}>{player}</h2>
          {stats ? <><p className="my-3 font-semibold">{stats.pts} PPG · {stats.reb} RPG · {stats.ast} APG</p>
            <a className={link} href={playerHash(season,player)}>Player profile →</a></> :
            <><p className="mt-2">No regular-season stats yet.</p>{previous && <a className={link} href={playerHash(previous,player)}>{SEASON_NAME[previous]} profile →</a>}</>}
        </section>}
        {team && <section className={card}><p className="kicker">Team · Regular season</p><h2 className={title}>{team}</h2>
          {standing?.gp ? <><p className="my-3 font-semibold">{standing.w} wins · {standing.l} losses</p><a className={link} href={teamHash(season,team)}>Team stats →</a></> : <p className="mt-2">No regular-season games yet.</p>}
          {sheet && <div>{sheet.used != null && sheet.cap != null && <p className="mt-2">{sheet.used} of {sheet.cap} tokens used</p>}<a className={link} href={viewHash(season,'league-contracts')}>Contract books →</a></div>}
        </section>}
      </div>
      <section className={card}><p className="kicker">{SEASON_NAME[season]} · Box scores</p><h2 className={title}>Recent games</h2>
        {!games.length && <p className="mt-3 text-muted">Games involving your picks will appear here when posted.</p>}
        {games.map(g => {
          const line = player && g.sides.flatMap(s => s.players).find(p => p.p === player);
          return <a key={g.key} href={gameHash(season,g.key)} className="mt-3 block border-t border-line pt-3 hover:text-accent">
            <div className="text-xs text-muted">{g.label || 'Game '+g.id}</div>
            <div className="font-bold">{g.sides.map(s => shortTeam(s.team)+' '+s.pts).join('  ·  ')} →</div>
            {line && <div className="break-words text-sm">{player} · {line.pts} PTS · {line.reb} REB · {line.ast} AST</div>}
          </a>;
        })}
      </section>
    </>}
  </div>;
}
