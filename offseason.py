"""Offseason projection from league_moves.json (Season 3 -> Season 4).

Read-only: nothing here rewrites the Season 3 contract book. export_bot.py adds the result to
league.json as "offseason", and scripts/stage-data.mjs writes it to web/public/data/offseason.json
for the site's Offseason page. web/src/lib/offseason.test.ts checks the same rules on the TS port
(web/src/lib/offseason.ts); keep the two in step.

Written contract rules used (tpl.html "Contract rules"):
- Offseason: the season that just ended comes off every contract, and those tokens come back.
- In the offseason a team can re-sign any number of its expiring players (Jon, Dec 17: the one
  re-sign limit is only for the regular season and playoffs) and extend 1 other player. An
  expiring player who isn't re-signed becomes a free agent.
- Re-signs dated from the end of the S3 Finals (Dec 17) on are offseason re-signs and aren't limited.
- A reserve contract sends that player to free agency when it ends; reserves can't be re-signed.
- 1 token = 1 year on one player's contract. Option years and no-trade clauses cost nothing.
  Captains don't count.
"""
import json
import re
import sys

ROLLED_NOTE = ('The Season 4 rollover is applied in league_moves.json CONTRACTS4: one year off every contract, '
               'except playoff re-signs and extensions, which are fresh and keep their full length. CONTRACTS3 stays the Season 3 record. '
               'Players at 0 yrs are expiring. ')
LEFT = ('Gone', 'Released', 'Cut')
# Same player under two names, as the transaction notes say: "Leek 2wavey is back..." (X-iEatBots-X),
# "Mace declines Smooove's team option" (WhySoSmooove).
SAME = {'leek2wavey': 'xieatbotsx', 'smooove': 'whysosmooove'}
# Contract rows with no gamertag that the sheet itself ties to a box-score player ("Probably", "Assuming").
PROBABLE = {'blazers': 'vNard0_', 'doublerr': 'Rayskii914'}
RELEASE_TYPES = ('Released', 'Waived', 'Cut')


def norm(name):
    k = re.sub(r'[^a-z0-9]', '', str(name or '').lower())
    return SAME.get(k, k)


def years_of(term):
    m = re.match(r'\s*(\d+)\s*yrs?\b', str(term or ''))
    return int(m.group(1)) if m else None


def option_of(deal):
    d = str(deal or '').lower()
    kind = 'player' if 'player option' in d else 'team' if 'team option' in d else None
    if not kind:
        return None, None
    used = bool(re.search(r'exercised|opted in|picked up|declined', d))
    return kind, ('used' if used else 'open')


def is_left(row):
    return str(row[0]).startswith(LEFT)


def is_expired(row):
    return 'expired' in str(row[2] or '').lower()


def label(row):
    return row[1] or row[0]


