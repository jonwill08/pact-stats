"""Export league.json for pact-bot from the site's data files and template constants.
Run after compute2.py/build.py:  node extract.js && python3 export_bot.py OUTFILE"""
import json, os, subprocess, sys
C = json.load(open('tplconsts.json'))
HIDDEN = C.get('HIDDEN') or {}
def season(fn):
    d = json.load(open(fn))
    keep = lambda p: p['player'] not in HIDDEN
    return dict(players=[{k: v for k, v in p.items() if k != 'mlog'} for p in d['players'] if keep(p)],
                po_players=[{k: v for k, v in p.items() if k != 'mlog'} for p in d['po_players'] if keep(p)],
                games=d['games'], standings=d['standings'], series=d['series'],
                playoff_runs=d.get('playoff_runs') or [],
                playoff_run_min=d.get('playoff_run_min'),
                final=d.get('final', False), seeds=d.get('seeds') or [], unplayed=d.get('unplayed') or [],
                playoff_note=d.get('playoff_note', ''))
# Seasons: '1'..'3' always; a later season is added once its games file exists (games_s4.json, ...).
FILES = {'1': 'data2.json', '2': 'data_s2.json', '3': 'data_s3.json'}
_n = 4
while os.path.exists('data_s%d.json' % _n):
    FILES[str(_n)] = 'data_s%d.json' % _n
    _n += 1
S = {k: season(fn) for k, fn in FILES.items()}
# The season new games are recorded into (PactBot writes games_s<current_season>.json).
# season_meta.json "recording_season" is the one switch an admin flips when a new season starts.
# It never goes backwards: once a later season has games, that season is current.
META = json.load(open('season_meta.json'))
_n = 4
while str(_n) not in S and os.path.exists('games_s%d.json' % _n):
    subprocess.run([sys.executable, 'compute2.py', 's%d' % _n], check=True, stdout=subprocess.DEVNULL)
    if os.path.exists('data_s%d.json' % _n):
        S[str(_n)] = season('data_s%d.json' % _n)
    _n += 1
REC = str(META.get('recording_season') or '3')
for k in S:
    if int(k) > int(REC) and S[k]['games']:
        REC = k
# The season being played/shown: the newest season with at least one game (the site's default view).
# Qualification and season labels follow this, not recording_season, so the offseason before a new
# season's first game still reads as the season that just ended.
SHOWN = max([k for k in S if S[k]['games']] or ['1'], key=int)
# current_season is the season being shown: the newest season with games. PactBot (PR #16 onward) writes
# new games to games_s<recording_season>.json and falls back to current_season when that key is absent.
# Older PactBot writes to games_s<current_season>.json, so bot PR #16 must be deployed before this ships.
CUR = SHOWN
if CUR not in S:
    raise SystemExit('recording_season %s has no data_s%s.json; run python3 compute2.py s%s' % (CUR, CUR, CUR))
S['1'].update(status='final', champion='Team Tone',
              awards=[{'award': a['name'], **({'team': a['team']} if a.get('team') else {}), 'players': [x[0] for x in a.get('players', [])]} for a in C['AW']])
S['2'].update(status='final', champion='Team EJ',
              awards=[{'award': 'Champions', 'team': 'Team EJ', 'players': []}] + [{'award': a['name'], 'players': a['w'], 'note': a.get('note', '')} for a in C['AW2O']])
rost = {}
for t in C['CONTRACTS3']:
    names = [r[1] for r in t['rows'] if r[1] and not str(r[0]).startswith(('Gone', 'Released', 'Cut'))]
    cap = C['CAPT3'].get(t['team'])
    rost[t['team']] = ([cap] if cap and cap not in names else []) + names
def _final_winner(season):
    # Winner of a decided Final series (best of 3), or None while it's still open.
    for x in season.get('series') or []:
        if str(x.get('round', '')).lower().startswith('final'):
            if (x.get('wa') or 0) >= 2:
                return x.get('a')
            if (x.get('wb') or 0) >= 2:
                return x.get('b')
    return None
S3_CHAMP = _final_winner(S['3'])
S['3'].update(status='final' if S3_CHAMP or int(SHOWN) > 3 else 'in progress', captains=C['CAPT3'], rosters=rost,
              awards=[{'award': a['name'], 'players': a['w'], 'note': a.get('note', '')} for a in (C['AW3O'] if isinstance(C.get('AW3O'), list) else [])])
if S3_CHAMP:
    S['3']['champion'] = S3_CHAMP
for k in S:
    if int(k) > 3:
        champ = _final_winner(S[k])
        S[k].update(status='not started' if not S[k]['games'] else ('final' if champ or k != SHOWN else 'in progress'), awards=[])
        if champ:
            S[k]['champion'] = champ
import math
def qm(d):
    g = [x for x in d['games'] if not x.get('playoff')]
    t = {s['team'] for x in g for s in x['sides']}
    return max(1, math.ceil((2*len(g)/len(t))/2 - 1e-9)) if t else 1
QM = {k: qm(v) for k, v in S.items()}
import re
def strip(x):
    if isinstance(x, str): return re.sub(r'<[^>]+>', ' ', x).replace('&amp;', '&').strip()
    if isinstance(x, list): return [strip(v) for v in x]
    if isinstance(x, dict): return {k: strip(v) for k, v in x.items()}
    return x
EXTRA = {k: strip(C.get(k)) for k in ['CONTRACTS3', 'TX', 'CRULES', 'RV', 'PV3', 'MD', 'CAREER'] if isinstance(C.get(k), (list, dict))}
old = json.load(open('knowledge/aliases.json'))
out = dict(league='Pact Elite Basketball', current_season=CUR, game_minutes=20,
           qualify_games={'regular': QM[SHOWN], 'playoffs': 2, 'by_season': QM}, recording_season=REC, aliases=old.get('aliases', {}), draft=old.get('draft', {}),
           hidden=HIDDEN, nicknames=C.get('NICK') or {}, seasons=S,
           contracts=EXTRA.get('CONTRACTS3', []), transactions=EXTRA.get('TX', []), contract_rules=EXTRA.get('CRULES', []),
           season2_reviews=EXTRA.get('RV', []), season3_previews=EXTRA.get('PV3', []), media_day=EXTRA.get('MD', []), career_events=EXTRA.get('CAREER', {}))
# Season 4 contract rollover: once CONTRACTS4 exists in league_moves.json it is the current contract book, so
# league.json "contracts" is CONTRACTS4 and the Season 3 book moves to a new "contracts_s3" key.
_moves = json.load(open('league_moves.json'))
if isinstance(_moves.get('CONTRACTS4'), list) and _moves['CONTRACTS4']:
    out['contracts_s3'] = out['contracts']
    out['contracts'] = strip(_moves['CONTRACTS4'])
    out['contract_season'] = '4'
# Offseason projection (expiring players, free agents, S4 carry-over). Extra key; existing keys unchanged.
try:
    import offseason
    out['offseason'] = offseason.build()
except Exception as e:  # never break the bot export over the projection
    print('offseason projection skipped:', e)
json.dump(out, open(sys.argv[1], 'w'))
print('wrote', sys.argv[1], {k: len(v['players']) for k, v in S.items()})
