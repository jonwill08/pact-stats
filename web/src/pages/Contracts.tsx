import { useMemo } from 'react';
import { useLeague } from '../data/LeagueContext';
import { useRoute } from '../lib/useRoute';
import { teamBook, type TeamBook } from '../lib/contractBook';
import rules from '../data/rules.json';
import { cx, shortTeam } from '../lib/format';
import { SEASON_NAME } from '../types';
import { ContractRows } from '../components/ContractRows';
import { Card, Empty, PageHead, PageTabs, PlayerLink, Rich, TeamLink, TeamMark } from '../components/ui';

type Row = TeamBook & { extra: string[]; note?: string; fix?: string };

/** Every team's roster, deals and token budget on one page, plus the written rules. */
export function Contracts({ tab = 'teams' }: { tab?: string }) {
  const { seasons, consts, live } = useLeague();
  const { season } = useRoute();
  const data = seasons[season];
  const current = season === 's4';
  const teams = useMemo<Row[]>(() => {
    const played = (team: string) => data.players.filter((p) => p.team === team).sort((a, b) => (b.gs || 0) - (a.gs || 0)).map((p) => p.player);
    const sheets = season === 's1' ? [] : season === 's2' ? consts.CONTRACTS : season === 's3' ? consts.CONTRACTS3 : consts.CONTRACTS4;
    if (!sheets.length) {
      return data.standings.map((t) => ({ team: t.team, captain: '', rows: [], gone: [], count: played(t.team).length, left: null, used: null, cap: null, extra: played(t.team) }));
    }
    return sheets.map((sheet) => {
      const book = teamBook(sheet, season === 's2' ? {} : consts.CAPT3, live);
      const listed = new Set([book.captain, ...book.rows.map((r) => r.tag), ...book.gone.map((r) => r.tag)]);
      return { ...book, note: live ? undefined : sheet.note, fix: live ? undefined : sheet.fix, extra: played(sheet.team).filter((p) => !listed.has(p)) };
    });
  }, [season, data, consts, live]);
  const sub = season === 's1'
    ? 'Season 1 had no contracts, so these are the players who appeared for each team. Tap a team.'
    : `Every ${SEASON_NAME[season]} roster, deal and token budget. Tap a team.`;
  return (
    <div>
      <PageHead kicker="League" title="Contracts" sub={tab === 'rules' ? 'How contracts and tokens work.' : sub} />
      <PageTabs view="league-contracts" tab={tab} label="Contracts" />
      {tab === 'rules' ? <Rules /> : !teams.length ? <Empty>No {SEASON_NAME[season]} sheets yet.</Empty> : (
        <div className="overflow-hidden rounded-xl border border-line bg-panel shadow-card">
          {teams.map((t) => (
            <details key={season + t.team} className="group border-b border-line last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-3 hover:bg-soft sm:px-4 [&::-webkit-details-marker]:hidden">
                <TeamMark team={t.team} className="h-10 w-10" />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-extrabold uppercase leading-tight">{shortTeam(t.team)}</span>
                  <span className={cx('block break-words text-xs', current && t.count > rules.rosterMax + 1 ? 'text-bad' : 'text-muted')}>{t.captain ? t.captain + ' · ' : ''}{current ? `${t.count} of ${rules.rosterMax + 1} players` : `${t.count} players`}</span>
                </span>
                {t.cap != null && (
                  <span className="shrink-0 text-right">
                    <span className={cx('nums block font-display text-xl font-extrabold leading-tight', t.left != null && t.left < 0 ? 'text-bad' : t.left === 0 ? 'text-muted' : 'text-accent')}>{t.left ?? '–'}</span>
                    <span className="block text-xs text-muted">{t.left === 1 ? 'token left' : 'tokens left'}</span>
                  </span>
                )}
                <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="border-t border-line bg-soft px-3 pb-3 sm:px-4">
                <ContractRows rows={t.rows} season={season} />
                {t.gone.length > 0 && <p className="mt-3 text-xs text-muted"><b className="text-fg">Left the team: </b>{t.gone.map((r) => `${r.name}${r.terms ? ` (${r.terms})` : ''}`).join(', ')}</p>}
                {t.extra.length > 0 && (
                  <p className="mt-3 text-xs text-muted">
                    <b className="text-fg">{t.rows.length ? 'Also played: ' : 'Played: '}</b>
                    {t.extra.map((p, i) => <span key={p}>{i > 0 && ', '}<PlayerLink name={p} season={season} /></span>)}
                  </p>
                )}
                {t.fix && <p className="mt-3 text-xs text-muted">{t.fix}</p>}
                <p className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted">
                  <span>{t.used != null && t.cap != null ? `${t.used} of ${t.cap} tokens used` : ''}{t.note ? ` · ${t.note}` : ''}</span>
                  <TeamLink team={t.team} season={season} className="font-semibold text-accent">Team page →</TeamLink>
                </p>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function Rules() {
  const { consts } = useLeague();
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {consts.CRULES.map((rule) => (
        <Card key={String(rule[0])}>
          <h2 className="font-display text-lg font-bold uppercase">{String(rule[0])}</h2>
          <Rich html={String(rule[1] || '')} />
        </Card>
      ))}
    </div>
  );
}
