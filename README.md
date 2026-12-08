# Pact Elite Basketball stats site

Every push to `main` rebuilds the site and publishes it to GitHub Pages.

- `games.json`, `games_s2.json`, `games_s3.json` — raw box scores (one entry per game)
- `season_meta.json` — playoff labels, series, crew names, matchup rules
- `tpl.html` — the site template
- `compute2.py` → season data, `build.py` → `index.html`
- `export_bot.py` → `league.json`, which PactBot reads from the live site
