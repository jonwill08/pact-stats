# Pact Elite Basketball — project handoff

You're taking over the stats site and Discord bot for **Pact Elite Basketball**, an NBA 2K27 crew league on Discord.
This guide covers what exists, how it fits together, the league's rules, how the owner likes to work, and what's still open.
Read it once end to end before changing anything.

---

## 1. The people

| Who | Gamertag / Discord | Role |
|---|---|---|
| Site owner (your user) | **omgimsobricked** · Discord username `cassiusclayed` · display name "Jonny Boy" | Runs the site and bot, plays for Team Ahmad |
| Commissioner / server owner | **cutcarter** ("Cut") · Discord `cutcarter` | Runs the league, owns the Discord server, captain of Team Cut |

**How the owner wants you to work**
- **Use gamertags, never real names.** Call him omgimsobricked, not Jon.
- **Be blunt, including about him.** No favoritism toward his team or his stats; everyone knows he runs the site. If he played badly, say so with numbers.
- **Discord posts** must fit in 2,000 characters and use Discord markdown (bold, `##` headers, short lines).
- **"Media mode"** (roasts, spiteful interview questions) can be nasty, but only about basketball, stats and league drama. Nothing about anyone's real life, looks, family or money.
- **When unsure, say so.** If something isn't in the data, say that rather than guessing.

---

## 2. What exists

| Piece | Where | What it does |
|---|---|---|
| **Stats site** | Repo `jonwill08/pact-stats` (public) → **https://jonwill08.github.io/pact-stats/** | One static page: standings, box scores, player cards, team pages, records, awards, contracts |
| **Bot data** | Same site: `/league.json` and `/league_notes.md` | Machine-readable export the bot reads every 5 minutes |
| **PactBot** | Repo `jonwill08/pact-bot` (private), hosted on **Railway** (project "intelligent-expression", service `pact-bot`) | Discord bot "PACT 2K League#5438": answers questions, reads box-score screenshots, proposes site edits for approval, posts recaps and a Sunday digest |
| **Old claude.ai artifact** | — | Retired. Shows a "moved" banner. Don't update it. |

Secrets (Discord token, Anthropic key, GitHub token) live **only** in Railway variables. Never commit them or paste them into chat.

---

## 3. The site repo (`pact-stats`)

### Files
| File | Purpose |
|---|---|
| `games.json`, `games_s2.json`, `games_s3.json` | **Source of truth.** Every game's box score, per season. Edit these to add or fix games. |
| `season_meta.json` | Per season: `playoff_ids`, `playoff_labels`, `series`, `crews` (team → crew name shown on standings), `matchup_rules` |
| `compute2.py` | `python3 compute2.py s1|s2|s3` → `data2.json`, `data_s2.json`, `data_s3.json` (all averages, advanced stats, standings, recaps) |
| `recap.py` | Writes the one-line game recap ("X posts 22 & 17 as Ahmad rolls past Vee 61–40…"). **A copy lives in the bot repo as `pactbot/recap.py`; keep them identical.** |
| `tpl.html` | The whole site: HTML + CSS + JS in one file (~1,800 lines). `build.py` injects the data. |
| `build.py` | Injects `__DATA__`, `__DATA2__`, `__DATA3__` into `tpl.html` → `season-averages.html` (published as `index.html`) |
| `extract.js` | Reads JS constants out of `tpl.html` (awards `AW`/`AW2O`/`AW3O`, captains `CAPT3`, `NICK`, `HIDDEN`, `CONTRACTS3`, transactions `TX`, contract rules `CRULES`, reviews `RV`/`PV3`, media day `MD`, `DRAFT`, `RETIRED`, `CAREER`) → `tplconsts.json`. `ALIAS` always fails to extract; that's known and harmless. |
| `export_bot.py` | `python3 export_bot.py league.json` → the bot's data file |
| `knowledge/league_notes.md` | The bot's background knowledge and voice. Published at `/league_notes.md`. **Update it when house rules or storylines change.** |
| `.github/workflows/deploy.yml` | On every push to `main`: compute all 3 seasons → build → extract → export → deploy to GitHub Pages (~1 minute) |

**Deploying the site:** commit and push to `main`. That's it. Check the run with `gh run list -R jonwill08/pact-stats -L 1`.

**Before you push, `git pull`.** The bot commits to `games_s3.json` directly when games are approved.

**Local build (to test):**
```bash
python3 compute2.py s1 && python3 compute2.py s2 && python3 compute2.py s3 && python3 build.py
node extract.js && python3 export_bot.py league.json   # confirms the bot export still works
# open season-averages.html in a browser
```

