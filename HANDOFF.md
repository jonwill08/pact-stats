# Pact Elite Basketball: project handoff

Pact Elite Basketball is an eight-team NBA 2K27 crew league run through Discord. This guide covers how the stats site
and the Discord bot fit together and the rules that are easy to get wrong. Last checked against the code on December 24, 2026.

For more detail, read the `README.md` in this repo and the one in `pact-bot`. If a document and the code disagree, trust the code
and fix the document. In the bot's README, "local only" and "do not apply to production" describe the day each feature was
written, not what is live now. Ask Jon what is live.

## 1. People and tone

| Who | Gamertag / Discord | Role |
|---|---|---|
| Jon, the site owner | **omgimsobricked** · Discord `cassiusclayed`, "Jonny Boy" | Runs the site and bot, plays in the league |
| Commissioner | **cutcarter** ("Cut") | Runs the league and the Discord server, captain of Team Cut |

- **Use gamertags, never real names,** in anything players see: the site, Discord posts and articles.
- **Be blunt, including about omgimsobricked.** Everyone knows he runs the site, so his team and stats get no favoritism.
- **Roasts** can be nasty, but only about basketball, stats and league drama. Nothing about anyone's real life, looks, family or money.
- **If it isn't in the data, say so.** Don't guess.
- **Discord posts** must fit in 2,000 characters.
- **Most people open the site on a phone** from a Discord link.

## 2. What exists

| Piece | Where |
|---|---|
| Stats site | Public repo `jonwill08/pact-stats`, published to <https://jonwill08.github.io/pact-stats/> |
| PactBot | Public repo `jonwill08/pact-bot`, Python, hosted on Railway |
| Private bot data and Season 4 league data | Supabase (Postgres) |

Both repos are public. Keys, tokens and database addresses live only in Railway. Never put them in a commit, an issue or a chat.
The Supabase address and publishable key in `deploy.yml` are meant to be public.

**How data moves**

- **Games:** an admin approves a box score in Discord, and the bot commits it to `games_s<season>.json` here. That push rebuilds the site.
- **Season 4 rosters, contracts and moves:** the site reads the published snapshot from Supabase while the repo variable
  `VITE_PACT_LIVE` is `1`. `league_moves.json` holds the same kind of data in this repo and feeds `league.json`. Which one an
  approved move is written to depends on `PACT_DATABASE_MOVES` in Railway, so check that before changing either by hand.
- **Bot answers:** the bot reads `league.json` and `league_notes.md` from the live site every few minutes.
- **Bot memory:** pending approvals, notes, gamertag links and similar records are in private Supabase tables, not in GitHub.

## 3. The site

The site is a Vite, React and TypeScript app in `web/`. Python scripts work out the numbers first.

| File | Purpose |
|---|---|
| `games.json`, `games_s2.json`, `games_s3.json`, `games_s4.json` | Every box score. The source of truth for stats. |
| `season_meta.json` | Season being recorded, playoff games, series, seeds and crew names |
| `league_moves.json` | Transactions, contract sheets, captains and free agents |
| `compute2.py` | Turns box scores into averages, advanced stats and standings |
| `tpl.html` | The old one-page site. No longer published, but awards, the rules text and other constants are still read from it. |
| `extract.js` | Copies those constants out of `tpl.html` and `league_moves.json` |
| `export_bot.py` | Writes `league.json` for the bot |
| `offseason.py` | Works out expiring deals and free agents for the bot |
| `recap.py` | One-line game recaps. `pactbot/recap.py` is a copy: keep them identical. |
| `knowledge/league_notes.md` | The bot's background knowledge. Update it when a rule or storyline changes. |
| `knowledge/aliases.json` | Nicknames matched to gamertags |

- **Don't rename or reformat the constants** that `extract.js` reads from `tpl.html`. The bot's data loses them without an error.
  `ALIAS` always fails to extract, which is known and harmless.
- **Never edit generated files:** `data2.json`, `data_s*.json`, `tplconsts.json`, `league.json` or anything in `web/public/data/`.
- **Links use the part after `#`,** like `#home`, `#s2-home`, `#p/<gamertag>` and `#t/<team>`. Old links have to keep working (`web/src/lib/hash.ts`).
- **The look:** colors come from the light and dark tokens in `web/src/index.css`, and fonts are Barlow and Barlow Condensed. Use the
  tokens, not literal colors.
- **The default season** is the newest one with a game. Season 3 shows until the first Season 4 game is recorded.

Local setup and build steps are in `README.md`.

### Checks and publishing

- Every pull request into `main` runs **Site tests** and **Site builds** (`.github/workflows/checks.yml`). They show pass or fail and
  don't block a merge yet.
- Every push to `main` publishes the site (`deploy.yml`), whether or not tests pass.
- The bot also pushes to `main`, so pull before you start. A failed test must never hold up an approved game, signing or trade.
- Jon merges pull requests.

### Box score format

```json
{"id": 401, "full": true, "date": "Dec 26",
 "sides": [
  {"team": "Team Vee", "name": "Richmond VA", "crew": "", "pts": 40,
   "players": [{"p": "CashoutAC", "g": "B-", "pts": 16, "reb": 1, "ast": 3, "stl": 1, "blk": 0, "to": 4,
                "fg": "7/16", "tp": "2/5", "ft": "0/0"}]},
  {"team": "Team Ahmad", "...": "..."}]}
```

