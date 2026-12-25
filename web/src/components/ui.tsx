import { useState, type ReactNode } from 'react';
import { SEASON_NAME, prevSeason, type SeasonKey } from '../types';
import { cx, shortTeam } from '../lib/format';
import { gameHash, playerHash, teamHash, viewHash } from '../lib/hash';
import { pageTabs } from '../lib/nav';
import { sharePath, type ShareKind } from '../lib/share';
import { useRoute } from '../lib/useRoute';
import { useLeague } from '../data/LeagueContext';
import { headerLogoForTeam, teamLogoForTeam } from '../lib/teamTheme';

export function PactMark({ className, team }: { className?: string; team?: string }) {
  const logo = headerLogoForTeam(team);
  return (
    <span className={cx('pact-mark', className)} data-logo={logo.key}>
      <img src={import.meta.env.BASE_URL + logo.mark} alt={logo.alt} />
    </span>
  );
}

const TEAM_MARK: Record<string, { bg: string; fg: string }> = {
  'Team EJ': { bg: '#0D1928', fg: '#96D4FF' },
  'Team Vee': { bg: '#111317', fg: '#FFC53D' },
  'Team Tone': { bg: '#211710', fg: '#FF9B4A' },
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
  const logo = teamLogoForTeam(team);
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-md font-display text-[11px] font-extrabold uppercase tracking-wide', className)}
      style={{ background: tone.bg, color: tone.fg }}
      aria-hidden="true"
    >
      {logo ? <img className="h-full w-full rounded-md object-contain" src={import.meta.env.BASE_URL + logo.mark} alt="" loading="lazy" /> : letters}
    </span>
  );
}

/** Decorative team art for player and captain heroes. No league-logo fallback. */
export function TeamWatermark({ team }: { team?: string }) {
  if (!team) return null;
  const logo = teamLogoForTeam(team);
  return (
    <div className="mp-watermark" aria-hidden="true" data-logo={logo?.key ?? 'initials'}>
      {logo ? <img src={import.meta.env.BASE_URL + logo.src} alt="" /> : <span className="mp-watermark-initials">{shortTeam(team).slice(0, 2).toUpperCase()}</span>}
    </div>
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

/** Says a season's stats didn't load, so a failed download never reads as "no games". Compact is the notice above a page that still works. */
export function StatsUnavailable({ season, compact = false }: { season: SeasonKey; compact?: boolean }) {
  const name = SEASON_NAME[season];
  const previous = prevSeason(season);
  const retry = <button type="button" className="hit min-h-11 shrink-0 rounded-md bg-fg px-4 py-2 text-sm font-semibold text-bg" onClick={() => location.reload()}>Try again</button>;
  if (compact) {
    return (
      <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-gold bg-soft px-3 py-2 text-sm font-semibold">
        <span>{name} stats didn’t load, so its games are missing here.</span>{retry}
      </div>
    );
  }
  return (
    <div role="alert" className="py-12 text-center">
      <h1 className="font-display text-3xl font-extrabold uppercase">{name} stats didn’t load</h1>
      <p className="mx-auto mb-4 mt-2 max-w-md text-sm text-muted">This is a loading problem, not the real record. Check your connection and try again.</p>
      {retry}
      {previous && <p className="mt-4 text-sm"><a className="hit font-semibold text-accent" href={viewHash(previous, 'home')}>Open {SEASON_NAME[previous]} →</a></p>}
    </div>
  );
}

/** Copies a link that shows its own preview in Discord. */
export function ShareButton({ kind, season, id }: { kind: ShareKind; season: SeasonKey; id: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    // Preview pages exist only in the built site.
    const url = import.meta.env.DEV ? location.href : new URL(import.meta.env.BASE_URL + sharePath(kind, season, id), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt('Copy this link', url);
    }
  }
  return <button type="button" className="hit rounded-md bg-fg px-3 py-1.5 text-sm font-semibold text-bg" onClick={share}>{copied ? 'Link copied' : 'Share'}</button>;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-lg border border-line p-4 shadow-card', className?.includes('bg-') ? className : cx('bg-panel', className))}>{children}</section>;
}

/** Section title with one link to the full page. The link keeps a thumb-sized tap area without adding height. */
export function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-end justify-between gap-2">
      <h2 className="font-display text-2xl font-extrabold uppercase italic tracking-wide">{title}</h2>
      {href && <a href={href} className="hit -my-2.5 shrink-0 py-3 text-sm font-semibold text-accent">{link} →</a>}
    </div>
  );
}

export function teamPillClass(team: string, selected: boolean, userTeam: string) {
  if (selected) return 'border-accent bg-accent text-ink';
  if (userTeam && team === userTeam) return 'border-accent text-accent';
  return 'border-line text-muted';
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

/** Links between the tabs of one menu page. The tabs themselves are listed in lib/nav.ts. */
export function PageTabs({ view, tab, label }: { view: string; tab: string; label: string }) {
  const { season } = useRoute();
  return (
    <nav aria-label={label} className="mb-3 flex gap-1 rounded-md border border-line bg-elev p-1">
      {pageTabs(view).map((t) => (
        <a key={t.id} href={viewHash(season, `${view}/${t.id}`)} aria-current={tab === t.id ? 'page' : undefined} className={cx('hit flex flex-1 items-center justify-center rounded px-2 py-2 text-center text-sm font-semibold leading-tight', tab === t.id ? 'bg-accent text-ink' : 'text-muted hover:text-fg')}>{t.label}</a>
      ))}
    </nav>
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
