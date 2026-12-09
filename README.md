# Pact Elite Basketball stats site

Every push to `main` rebuilds the site and publishes it to GitHub Pages at
[https://jonwill08.github.io/pact-stats/](https://jonwill08.github.io/pact-stats/).

The published site is a Vite + React app. The numbers still come from the Python
pipeline. Nothing in `data2.json`, `data_s2.json`, `data_s3.json`, `league.json`,
or `season-averages.html` is edited by hand.

## What the bot reads

PactBot fetches these two URLs every five minutes. The shape does not change:

- `https://jonwill08.github.io/pact-stats/league.json`
- `https://jonwill08.github.io/pact-stats/league_notes.md`

`export_bot.py` still builds `league.json` from `compute2.py` output plus the
constants `extract.js` pulls out of `tpl.html`. Extra keys extracted for the
React app (`CONTRACTS`, `TAGS`, `CAPTAINS`, `FORMER`, `S1CHAMPS`, `S2CHAMPS`)
are ignored by the exporter. `ALIAS` still fails to extract; that is expected.

## Source files

- `games.json`, `games_s2.json`, `games_s3.json` — raw box scores
- `season_meta.json` — playoff labels, series, crew names, matchup rules
- `compute2.py` — `python3 compute2.py s1|s2|s3` writes the season JSON, including playoff runs (average Game Score, 2+ games, graded-out lines left out)
- `tpl.html` — legacy page, and the source of the constants the bot export reads
- `extract.js` — `node extract.js` writes `tplconsts.json`
- `export_bot.py` — `python3 export_bot.py league.json`
- `knowledge/league_notes.md` — published next to `league.json`
- `knowledge/nba_seasons.csv` — NBA player-season rate profiles used for comps. Source: [Basketball-Reference](https://www.basketball-reference.com/leagues/) season totals, 1979-80 on. Refresh with `python3 scripts/fetch_nba_seasons.py` (not part of the site build).
- `web/` — the React app

`compute2.py` adds an optional `nba` object on each regular-season player (closest NBA season and two runner-ups). `export_bot.py` copies player fields through, so `league.json` may include that object. No existing key is renamed or removed.

## Local dev

```bash
python3 compute2.py s1 && python3 compute2.py s2 && python3 compute2.py s3
node extract.js
python3 export_bot.py league.json   # confirms the bot export still builds
cd web && npm install && npm run dev
```

Open http://localhost:5173/pact-stats/ . `npm run dev` copies the generated JSON
into `web/public/data/` (gitignored). Hash routes match the old site: `#home`,
`#players-stats`, `#s2-home`, `#p/<gamertag>`, `#t/<team>`, `#game-g37`.

## Build

```bash
python3 compute2.py s1 && python3 compute2.py s2 && python3 compute2.py s3
node extract.js
cd web && npm run build
```

`npm run build` stages the JSON, typechecks, and writes `web/dist/` with
Vite `base` set to `/pact-stats/`. Routing is hash-based, so GitHub Pages does
not need a 404 fallback.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main`:

1. Compute all three seasons.
2. Extract template constants and write `league.json`.
3. Build the React app.
4. Publish `web/dist` plus `league.json` and `knowledge/league_notes.md`.

`tpl.html` stays in the repo so `extract.js` can keep feeding the bot. It is
no longer what GitHub Pages serves as the homepage. The old `build.py` one-file
page can still be generated locally if you need to compare, but the workflow
does not deploy it.