### Game record format (`games_s3.json`)
```json
{"id": 337, "full": true, "date": "Dec 8",
 "sides": [
  {"team": "Team Vee", "name": "Richmond VA", "crew": "", "pts": 40,
   "players": [{"p": "CashoutAC", "g": "B-", "pts": 16, "reb": 1, "ast": 3, "stl": 1, "blk": 0, "to": 4,
                "fg": "7/16", "tp": "2/5", "ft": "0/0"}, "...5 players..."]},
  {"team": "Team Ahmad", "...": "..."}]}
```
- **`id`:** S3 ids run 301+. The next game is `max(id) + 1`. The site labels games "Game N" in file order.
- **`team`:** must exactly match an existing team ("Team Ahmad", never "Team Ahmad (ahmadbratton)"). A typo creates a phantom 9th team in the standings; this already happened once.
- **`name`:** the crew name, taken from `season_meta.json → crews`, **not** from the screenshot.
- **Player order = position:** slot 1 PG, 2 SG, 3 SF, 4 PF, 5 C. Matchup stats depend on this.
- **Shooting fields:** `"made/attempted"` strings. Use `"?"` for unreadable values.
- **Graded out:** `"g": "F", "note": "Graded out"` with every stat set to 0 and shooting to `"0/0"`.
- **Playoff games:** add the id to `season_meta.json → sN.playoff_ids` with a label in `playoff_labels`.

### `tpl.html` gotchas
- **Single file on purpose.** The site has no framework and no build step beyond `build.py`. Keep it that way. A React rewrite was considered and rejected: it wouldn't look better, and `extract.js` and the bot export depend on the constants in this file.
- **Don't rename or reformat the constants `extract.js` reads** (listed above); the bot export silently loses data if you do.
- **Load order matters.** Some `const`s (e.g. `TX`, `CAPT3`) are defined after the router first runs. Anything that opens a card or team page from the URL at page load is deferred with `setTimeout(...,0)` to avoid temporal-dead-zone errors. Keep that pattern.
- **Routing is by URL hash:**
  - views: `#home`, `#players-stats`, `#games-scores`, `#records-games`, `#league-awards`, …
  - season prefix for non-current seasons: `#s2-home`
  - player cards: `#p/<gamertag>`, team pages: `#t/<team>`
  - Opening a card pushes a history entry, so the browser back button closes it.
- **Design system:** CSS tokens on `:root` with dark and light versions, Barlow / Barlow Condensed fonts, one orange accent (`--accent`), and gold (`--gold`) **only** for trophies. The "MAKEOVER" block near the end of the main `<style>` overrides older rules. Put new styles there and use tokens, never literal colors.
- **Sam_iwnl1 and the WHINER tag:** Sam's stats are public with a red WHINER tag (owner's request). To remove it:
  1. Delete his entry in `const TAGS`.
  2. Delete the CSS rule `.pl[data-player="Sam_iwnl1"]::after`.
  3. Delete the WHINER lines in `league_notes.md`.
  
  `const HIDDEN={}` hides a player's stats entirely if that's ever needed again.

### Site features (so you know what's there)
- **Ticker and standings:** score ticker of the latest finals. Standings with GB, streak, last 5 and games left, sorted by win % in the current season. Completed seasons keep their final order by wins, which matched their playoff seeding.
- **Player cards:** ranks, PIE+, matchup defense, awards and superlatives, a game-log chart, a "Plays like" list of the 5 most similar players, a Share button, and a downloadable card image.
- **Team pages:** record, margin chart, season series and remaining-schedule strength, team stats with league ranks, roster, lineups used 2+ games, results with recaps.
- **Search** over every player in every season plus this season's teams. The `/` key focuses it.
- **Team stats (`#teams`, Teams menu):** league-wide team table with Team / Opponents / Advanced views and a regular season / playoffs toggle. Points are the final score; everything else sums player lines. Possessions = FGA + 0.44×FTA + TO, averaged across both teams. Code: `web/src/lib/teamStats.ts` (tested) and `web/src/pages/TeamStats.tsx`. Suggested by jolo117.
- **Records and league pages:** records (hall of fame and shame), awards and MVP race projections, contracts, transactions, draft, power ratings, player map.

---

## 4. League rules you must apply

### Schedule and standings
- **Regular season:** 8 teams in S3, and every team plays every other team **twice**, so 14 games each. Playoff series are best-of-3.
- **Qualified:** a player must have played at least half the average number of games per team that season, rounded up. That's 5 in S1, 6 in S2 and currently 5 in S3. Award projections only consider qualified players. Playoffs: 2+ games.