def project(moves, box_players=(), aliases=None, s3_champions=None):
    """moves: parsed league_moves.json. box_players: [(gamertag, team)] from Season 3 box scores.
    aliases: nickname -> gamertag (knowledge/aliases.json)."""
    contracts = moves.get('CONTRACTS3') or []
    captains = moves.get('CAPT3') or {}
    tx = moves.get('TX') or []
    alias = {norm(k): v for k, v in (aliases or {}).items()}

    # Who is on a roster now: captains plus contract rows that didn't leave and didn't expire.
    on_roster = {}   # norm -> (name, team)
    row_by_name = {}  # norm -> [(team, row)]
    for team, cap in captains.items():
        if cap:
            on_roster.setdefault(norm(cap), (cap, team))
    for c in contracts:
        for r in c.get('rows') or []:
            for key in {norm(r[0]), norm(r[1])} - {''}:
                row_by_name.setdefault(key, []).append((c['team'], r))
            if r[1] and not is_left(r) and not is_expired(r):
                on_roster[norm(r[1])] = (r[1], c['team'])
    # Rows without a gamertag: match their display name (or a nickname) to the team's box-score players.
    team_box = {}
    for p, t in box_players:
        team_box.setdefault(t, []).append(p)

    def resolve(team, row):
        if row[1]:
            return row[1], True
        cand = alias.get(norm(row[0]), row[0])
        for p in team_box.get(team, []):
            if norm(p) == norm(cand):
                return p, True
        if norm(row[0]) in PROBABLE:
            return PROBABLE[norm(row[0])], True
        return row[0], False

    teams = []
    expiring_all = []
    s3_champions = set(s3_champions or [])
    matched_box = set()
    # Once the Season 4 rollover is written (CONTRACTS4, scripts/rollover_s4.py), S4 years come from that
    # book instead of being projected as S3 years minus one. Rows line up with CONTRACTS3 by position.
    rolled_book = moves.get('CONTRACTS4') or None
    rolled = bool(rolled_book) and len(rolled_book) == len(contracts)
    c4_by_team = {c['team']: c for c in (rolled_book or [])}
    probable_notes = []
    for c in contracts:
        team = c['team']
        cap = captains.get(team)
        # S3 champion (Team Algorithm) gets a 13th token for S4; earlier champions keep theirs.
        s4_cap = c.get('cap')
        if team in s3_champions and (s4_cap is None or s4_cap < 13):
            s4_cap = 13
        t = dict(team=team, captain=cap, cap=c.get('cap'), s4_cap=s4_cap, posted_used=c.get('used'),
                 expiring=[], options=[], pending_terms=[], carry=[], departed=[],
                 reserve_count=0, flags=[])
        known_carry_tokens = 0
        unknown_carry = 0
        # Current S3 roster, captain excluded (the written rule: roster size does not count the captain).
        active_now = [r for r in c.get('rows') or [] if not is_left(r) and not is_expired(r)]
        t['roster_now'] = len([r for r in active_now if norm(r[1] or r[0]) != norm(cap)])
        t['roster_now_with_captain'] = t['roster_now'] + (1 if cap else 0)
        if t['roster_now'] > 8:
            t['flags'].append('%d players on the S3 sheet, not counting the captain; the maximum roster is 8, not counting the captain.' % t['roster_now'])
        c4rows = (c4_by_team.get(team) or {}).get('rows') or []
        for i, r in enumerate(c.get('rows') or []):
            name, known = resolve(team, r)
            if known:
                matched_box.add(norm(name))
            if not r[1] and norm(r[0]) in PROBABLE:
                probable_notes.append((team, r[0], PROBABLE[norm(r[0])]))
            deal, term = r[2] or '', r[3]
            yrs = years_of(term)
            r4 = c4rows[i] if rolled and i < len(c4rows) else None
            fresh = bool(r4) and str(r4[5] or '').startswith('Fresh for S4')
            reserve = 'reserve' in deal.lower()
            kind, ostate = option_of(deal)
            base = dict(player=name, display=r[0], gamertag_known=known, deal=deal, years_left=term)
            if is_left(r) or is_expired(r):
                t['departed'].append(dict(base, how=r[2]))
                continue
            if reserve:
                t['reserve_count'] += 1
            if kind and ostate == 'open':
                t['options'].append(dict(base, option=kind, holder='player' if kind == 'player' else 'team',
                                         due_after_s3=(yrs == 1), years=yrs))
            if yrs is None:
                t['pending_terms'].append(dict(base, why=(r4[5] if r4 else r[5]) or ''))
                unknown_carry += 1
                t['carry'].append(dict(base, years_s4=None,
                                       note=('fresh (playoff extension), length not posted' if fresh else 'terms not posted')))
                continue
            if r4 is not None:
                y4 = years_of(r4[3])
                opt_year = 'option year' in str(r4[2] or '').lower()
                if opt_year:
                    opt = kind
                    e = dict(base, team=team, reserve=reserve, option=opt, can_resign=not reserve,
                             option_used=None, needs_confirmation=False)
                    t['expiring'].append(e)
                    expiring_all.append(e)
                    t['carry'].append(dict(base, years_s4=1, note='%s option year now, if exercised (option year, 0 tokens)' % opt))
                    continue
                if not y4:
                    e = dict(base, team=team, reserve=reserve, option=None, can_resign=not reserve,
                             option_used=(kind if kind and ostate == 'used' else None),
                             needs_confirmation=bool(kind and ostate == 'used'))
                    t['expiring'].append(e)
                    expiring_all.append(e)
                    continue
                known_carry_tokens += y4
                t['carry'].append(dict(base, years_s4=y4, note='fresh: playoff re-sign/extension, full length kept' if fresh else ''))
                continue
            if yrs <= 1:
                opt = None
                if kind and ostate == 'open' and yrs == 1:
                    opt = kind
                e = dict(base, team=team, reserve=reserve, option=opt,
                         can_resign=not reserve,
                         option_used=(kind if kind and ostate == 'used' else None),
                         needs_confirmation=bool(kind and ostate == 'used'))
                t['expiring'].append(e)
                expiring_all.append(e)
                if opt:
                    # If the option is picked up he stays one more year; option years cost no tokens.
                    t['carry'].append(dict(base, years_s4=1, note='%s option, if exercised (option year, 0 tokens)' % opt))
                continue
            known_carry_tokens += yrs - 1
            t['carry'].append(dict(base, years_s4=yrs - 1, note=''))
        if cap:
            t['carry'].insert(0, dict(player=cap, display=cap, gamertag_known=True, deal='Captain', years_left=None,
                                      years_s4=None, note='captain, not counted in tokens'))
        t['projected_tokens'] = known_carry_tokens
        t['tokens_complete'] = unknown_carry == 0
        t['unknown_carry'] = unknown_carry
        open_exp = [e for e in t['expiring'] if e['can_resign']]
        t['resign_slots'] = None  # offseason: no limit on re-signs (None = unlimited)
        t['offseason_resigns'] = offseason_resigns(tx, team)
        t['extend_slots'] = 1
        t['resign_candidates'] = [e['player'] for e in open_exp]
        if t['reserve_count'] > 2:
            t['flags'].append('%d reserve contracts listed; the max is 2.' % t['reserve_count'])
        po = sum(1 for o in t['options'] if o['option'] == 'player')
        if po > 2:
            t['flags'].append('%d player options listed; the max is 2.' % po)
        players_left = len([x for x in t['carry'] if x['deal'] != 'Captain' and not str(x.get('note', '')).startswith(('player option', 'team option'))])
        if players_left < 4:
            t['flags'].append('%d players under contract for S4 before the captain, re-signings and free agency; the minimum roster is 4.' % players_left)
        if players_left > 8:
            t['flags'].append('%d players under contract for S4 before the captain; the maximum roster is 8, not counting the captain.' % players_left)
        teams.append(t)

    # Free agents.
    fa = []
    seen = set()

    def add_fa(player, reason, team, **extra):
        k = norm(player)
        if not k or k in seen or k in on_roster:
            return
        seen.add(k)
        fa.append(dict(player=player, reason=reason, last_team=team, **extra))

    for e in expiring_all:
        if e['reserve']:
            why = 'reserve contract ends after S3 (reserves go to free agency and can\'t be re-signed)'
        elif e['option']:
            why = 'contract ends after S3 unless the %s option is exercised' % e['option']
        else:
            why = 'contract ends after S3'
        k = norm(e['player'])
        if k in seen:
            continue
        seen.add(k)
        fa.append(dict(player=e['player'], reason=why, last_team=e['team'], status='projected',
                       gamertag_known=e['gamertag_known'], reserve=e['reserve'], option=e['option'],
                       resign_eligible=e['can_resign']))

    prob = {norm(p): (team, disp) for team, disp, p in probable_notes}

    # Released / cut / waived and not on any roster since.
    released = []
    for c in contracts:
        for r in c.get('rows') or []:
            if is_left(r) and not str(r[0]).startswith('Gone'):
                released.append((label(r), c['team'], r[2]))
    for x in tx:
        if x.get('type') in RELEASE_TYPES:
            for w in x.get('who') or []:
                released.append((w, x.get('team'), '%s %s' % (x['type'].lower(), x.get('d', ''))))
    for name, team, how in released:
        keys = {norm(name), norm(alias.get(norm(name), name))}
        # A release row may use a display name; map it to the gamertag on that row.
        for k in list(keys):
            for tm, r in row_by_name.get(k, []):
                if r[1]:
                    keys.add(norm(r[1]))
        if keys & set(on_roster):
            continue
        if any(k in seen for k in keys):
            continue
        canon = alias.get(norm(name), name)
        for k in keys:
            for tm, r in row_by_name.get(k, []):
                if r[1]:
                    canon = r[1]
        for k in keys:
            seen.add(k)
        fa.append(dict(player=canon, reason='released/cut: %s' % how, last_team=team, status='available'))

    # Season 3 box-score players on no roster.
    unrostered = []
    by_player = {}
    for p, team in box_players:
        by_player.setdefault(p, {})
        by_player[p][team] = by_player[p].get(team, 0) + 1
    for p, ts in by_player.items():
        k = norm(p)
        if k in on_roster or k in seen:
            continue
        last = max(ts, key=ts.get)
        unrostered.append(p)
        seen.add(k)
        if k in prob:
            team_, disp = prob[k]
            fa.append(dict(player=p, reason='played in S3; probably "%s" on the %s sheet, which has no gamertag' % (disp, team_),
                           last_team=last, status='unclear', games=sum(ts.values())))
            continue
        fa.append(dict(player=p, reason='played in S3 but on no contract sheet (admins have not said whether he is a free agent)', last_team=last,
                       status='unclear', games=sum(ts.values())))

    return dict(
        from_season='3', to_season='4',
        rolled_over=rolled,
        note=(ROLLED_NOTE if rolled else 'Projection only, computed from league_moves.json. The Season 3 contract book is not changed. ')
             + 'In the offseason a team can re-sign any number of its expiring (non-reserve) players and extend 1 other player, before free agency. '
             'The one re-sign limit applies only during the regular season and the playoffs.',
        teams=teams,
        expiring=[dict(player=e['player'], team=e['team'], reserve=e['reserve'], option=e['option']) for e in expiring_all],
        free_agents=fa,
        free_agent_count=len(fa),
    )