- **`id`:** Season 4 starts at 401. The next game is the highest id plus 1.
- **`team`:** has to match an existing team exactly. A typo creates a ninth team in the standings.
- **Identify teams by their players,** never by the crew name on the screenshot. Crew names repeat and change.
- **Player order is position:** PG, SG, SF, PF, C. Matchup stats depend on it.
- **Shooting:** `"made/attempted"`, or `"?"` if it can't be read.
- **Graded out** (greyed out in the 2K box score): `"g": "F", "note": "Graded out"`, every stat 0 and shooting `"0/0"`. The team's score stays as shown.
- **Team turnovers:** if the team total is higher than its players' total, the rest are team turnovers. Use the players' numbers.
- **Playoff games:** the id also goes in that season's `playoff_ids` in `season_meta.json`, with a label. The bot does this itself once
  the season has `regular_season_final: true`.

### Stats rules

- **Schedule:** each pair of teams plays twice in the regular season.
- **Qualified:** at least half the average number of games per team that season, rounded up. In the playoffs, 2 or more games.
- **Game Score** = PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA − FTM) + 0.5·REB + STL + 0.7·AST + 0.7·BLK − TO
- **PIE+, GmSc+, TS+ and DRtg+:** 100 is league average. PIE+ is adjusted for position.
- **Matchup defense:** each player guards the opponent in the same slot, with no exceptions.
- **Matchup +/−:** what a player's man scored compared with that man's own average in his other regular-season games. Playoff games
  never count. Negative is good.
- **Legacy:** omgimsobricked added the record-book points while one point behind Mohskee420, and it moved him from 4th to 3rd. Say so if anyone asks.

## 4. League rules

Jon's rulings win over everything else, including the original rules post. The written version is `CRULES` in `tpl.html`, and the short
version the bot reads is in `knowledge/league_notes.md`. The limits the code checks are in `web/src/data/rules.json` here, and in
`pactbot/moves.py` and `pactbot/league_rules.py` in the bot. **A rule change has to reach all of them.**

The code's roster limit of 7 leaves out the captain, so it matches the league's limit of 8 with the captain included. Rule warnings
never block an admin's approval, and nothing counts a team's waives or charges the token for them.

Champions: Season 1 Team Tone, Season 2 Team EJ, Season 3 Team Algorithm.

## 5. PactBot

| Part | Code in `pactbot/` |
|---|---|
| Startup and Discord events | `main.py`, `ask.py` |
| Questions, tools and approvals | `agent.py`, `lookup.py`, `topics.py`, `memory.py` |
| Claude and Grok | `llm.py`, `banter.py` |
| Box scores | `batch.py`, `validate.py`, `numbering.py`, `find_missing.py`, `playoffs.py` |
| Signings, releases and trades | `transactions.py`, `moves.py`, `league_moves_db.py` |
| Game Center and Game Night | `game_center.py`, `game_center_ui.py`, `game_night.py` |
| Articles and player interviews | `editorial.py`, `event_columns.py`, `media.py` |
| Who is who | `identity.py`, `link_requests.py` |
| Private storage | `state.py`, `postgres_state.py`, and `migrations/` for the database tables |

- **Claude does all league work. Grok only tells plain jokes.** If Claude is down, the bot must never fall back to Grok.
- **Only admins can chat with it, propose changes or approve them** (`ALLOWED_USERNAMES`, `ALLOWED_USER_IDS`). Slash commands that aren't
  marked admin are open to everyone.
- **Nothing is saved until an admin reacts ✅.** ❌ cancels.
- **Articles wait for an admin** to publish them.
- **Merging to `main` restarts the bot** through Railway. The bot repo has no automatic checks yet, so run its tests first with
  `python -m pytest -q`.
- **Database changes** need Jon's yes and have to be applied before the bot update that uses them.

Settings are listed in `.env.example` and explained in the bot's `README.md`.

## 6. Common jobs

- **Fix a stat or a game:** edit the line in that season's games file and open a pull request.
- **Change a house rule:** see section 4 for every place it has to go.
- **Add season awards:** put them in `tpl.html` in the same shape as `AW3O`. A new constant such as `AW4O` also has to be added to `extract.js`,
  `export_bot.py`, `web/src/data/load.ts` and the code that reads `AW3O`.
- **Start Season 5 or close an era:** follow the steps in `README.md`.
- **Remove the WHINER tag from Sam_iwnl1:** delete his entry in `TAGS` in `tpl.html` and the WHINER lines in `knowledge/league_notes.md`.
  It stays until Jon says otherwise.
- **The bot says something wrong:** check whether its notes or data are out of date, and whether Railway is running the newest commit, before changing code.

## 7. Never confirmed

- Season 3 games 327 to 331 are dated Dec 6, and game 337 is dated Dec 8 but may have been played Dec 7.
- "Beetle juice" and "Ju1ce" have no known gamertag.
- The Season 2 All-Defense entry "John | Center" was assumed to be J007_XL.