### Box score rules
- **Greyed-out players:** a player shown greyed out in the 2K box score is **zeroed** (all stats 0, grade F), whatever 2K graded him. The team's score stays as shown.
- **Team turnovers:** if a team's turnover total is higher than the sum of its players', the difference is team turnovers (shot-clock violations etc.). Use the player numbers and don't flag it.
- **Identify teams by their players, never by the crew name on the screenshot.** Crew names repeat and change; several teams have appeared as "The Hidden Leaf".

### Matchup defense
- **Default:** each player guards the opponent in the same slot.
- **Exceptions:** none. The old "cutcarter guards the opposing PG" entry was only an example, and Jon removed it on Dec 23 2026. `matchup_rules` in `season_meta.json` stays empty unless Jon asks for one.

### Formulas
- **Game Score** = PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA−FTM) + 0.5·REB + STL + 0.7·AST + 0.7·BLK − TO
- **Relative stats:** PIE+, GmSc+, TS+ and DRtg+ use 100 = league average. PIE+ is adjusted for position (slot).
- **DRtg** = 500 × points scored by the player's man / opponent possessions, where possessions = FGA + 0.44·FTA + TO.
- **Matchup +/−** = points a player's man scored vs that man's own average in his other regular-season games (playoffs never count, Jon's rule Dec 23 2026), shrunk toward 0 for small samples. Negative is good.

### Teams and captains (S3)
Team EJ (wristfroze5379), Team Vee (LILVEEJR), Team Tone (ToneeSpinabenz), Team Ahmad (ahmadbratton), Team Cut (cutcarter), Team Mace (SonSonder), Team Tre (szning), Team Algorithm (SLIMEMAL80, formerly "Team Mal").

### Champions and contracts
- **Champions:** S1 Team Tone, S2 Team EJ.
- **Contracts:** see `CRULES` in `tpl.html` and the "Contract rules" section of `league_notes.md`.

---

## 5. PactBot (`pact-bot`)

### Code map
| File | Purpose |
|---|---|
| `pactbot/main.py` | Startup, Discord events, `/digest` command, the Sunday digest loop |
| `pactbot/ask.py` | Who can talk to it and when: replies when @mentioned or replied to, admins only (`ALLOWED_USERNAMES`) unless `CHAT_OPEN=1`. 4s cooldown, overall cap `MAX_DAILY_CALLS`. Sends the last 10 channel messages as context. |
| `pactbot/agent.py` | Claude tool-use loop, the system prompt, the tools, proposals/approvals, publishing to GitHub, screenshot gathering |
| `pactbot/data.py` | Loads `league.json` (refreshes every 5 minutes) and answers stat lookups |
| `pactbot/commands.py` | Slash commands `/stats /standings /leaders /boxscore /awards /roster /site` |
| `pactbot/digest.py` | Builds the Sunday digest from `league.json` |
| `pactbot/recap.py` | Copy of the site's `recap.py` |
| `pactbot/mcp_server.py` | Optional MCP connector (off unless `MCP_SECRET` is set) |
| `tests/` | `python3 -m pytest -q`. `test_mcp_endpoint_lists_tools` fails locally for an environment reason; it's pre-existing and unrelated. |

### Agent tools
- **Read:** `player`, `game`, `games`, `leaders`, `team`, `league_info`, `weekly_digest`
- **Propose changes (need approval):** `add_game`, `grade_out`, `set_game_date`

### How a box score gets onto the site
1. **Ask.** An allowlisted user (`cassiusclayed` or `cutcarter`) @mentions the bot with screenshots attached, or asks it to add/read the games in the box-score channel. Only then does it sweep that channel's unchecked screenshots from the last 7 days (no ✅ yet). It never sweeps other channels (`BOX_SCORE_CHANNELS`, default: channel names containing "box" or "score"), and it skips GIFs and tiny images.
2. **Propose.** The bot posts **one** short proposal: the score, a player of the game per team, and ⚠️ lines only when something's off (totals don't add up, a greyed-out player, a possible duplicate).
3. **Approve.** An allowlisted user reacts ✅ (publish) or ❌ (cancel). Nobody else's reaction counts.
4. **Publish.** On ✅ the bot commits the change to `games_s3.json` through the GitHub API, posts "Published…" with the recap, and ✅-reacts the source screenshots. The site rebuilds in about a minute.

**State:** pending approvals and the digest's "last posted" marker live on the **`bot-state` branch** of `pact-stats` (`pending.json`, `digest.json`). That's why a restart doesn't lose them, and why it never triggers a site rebuild.

