// Runs after vite build. Writes one small page per player, team and game with link-preview tags.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSeason } from '../web/src/data/load.ts';
import { fmt, shortTeam } from '../web/src/lib/format.ts';
import { sharePath, shareTarget } from '../web/src/lib/share.ts';
import { teamLogoForTeam } from '../web/src/lib/teamTheme.ts';
import { SEASONS, SEASON_NAME } from '../web/src/types.ts';

const SITE = 'https://jonwill08.github.io/pact-stats/';
const dist = join(dirname(fileURLToPath(import.meta.url)), '../web/dist');
const read = (file) => JSON.parse(readFileSync(join(dist, 'data', file), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hidden = read('consts.json').HIDDEN || {};
let count = 0;

function page(kind, season, id, title, description, image) {
  const path = sharePath(kind, season, id);
  const target = '../'.repeat(path.split('/').length - 1) + shareTarget(kind, season, id);
  const large = kind === 'game' && !!image;
  const picture = SITE + (image || 'images/social-card.png');
  mkdirSync(dirname(join(dist, path)), { recursive: true });
  writeFileSync(join(dist, path), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)} · Pact Elite</title>
<meta name="description" content="${esc(description)}">
<meta property="og:site_name" content="Pact Elite Basketball">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(picture)}">
<meta name="twitter:card" content="${large ? 'summary_large_image' : 'summary'}">
<meta name="theme-color" content="#70B0E0">
<script>location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')});</script>
</head>
<body><p><a href="${esc(target)}">Open ${esc(title)}</a></p></body>
</html>
`);
  count++;
}

for (const season of SEASONS) {
  const data = normalizeSeason(read(season + '.json'));
  const when = SEASON_NAME[season];
  const lines = new Map([...data.po_players.map((p) => [p.player, [p, 'playoff']]), ...data.players.map((p) => [p.player, [p, 'regular-season']])]);
  for (const [name, [p, part]] of lines) {
    const stats = hidden[name] ? `${shortTeam(p.team)} · ${when}`
      : `${fmt(p.pts)} PTS · ${fmt(p.reb)} REB · ${fmt(p.ast)} AST in ${p.gp} ${part} game${p.gp === 1 ? '' : 's'}${p.gs == null ? '' : ` · ${fmt(p.gs)} Game Score`}`;
    page('player', season, name, `${name} · ${shortTeam(p.team)} · ${when}`, stats, teamLogoForTeam(p.team)?.src);
  }
  for (const t of data.standings) {
    if (!t.gp) continue;
    page('team', season, t.team, `${t.team} · ${when}`, `${t.w}–${t.l} · ${fmt(t.pf / t.gp)} points per game, ${fmt(t.pa / t.gp)} allowed`, teamLogoForTeam(t.team)?.src);
  }
  for (const g of data.games) {
    const [a, b] = g.sides;
    if (!a || !b) continue;
    const [w, l] = a.pts >= b.pts ? [a, b] : [b, a];
    const art = `graphics/preview/game-${season}-${g.key}.png`;
    page('game', season, g.key, `${shortTeam(w.team)} ${w.pts}, ${shortTeam(l.team)} ${l.pts}`,
      [g.label, when, g.date].filter(Boolean).join(' · ') + (g.recap ? `. ${g.recap}` : ''), existsSync(join(dist, art)) ? art : undefined);
  }
}
console.log(`wrote ${count} share pages to web/dist/share`);
