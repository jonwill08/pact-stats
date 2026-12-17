import { useEffect, useState } from 'react';
import { Card, Empty, PageHead, PlayerLink, TeamLink } from '../components/ui';
import { loadOffseason, type Carry, type FreeAgent, type Offseason as OffseasonData, type OffTeam } from '../lib/offseason';

function yrs(n: number | null) {
  if (n === null) return '?';
  return n === 1 ? '1 yr' : `${n} yrs`;
}

function Name({ p, known }: { p: string; known: boolean }) {
  return known ? <PlayerLink name={p} season="s3" /> : <span className="font-semibold">{p}<span className="ml-1 text-[11px] font-normal text-muted">(no gamertag)</span></span>;
}

function TeamCard({ t, rolled }: { t: OffTeam; rolled: boolean }) {
  const carryStay = t.carry;
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold uppercase"><TeamLink team={t.team} season="s3" /></h2>
        <span className="nums text-sm font-semibold">
          S4 tokens: {t.projected_tokens}{t.tokens_complete ? '' : ' + ?'} of {t.s4_cap ?? t.cap ?? '?'}
        </span>
      </div>
      <p className="text-xs text-muted">S3 sheet: {t.posted_used ?? 'not posted'} of {t.cap ?? '?'} tokens used.{t.s4_cap !== t.cap ? ` S3 champion, so the S4 cap is ${t.s4_cap}.` : ''} Tokens on released or waived players come back for S4 and aren't counted here.</p>
      <p className="text-xs text-muted">S3 roster: {t.roster_now} players + captain = {t.roster_now_with_captain} (max 8, not counting the captain).</p>

      <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Expiring after Season 3</h3>
      {t.expiring.length ? (
        <ul className="mt-1 space-y-1 text-sm">
          {t.expiring.map((e) => (
            <li key={e.player}>
              <Name p={e.player} known={e.gamertag_known} />
              <span className="ml-2 text-xs text-muted">{e.deal}</span>
              {e.reserve && <span className="ml-2 rounded bg-panel px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted">reserve · can't be re-signed</span>}
              {e.option && <span className="ml-2 rounded border border-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent">{e.option} option · {e.option} decides{e.option === 'team' ? ' · can also be re-signed' : ''}</span>}
              {e.needs_confirmation && <span className="ml-2 rounded border border-accent px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent">{e.option_used} option marked exercised · needs admin confirmation</span>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted">Nobody.</p>}
      {t.expiring.some((e) => e.can_resign) && (
        <p className="mt-1 text-xs text-muted">Can re-sign any of: {t.resign_candidates.join(', ')} (no limit on offseason re-signs). Can also extend 1 player who isn't expiring. Both happen before S4 free agency.{t.offseason_resigns?.length ? ` Offseason re-signs so far: ${t.offseason_resigns.join(', ')}.` : ''}</p>
      )}

      {t.options.length > 0 && (
        <>
          <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Open options</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {t.options.map((o) => (
              <li key={o.player + o.option}>
                <Name p={o.player} known={o.gamertag_known} />
                <span className="ml-2 text-xs text-muted">{o.option} option, held by the {o.holder} · {o.due_after_s3 ? 'comes due this offseason' : `later (${yrs(o.years)} left)`}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {t.pending_terms.length > 0 && (
        <>
          <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">Terms not posted</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {t.pending_terms.map((p) => (
              <li key={p.player}><Name p={p.player} known={p.gamertag_known} /><span className="ml-2 text-xs text-muted">{p.deal}</span></li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{rolled ? 'Season 4 contracts (rollover applied, fresh playoff re-signs marked)' : 'Projected for Season 4 (years left minus one)'}</h3>
      <div className="scroll-table mt-1">
        <table>
          <thead><tr><th>Player</th><th>S3 left</th><th>S4 left</th><th>Note</th></tr></thead>
          <tbody>
            {carryStay.map((c: Carry) => (
              <tr key={c.player + c.deal + c.note}>
                <td><Name p={c.player} known={c.gamertag_known} /></td>
                <td>{c.years_left ?? '–'}</td>
                <td>{c.deal === 'Captain' ? '–' : yrs(c.years_s4)}</td>
                <td className="!text-left font-normal text-muted">{c.note || c.deal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {t.flags.map((f) => <p key={f} className="mt-2 text-xs text-accent">⚠ {f}</p>)}
    </Card>
  );
}

const GROUPS: { key: FreeAgent['status']; title: string; sub: string }[] = [
  { key: 'available', title: 'Available now', sub: 'Released or cut and not signed since.' },
  { key: 'unclear', title: 'Unclear', sub: 'Played in Season 3 but on no contract sheet (admins haven\'t said whether they are free agents), or probably already on a sheet under a display name with no gamertag.' },
  { key: 'projected', title: 'Projected after Season 3', sub: 'Under contract now; the deal ends when Season 3 comes off. Each team can re-sign any of its own expiring, non-reserve players first.' },
];

export function Offseason() {
  const [data, setData] = useState<OffseasonData | null | undefined>(undefined);
  useEffect(() => { loadOffseason().then(setData); }, []);
  if (data === undefined) return <div><PageHead kicker="League" title="Offseason" /><Empty>Loading…</Empty></div>;
  if (data === null) return <div><PageHead kicker="League" title="Offseason" /><Empty>The offseason projection isn't available.</Empty></div>;
  const expCount = data.expiring.length;
  return (
    <div>
      <PageHead
        kicker="League · Season 3 → Season 4"
        title="Offseason"
        sub={data.rolled_over
          ? 'The Season 4 rollover is applied: one year off every contract, except playoff re-signs and extensions, which are fresh. The Season 3 book stays as the Season 3 record. Players at 0 yrs are expiring and can be re-signed before S4 free agency, with no limit on offseason re-signs.'
          : 'A projection computed from the Season 3 contracts and transactions. Nothing here has been applied: the Season 3 book stays as posted until an admin approves the rollover.'}
      />
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Card><p className="text-xs text-muted">Expiring after S3</p><p className="nums font-display text-3xl font-extrabold">{expCount}</p></Card>
        <Card><p className="text-xs text-muted">Free agents (all)</p><p className="nums font-display text-3xl font-extrabold">{data.free_agent_count}</p></Card>
        <Card><p className="text-xs text-muted">Available now</p><p className="nums font-display text-3xl font-extrabold">{data.free_agents.filter((f) => f.status === 'available').length}</p></Card>
      </div>
      <p className="mb-4 text-sm text-muted">{data.note}</p>

      <div className="grid gap-3 lg:grid-cols-2">
        {data.teams.map((t) => <TeamCard key={t.team} t={t} rolled={!!data.rolled_over} />)}
      </div>

      <h2 className="mb-2 mt-8 font-display text-2xl font-bold uppercase">Free agents</h2>
      {GROUPS.map((g) => {
        const rows = data.free_agents.filter((f) => f.status === g.key);
        if (!rows.length) return null;
        return (
          <Card key={g.key} className="mb-3">
            <h3 className="font-display text-lg font-bold uppercase">{g.title} <span className="text-muted">({rows.length})</span></h3>
            <p className="text-xs text-muted">{g.sub}</p>
            <div className="scroll-table mt-2">
              <table>
                <thead><tr><th>Player</th><th>Last team</th><th>Why</th></tr></thead>
                <tbody>
                  {rows.map((f) => (
                    <tr key={f.player}>
                      <td><Name p={f.player} known={f.gamertag_known !== false} /></td>
                      <td className="!text-left">{f.last_team ? <TeamLink team={f.last_team} season="s3" /> : '–'}</td>
                      <td className="!text-left font-normal">{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