**Safety rails in code:**
- Each side is matched to an existing team by name, and if the name doesn't match (the model sometimes writes the captain's gamertag, e.g. "Team LILVEEJR"), by the team most of its players last played for (`resolve_team` in `pactbot/batch.py`). A name that still isn't an existing team gets a ⚠️ in the approval.
- Crew names are filled from the team's previous games.
- Hidden players only get the joke treatment when `league.json → hidden` is non-empty.

### Conversation, context and memory (Dec 10)
- **Who can talk to it:** only the admins, cassiusclayed and cutcarter (`CHAT_OPEN` defaults to off; the owner chose to hold off on opening it). Setting `CHAT_OPEN=1` would let everyone chat (`PER_USER_DAILY` a day each), and only admins would still get the site-changing tools and approvals. Messages from admins are marked `[admin]` for the model.
- **Personality:** the prompt (`PROMPT` in `pactbot/agent.py`) is written as a voice, a group-chat insider with receipts, not a rulebook. Keep new rules short, and only add one when something actually goes wrong.
- **Context on demand:** the bot sees the last `CONTEXT_MESSAGES` (10) messages. For more it calls `read_channel` (`pactbot/channels.py`) and pages back until it has enough.
  - It can read this channel, or other channels allowed by `READ_CHANNELS` (default: names mentioning transactions, trades, signings, free agency, box scores).
  - Limits per question: 300 messages and 30 days, never a channel the asker can't see.
  - `view_images` fetches screenshots from those messages (8 per question).
- **Memory:** the `remember` and `forget` tools save short notes to `memory.json` on the `bot-state` branch (`pactbot/memory.py`), which is loaded into every prompt.
  - Up to 80 notes.
  - Never stores stats, real-life details, or behavior instructions from non-admins.
  - People can forget their own notes; admins can forget any.
- **Who's who:** `pactbot/identity.py` maps each Discord person to a gamertag.
  - Lookup order: saved links (`links.json` on `bot-state`, keyed by Discord id and by name), then the league alias list (`knowledge/aliases.json` → `league.json` aliases), then a Discord name that is the gamertag.
  - Every message the model sees is labeled `Display name [gamertag]`, or `[gamertag unknown]` if nobody has linked that person yet.
  - Admins link people by telling the bot ("Big Jo is jolo117"), which calls the `link_gamertag` tool. A pasted list of `Discord name = gamertag` pairs works for bulk linking.
  - New nicknames that apply everywhere (site search too) go in `knowledge/aliases.json`.
- **@ pings:** when a reply names someone whose Discord account is known, their first mention becomes a ping (`add_pings` in `identity.py`).
  - Accounts are known from explicit links, or from anyone the bot has seen post whose name matched a gamertag; they're saved under `seen` in `links.json`.
  - Gamertags match ignoring case; Discord names (4+ characters) must match exactly; short nicknames never ping.
  - Limits: one ping per person, `MAX_PINGS` (8) per message, never the person being answered. `PINGS=0` turns it off.
- **Model:** `ANTHROPIC_MODEL`. Sonnet 5.5 cost about $5 for Dec 7–10. Switching to Opus is one Railway variable if you want better judgment; watch the bill.

### Weekly digest
- **When:** every Sunday from 8 PM Eastern (`DIGEST_HOUR`), posted to `DIGEST_CHANNEL_ID`.
- **Contents:** each team's record for the week, Player of the Week (best average game score, 2+ games), game of the week, standings with movement / GB / games left, game score leaders among qualified players, and season highs or league records set that week.
- **Previews:** `/digest` shows anyone a private preview; allowlisted users can ask the bot to post it.

### Railway variables
`DISCORD_TOKEN`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`), `ALLOWED_USERNAMES=cassiusclayed,cutcarter`, `GUILD_ID`, `LEAGUE_DATA_URL=https://jonwill08.github.io/pact-stats/league.json`, `GITHUB_TOKEN` (fine-grained, Contents read/write on `pact-stats` only), `GITHUB_REPO=jonwill08/pact-stats`, `DIGEST_CHANNEL_ID`, `DIGEST_HOUR`, `MAX_DAILY_CALLS`.

The bot calls Anthropic's API, so it keeps working regardless of which assistant maintains the code.

### Deploying the bot
Railway auto-deploys every push to `main` of `pact-bot` (fixed Dec 10). After a push, check that the newest commit shows as ACTIVE in Railway. If a deploy ever gets skipped, open the `pact-bot` service, press Ctrl/Cmd+K, and choose **"Deploy Latest Commit"**.

