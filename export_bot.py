"""Export league.json for pact-bot from the site's data files and template constants.
Run after compute2.py/build.py:  node extract.js && python3 export_bot.py OUTFILE"""
import json, sys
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
S = {'1': season('data2.json'), '2': season('data_s2.json'), '3': season('data_s3.json')}
S['1'].update(status='final', champion='Team Tone',
              awards=[{'award': a['name'], **({'team': a['team']} if a.get('team') else {}), 'players': [x[0] for x in a.get('players', [])]} for a in C['AW']])
S['2'].update(status='final', champion='Team EJ',
              awards=[{'award': 'Champions', 'team': 'Team EJ', 'players': []}] + [{'award': a['name'], 'players': a['w'], 'note': a.get('note', '')} for a in C['AW2O']])
rost = {}
for t in C['CONTRACTS3']:
    names = [r[1] for r in t['rows'] if r[1] and not str(r[0]).startswith(('Gone', 'Released', 'Cut'))]
    cap = C['CAPT3'].get(t['team'])
    rost[t['team']] = ([cap] if cap and cap not in names else []) + names
S['3'].update(status='in progress', captains=C['CAPT3'], rosters=rost,
              awards=[{'award': a['name'], 'players': a['w'], 'note': a.get('note', '')} for a in (C['AW3O'] if isinstance(C.get('AW3O'), list) else [])])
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
out = dict(league='Pact Elite Basketball', current_season='3', game_minutes=20,
           qualify_games={'regular': QM['3'], 'playoffs': 2, 'by_season': QM}, aliases=old.get('aliases', {}), draft=old.get('draft', {}),
           hidden=HIDDEN, nicknames=C.get('NICK') or {}, seasons=S,
           contracts=EXTRA.get('CONTRACTS3', []), transactions=EXTRA.get('TX', []), contract_rules=EXTRA.get('CRULES', []),
           season2_reviews=EXTRA.get('RV', []), season3_previews=EXTRA.get('PV3', []), media_day=EXTRA.get('MD', []), career_events=EXTRA.get('CAREER', {}))
json.dump(out, open(sys.argv[1], 'w'))
print('wrote', sys.argv[1], {k: len(v['players']) for k, v in S.items()})
