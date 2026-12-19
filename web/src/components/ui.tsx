import type { ReactNode } from 'react';
import type { SeasonKey } from '../types';
import { cx, shortTeam } from '../lib/format';
import { gameHash, playerHash, teamHash } from '../lib/hash';
import { useRoute } from '../lib/useRoute';
import { useLeague } from '../data/LeagueContext';

/** Interlocking P and E: the E stem sits inside the P bowl so the letters share one mark. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="1.5" y="1.5" width="45" height="45" rx="11" fill="var(--navy)" />
      <rect x="3.2" y="3.2" width="41.6" height="41.6" rx="9.4" fill="none" stroke="var(--gold)" strokeWidth="1.5" />
      <path
        fill="var(--gold)"
        d="M11.2 35.2V12.8h10.1c5.1 0 8.2 2.8 8.2 7.1 0 4.4-3.2 7.2-8.4 7.2h-5.3v8.1H11.2Zm4.6-12.4h4.8c2.4 0 3.8-1.2 3.8-3.1s-1.4-3.1-3.8-3.1h-4.8v6.2Z"
      />
      <path
        fill="#F6DC7A"
        d="M22.4 12.8h14.6v3.7H27.1v5.1h8.7v3.6h-8.7v6.3H37v3.7H22.4V12.8Z"
      />
    </svg>
  );
}

const TEAM_MARK: Record<string, { bg: string; fg: string }> = {
  'Team EJ': { bg: '#0B3A6E', fg: '#F4D56A' },
  'Team Vee': { bg: '#7A1F2B', fg: '#F7E7C1' },
  'Team Tone': { bg: '#1F4D3A', fg: '#E7F6C8' },
  'Team Ahmad': { bg: '#3B2A6E', fg: '#E4D7FF' },
  'Team Cut': { bg: '#8A3B12', fg: '#FFE2C4' },
  'Team Mace': { bg: '#1A1A1A', fg: '#89CFF0' },
  'Team Tre': { bg: '#0E4C5A', fg: '#D7F6FF' },
  'Team Algorithm': { bg: '#081B38', fg: '#D4A017' },
};

export function TeamMark({ team, className }: { team: string; className?: string }) {
  const short = shortTeam(team);
  const tone = TEAM_MARK[team] ?? { bg: '#081B38', fg: '#F4D56A' };
  const letters = short.slice(0, 2).toUpperCase();
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-md font-display text-[11px] font-extrabold uppercase tracking-wide', className)}
      style={{ background: tone.bg, color: tone.fg }}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

export function PageHead({ kicker, title, sub, children }: { kicker?: string; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {kicker && <div className="kicker">{kicker}</div>}
        <h1 className="font-display text-[2.15rem] font-extrabold uppercase italic leading-none tracking-wide sm:text-5xl">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-lg border border-line p-4 shadow-card', className?.includes('bg-') ? className : cx('bg-panel', className))}>{children}</section>;
}

export function Seg({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string }[]; onChange: (id: string) => void }) {
  return (
    <div className="inline-flex max-w-full flex-wrap rounded-md border border-line bg-elev p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={cx('hit rounded px-3 py-1.5 text-sm font-semibold', value === o.id ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PlayerLink({ name, season, className, children }: { name: string; season?: SeasonKey; className?: string; children?: ReactNode }) {
  const route = useRoute();
  const { consts } = useLeague();
  const s = season ?? route.season;
  const tag = consts.TAGS[name];
  return (
    <a href={playerHash(s, name)} className={cx('hit font-semibold hover:text-accent', className)}>
      {children ?? name}
      {tag && <span className="ml-1.5 rounded bg-bad px-1 py-px align-middle text-[10px] font-bold tracking-wider text-white">{tag}</span>}
    </a>
  );
}

export function TeamLink({ team, season, className, children }: { team: string; season?: SeasonKey; className?: string; children?: ReactNode }) {
  const route = useRoute();
  return (
    <a href={teamHash(season ?? route.season, team)} className={cx('hit hover:text-accent', className)}>
      {children ?? shortTeam(team)}
    </a>
  );
}

export function GameLink({ gameKey, season, className, children }: { gameKey: string; season?: SeasonKey; className?: string; children: ReactNode }) {
  const route = useRoute();
  return (
    <a href={gameHash(season ?? route.season, gameKey)} className={cx('hit hover:text-accent', className)}>
      {children}
    </a>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line bg-panel px-4 py-8 text-sm text-muted">{children}</div>;
}

export function Rich({ html }: { html: string }) {
  const safe = html.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  return <div className="rich text-sm leading-relaxed text-muted" dangerouslySetInnerHTML={{ __html: safe }} />;
}

export function StatCell({ label, value, sub, tone }: { label: string; value: string; sub?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-md bg-bg px-2.5 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className={cx('nums text-lg font-semibold leading-tight', tone === 'good' && 'text-good', tone === 'bad' && 'text-bad')}>{value}</div>
      {sub && <div className="text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function placeLabel(place: number, of: number) {
  return (
    <>
      {place === 1 ? <b className="text-accent">1st</b> : `#${place}`} of {of}
    </>
  );
}