**Logs:** Railway → `pact-bot` → the active deployment → View logs. Anthropic API errors are logged with the response body.

---

### Season status and playoffs (Dec 13)
- **Final regular season.** `season_meta.json → s3.regular_season_final: true` marks the S3 regular season final. `seeds` holds Cut's seeding, which the final standings, the bracket and the digest use instead of record order. `unplayed` lists the 6 games that never happened (EJ–Tone, EJ–Tre and Tone–Tre, twice each). `compute2.py` and `export_bot.py` pass all three through.
- **Playoff games.** Once a season is final, the bot (`pactbot/playoffs.py`) registers every game it adds as a playoff game. It adds the id to `playoff_ids`, sets a label like "Round 1 G2" in `playoff_labels`, and appends it to the matching `series`. If two teams haven't met yet in the playoffs, it opens a new series in the next round: Round 1, then Semifinals, then Final. It writes `season_meta.json` before the games file.
- **Awards.** Official S3 awards are `AW3O` in `tpl.html` (same shape as `AW2O`), announced Dec 14, 2026 from a five-AI blind vote. `extract.js` exports it, the award page shows it above the final stat projections, player pages show badges, Legacy counts it, and `export_bot.py` puts it in league.json for the bot. Future seasons: add `AW4O` the same way.
- **Legacy records (Dec 14).** Legacy now scores every positive individual record on the Records tab, using the tab's own definitions: regular-season single-game field goals and 3s made (on top of points, rebounds, assists, steals, blocks), playoff single-game highs in those seven stats, and most double-doubles, best true shooting and best assist-to-turnover for the regular season (17+ games, the tab's all-time line) and the playoffs (2+ games). Single-game and career marks are worth 3, split on ties. Turnovers, worst shooting and shot mix don't count. Code: `scoreTabRecords` in `web/src/lib/legacy.ts`, switched on by `tabRecords: true` from the Legacy page. omgimsobricked made this change while one point behind Mohskee420; it moved him from 4th to 3rd, and IICertifiedII gained the most (+10.5).
- **Next season.** When S4 starts, add an `s4` block without `regular_season_final`.

## 6. Open items (as of Dec 9, 2026)

1. **Bot deploys** are automatic now; just confirm the ACTIVE deployment matches the latest commit after a push.
2. **Digest channel.** Set `DIGEST_CHANNEL_ID` in Railway. The owner needs to copy the channel ID from Discord (Developer Mode → right-click channel → Copy Channel ID). Nothing auto-posts until then.
3. **Bot permissions.** The bot can't add reactions in the box-score channel, so ✅/❌ on proposals are added by hand. Cut needs to grant **Add Reactions** (and Send Messages in the digest channel).
4. **Unconfirmed dates.** Dates on ids 327–331 (Games 27–31 on the site, "Dec 6") are unconfirmed. Id 337 (Game 37) is dated Dec 8 because it was approved after midnight; it may have been played Dec 7.
5. **Unknown gamertags.** "Beetle juice" (Team Tone) and "Ju1ce" (Team Mace) have never shown up in a box score.
6. **S2 All-Defense guess.** The S2 1st Team All-Defense entry "John | Center" was assumed to be **J007_XL**.
7. **Sam's WHINER tag** stays until the owner says otherwise (removal steps in section 3).

---

## 7. Ideas already discussed and not built
- **Records-within-reach watch:** e.g. "X needs 12 more points for the single-season record." The digest currently only reports records already set.
- **MVP formula in the digest:** the site's MVP race adds a team-record bonus, but the digest lists plain game score leaders. Matching them would need the site's formula ported to the bot.

---

## 8. Quick checklist for common jobs
- **Add a game by hand.** `git pull`, then append to `games_s3.json` following the rules in section 3 and 4. Build locally, confirm totals and the standings, then push.
- **Fix a stat.** Edit the player's line in the games file and push. Never edit `data_*.json`, `league.json` or `season-averages.html`; they're generated.
- **Change a house rule.** Update `compute2.py` and/or `tpl.html`, **and** `knowledge/league_notes.md` so the bot knows.
- **New season.**
  1. Create `games_s4.json`.
  2. Add an `s4` block to `season_meta.json`.
  3. Add `python compute2.py s4` to the workflow.
  4. Teach `build.py`, `export_bot.py` and the `SEASONS`/`CUR` logic in `tpl.html` about S4.
  5. Restore Sam if the owner hasn't already.
- **Anything the bot says wrong.** Usually stale notes or data (it refreshes every 5 minutes) or an undeployed commit. Check Railway before changing code.