OFFSEASON_START = (12, 17)  # S3 Finals ended Dec 17, 2026; re-signs from then on are offseason re-signs.


def tx_month_day(d):
    m = re.match(r'\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})', str(d or ''))
    if not m:
        return None
    months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
    k = m.group(1).lower()
    return (months.index(k) + 1, int(m.group(2))) if k in months else None


def offseason_resigns(tx, team):
    """Re-signs by this team dated Dec 17 or later (after the S3 Finals). These are offseason re-signs, unlimited."""
    out = []
    for x in tx or []:
        if x.get('type') != 'Re-signed' or x.get('team') != team:
            continue
        md = tx_month_day(x.get('d'))
        if md and md >= OFFSEASON_START:
            out += list(x.get('who') or [])
    return out


def champions_from(meta_path='season_meta.json', games_path='games_s3.json'):
    """S3 champion: the team that won 2 games of the Final series. Empty if the Final is not decided."""
    try:
        with open(meta_path) as fh:
            meta = json.load(fh).get('s3') or {}
        with open(games_path) as fh:
            games = {g['id']: g for g in json.load(fh)}
    except (FileNotFoundError, ValueError):
        return []
    for x in meta.get('series') or []:
        if str(x.get('round', '')).lower().startswith('final'):
            wins = {x.get('a'): 0, x.get('b'): 0}
            for i in x.get('ids') or []:
                g = games.get(i)
                if not g:
                    continue
                a, b = g['sides'][0], g['sides'][1]
                w = a['team'] if a['pts'] > b['pts'] else b['team']
                if w in wins:
                    wins[w] += 1
            return [t for t, n in wins.items() if n >= 2]
    return []


def box_players_from(paths):
    out = []
    for fn in paths:
        try:
            d = json.load(open(fn))
        except FileNotFoundError:
            continue
        games = d if isinstance(d, list) else (d.get('games') or [])
        for g in games:
            for s in g.get('sides') or []:
                for p in s.get('players') or []:
                    if p.get('p'):
                        out.append((p['p'], s.get('team')))
    return out


def build(moves_path='league_moves.json', season_files=('games_s3.json',), aliases_path='knowledge/aliases.json'):
    moves = json.load(open(moves_path))
    try:
        aliases = json.load(open(aliases_path)).get('aliases', {})
    except FileNotFoundError:
        aliases = {}
    return project(moves, box_players_from(season_files), aliases, champions_from())


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'offseason.json'
    json.dump(build(), open(out, 'w'), ensure_ascii=False, indent=1)
    print('wrote', out)
