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

- `games.json`, `games_s2.json`, `games_s3.json`, `games_s4.json` — raw box scores
- `season_meta.json` — playoff labels, series, crew names, matchup rules
- `compute2.py` — `python3 compute2.py s1|s2|s3` writes the season JSON, including playoff runs (average Game Score, 2+ games, graded-out lines left out)
- `league_moves.json` — transactions, Season 3 contracts and captains (hand-maintained; PactBot edits it too, see below)
- `tpl.html` — legacy page, and the source of the other constants the bot export reads
- `extract.js` — `node extract.js` writes `tplconsts.json`
- `export_bot.py` — `python3 export_bot.py league.json`
- `knowledge/league_notes.md` — published next to `league.json`
- `knowledge/nba_seasons.csv` — NBA player-season rate profiles used for comps. Source: [Basketball-Reference](https://www.basketball-reference.com/leagues/) season totals, 1979-80 on. Refresh with `python3 scripts/fetch_nba_seasons.py` (not part of the site build).
- `web/` — the React app

`compute2.py` adds an optional `nba` object on each regular-season player (closest NBA season and two runner-ups). `export_bot.py` copies player fields through, so `league.json` may include that object. No existing key is renamed or removed.

## Transactions and contracts: `league_moves.json`

`league_moves.json` is the hand-maintained source for the transaction log and the
current (Season 3) contracts and rosters. It used to be the `TX`, `CONTRACTS3` and
`CAPT3` constants inside `tpl.html`. PactBot also edits this file: when an admin
approves a move from #transactions, the bot commits the change here through the
GitHub API, and the next deploy rebuilds `consts.json` and `league.json` from it.

It is **not** a generated file. Edit it by hand or let the bot edit it.
`node extract.js` copies these three keys into `tplconsts.json` unchanged, and
`build.py` inlines the file into the legacy one-page build in place of `__MOVES__`.

Top-level keys (other keys are allowed and ignored by the site):

- **`TX`**: the transaction log, oldest first (the site shows it newest first). Each entry:
  - `d` (string): when it was posted, free text, e.g. `"Dec 16 · 9:30 PM"` or `"Dec 14"`.
  - `team` (string): `"Team Mace"`, or `"League"` for rulings.
  - `type` (string): one of `Signed`, `Released`, `Waived`, `Cut`, `Trade`, `Re-signed`,
    `Extension`, `Option`, `Retired`, `Un-retired`, `Returned`, `Announced`, `Ruling`, `Ownership`.
    The CSS class on the site is the lowercased type with non-letters removed.
  - `who` (array of strings): gamertags (use a display name only if the gamertag is unknown).
  - `note` (string): one plain sentence. Optional `note2`.
- **`CONTRACTS3`**: one object per team, in display order:
  `{"team", "used", "cap", "note", "rows", "fix"}`.
  - `used` / `cap` (number or `null`): tokens used and the team's cap (12, +1 per title).
  - `note` (string): where the sheet came from, e.g. `"posted Nov 27"`.
  - `fix` (string): the plain-language summary shown under the sheet.
  - `rows`: each row is `[display, gamertag|null, deal, yearsLeft|null, status, why]`:
    - `display`: the name on the posted sheet. `"Gone"` (traded away), `"Cut"` or
      `"Released"` marks a player who left; he stays on the old team's sheet but
      off its roster.
    - `gamertag`: the player's gamertag, or `null` if unknown.
    - `deal`: the terms as text, e.g. `"2 yrs · guaranteed starter · player option"`, `"1 yr · reserve"`, `"Traded"`.
    - `yearsLeft`: `"1 yr"`, `"2 yrs"` … or `null` for players who left.
    - `status`: `"ok"`, `"warn"` or `"bad"`.
    - `why`: one sentence explaining the status (can be `""`).
- **`CONTRACTS4`**: the Season 4 book after the rollover, same shape as `CONTRACTS3`.
- **`CAPT3`**: `{"Team EJ": "wristfroze5379", ...}`, team → captain gamertag.

The Season 3 roster the site and bot use is `CAPT3` plus every `CONTRACTS3` row with a
gamertag whose display isn't `Gone` / `Cut` / `Released`.

Layout: one transaction or contract row per line. `python3 scripts/format_moves.py`
rewrites the file in that layout (`--check` only verifies it); PactBot writes the same layout.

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

## Closing an era

Hall of Fame classes are eras, not one permanent list. The config is the
hand-edited file `web/src/lib/eras.ts`. Pact 1 covers Seasons 1–3, and any
later seasons you add to that era, until the league redrafts. While `closed`
is false, the players on track are a live race (“On track for the Pact 1 Hall of Fame”).
They are not inducted.

The floor is 21 for Seasons 1–3. It goes up by 10 when each new season starts:
31 in Season 4, 41 in Season 5, and so on. Those three numbers are `HOF_FLOOR`
in `web/src/lib/eras.ts` (`base` 21, `step` 10, `climbAt` `s4`). The floor
follows how many seasons the league has, not which era you are viewing, so it
keeps climbing in Pact 2 unless you change that constant. A player needs a
Legacy score at or above the floor, and the class still caps at 10. If more
than 10 clear the floor, the top 10 make it: higher total, then individual
points (total minus titles), then career Game Score. If fewer clear it, fewer
are on track. The page shows this season’s floor and the next season’s floor.

When the league closes the era:

1. Open the Legacy page and copy the gamertags on track, in that order. There are at most 10, and fewer if some miss the floor. The page shows the floor, next season’s floor, the line to beat, and how far 11th and 12th are from that line.
2. In `web/src/lib/eras.ts`, set that era’s `closed` to `true` and set `inducted` to those 10 gamertags, in the same order.
3. Leave `inducted` filled in. If `closed` is true and `inducted` is missing or empty, the site recomputes the top 10, and a later box-score correction can change the class.
4. Start the next era by adding another object, for example `{ id: 'pact2', name: 'Pact 2', seasons: ['s4'], closed: false }`. Pact 2’s Legacy score starts at zero and counts only the seasons listed there. Awards, records, milestones, playoff runs, and Game Score ranks from Pact 1 do not carry over. The Pact 1 class stays on the Legacy page and as a badge on those player pages.
5. A new season key is a code change, not a generated file. Add it to `SeasonKey` and `SEASONS` in `web/src/types.ts`, load `s4.json` in `web/src/data/load.ts`, add `games_s4.json` plus a `compute2.py s4` path, and list that key on the era. Do not put a season in `eras.ts` until the app can load it.

## Season 4

Season 4 is wired in but empty until games are recorded.

**Files.** `games_s4.json` (committed, starts as `[]`) holds Season 4 box scores. `python3 compute2.py s4` writes `data_s4.json` (gitignored), and `scripts/stage-data.mjs` copies it to `web/public/data/s4.json`. `season_meta.json` has an `s4` block (playoff ids, labels, series, crews, matchup rules), empty for now. A missing games file or meta block is treated as an empty season, and an empty season no longer crashes `compute2.py`. Until Season 4 has a real sample, its PIE+ / DRtg+ slot averages borrow every earlier season's games.

**Default season on the site.** The site shows the newest season that has at least one game. While `games_s4.json` is empty, Season 3 stays the default and Season 4 is reachable with the S4 button or `#s4-...` links. The first Season 4 game switches the default to Season 4. Unprefixed links (`#home`) always mean the current season.

**Qualification and season labels in `league.json`.** `qualify_games.regular` and each season's
`status` follow the newest season that has games, the same rule as the site's default view. During the
offseason, with `recording_season` set to 4 and no Season 4 games yet, that is Season 3.
`current_season` is that same season (the newest with games), and `recording_season` is published
as its own key: the season new games are written to. PactBot from bot PR #16 writes to
`games_s<recording_season>.json` (falling back to `current_season` if the key is missing) and shows
`current_season`. Older PactBot writes to `games_s<current_season>.json`, so deploy bot PR #16 before
merging this.

**Where new games get recorded (PactBot).** PactBot writes new games to `games_s<current_season>.json`, and `current_season` in `league.json` comes from `export_bot.py`. It is `season_meta.json`'s top-level `recording_season` if set, otherwise `"3"`. It never goes backwards: if a later season already has games, that season is current.

When Season 4 starts, an admin adds `"recording_season": "4"` at the top level of `season_meta.json` (next to `"s1"`, not inside a season). Do this after the Season 3 final is over and before the first Season 4 game. Otherwise PactBot keeps adding games to `games_s3.json`. `games_s4.json` must exist, because the bot reads it before it writes. Earlier seasons numbered ids 1xx / 2xx / 3xx, so Season 4 ids should start at 401.

**Hall of Fame floor.** The floor counts seasons that have started (seasons with games). It stays 21 while Season 4 is empty and becomes 31 with the first Season 4 game.

**Season 5.** Add `'s5'` to `SeasonKey` and `SEASONS` in `web/src/types.ts`, add `s5` to the `SRC`/`OUT` maps in `compute2.py`, add `s5` to the list of seasons `scripts/stage-data.mjs` computes and map `data_s5.json` there, commit `games_s5.json` as `[]`, and add `data_s5.json` to `.gitignore`. `export_bot.py` picks up later seasons on its own.

## Offseason projection (Season 3 → Season 4)

`offseason.py` reads `league_moves.json` (contracts, captains, transactions) plus the Season 3 box
scores and writes a **projection** of the offseason. It never edits `league_moves.json`.

- `scripts/stage-data.mjs` runs it and writes `web/public/data/offseason.json`, which the
  **League → Offseason** page (`#league-offseason`) shows.
- `export_bot.py` adds the same result to `league.json` as a new top-level `offseason` key
  (`teams`, `expiring`, `free_agents`, `free_agent_count`), so PactBot can answer who is a free agent.
  No existing key changes. If the projection fails, the key is left out and the export still builds.

What it works out, using the written contract rules:

- **Expiring after S3**: active contract rows with 1 year left. Reserve deals are marked, since a
  reserve goes to free agency and can't be re-signed. An open team or player option on a 1-year deal
  is marked with who holds it. A player with an open team option can also be re-signed.
- **Re-sign limit (Jon, Dec 17)**: in the offseason a team can re-sign any number of its expiring
  players. The one re-sign limit applies only during the regular season and the playoffs. The
  extension limit is unchanged at 1. `resign_slots` is `null` (no limit), and `offseason_resigns`
  lists the team's re-signs dated Dec 17 (end of the S3 Finals) or later.
  A 1-year deal whose option is marked exercised or opted in (M50, Mr_Henry504, EmanDaGawd2140)
  is treated as expiring but marked "needs admin confirmation".
- **Carries into S4**: every other active row, with years left minus one. Rows with no years posted
  (terms pending) carry as unknown, and that team's projected tokens are marked incomplete.
- **Projected S4 tokens**: the sum of S4 years left for players carried over. Captains don't count,
  and option years cost nothing. Tokens spent on released or waived players come back for S4, so
  departed rows are not counted. The S4 cap is the posted cap, except the S3 champion (Team Algorithm)
  gets a 13th token (`s4_cap`). Roster size is 4 to 8 players, not counting the captain or retired
  players; `roster_now` counts the S3 sheet without the captain. The reserve minimum (at least 1) is
  not enforced, so there is no warning for it.
- **Free agents**: expiring players (projected), players released/cut/waived who haven't signed
  anywhere since (available now). Season 3 box-score players on no contract sheet are listed as
  unclear until the admins say whether they count as free agents.

Rows with no gamertag are matched to box-score players through `knowledge/aliases.json`, or through
the sheet's own "probably"/"assuming" notes (Blazers → vNard0_, Double RR → Rayskii914). Those
matches are marked unclear.

`web/src/lib/offseason.ts` is a TypeScript port of the same rules, used only by the tests;
`web/src/lib/offseason.test.ts` checks that the staged JSON matches it. `tests/test_offseason.py`
tests the Python.

**Doing the real rollover.** Nothing is decremented yet. When an admin says go, the rollover should be
one reviewed commit (a script such as `python3 offseason.py --rollover`, or a PactBot admin action):
copy `CONTRACTS3` to a new `CONTRACTS4` key in `league_moves.json` (a new key, so the format stays
backward compatible), drop the finished year from each row, move expiring and reserve players to free
agency, apply the re-signings, extensions and option decisions that were posted, and recompute tokens.
The site and bot would then read `CONTRACTS4` once Season 4 starts. Keep `CONTRACTS3` as the Season 3
record.

**Season 4 rollover (done Dec 17, 2026).** Jon said to subtract one year now, except the playoff re-signs,
which are fresh. `python3 scripts/rollover_s4.py` writes `CONTRACTS4` from `CONTRACTS3` (and
`--check` verifies it). `CONTRACTS3` is unchanged.

- Every active contract loses one year. A 1-year deal becomes `0 yrs` and stays on the sheet as expiring,
  so the re-sign / free agency step can still act on it. A reserve at 0 yrs goes to free agency.
- Fresh, full length kept: omgimsobricked (EJ), bruisercarter (Cut), ImBugzBunnyy (Tone). Jon confirmed on Dec 17 that all three became
  official on Dec 17. Also the playoff extensions GGucci187 (Dec 16, 2 yrs) and B Evans 4
  (Dec 14, length not posted). The fresh list is `FRESH` in the script.
- A 1-year deal with an open team option (Rayskii914, Bljr4) becomes the option year: `1 yr`, marked
  "option year", 0 tokens. M50, Mr_Henry504 and EmanDaGawd2140 go to 0 yrs and stay "needs admin confirmation".
- `used` on `CONTRACTS4` is the S4 token count. It is `null` when a carried row has no posted length.
  Team Algorithm's S4 cap is 13.
- The S4 contracts page (`#s4-league-contracts`) shows `CONTRACTS4`. `league.json` `contracts` becomes
  `CONTRACTS4`, and the Season 3 book is published as `contracts_s3`. The offseason page reads `CONTRACTS4`
  when it exists, so it no longer subtracts a year a second time.

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main`:

1. Compute all four seasons (s1 to s4).
2. Extract template constants and write `league.json`.
3. Build the React app.
4. Publish `web/dist` plus `league.json` and `knowledge/league_notes.md`.

`tpl.html` stays in the repo so `extract.js` can keep feeding the bot. It is
no longer what GitHub Pages serves as the homepage. The old `build.py` one-file
page can still be generated locally if you need to compare, but the workflow
does not deploy it.
