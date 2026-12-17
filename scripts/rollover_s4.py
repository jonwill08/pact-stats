#!/usr/bin/env python3
"""Season 3 -> Season 4 contract rollover: writes CONTRACTS4 into league_moves.json.

    python3 scripts/rollover_s4.py            # add/replace CONTRACTS4, then format the file
    python3 scripts/rollover_s4.py --check    # exit 1 if CONTRACTS4 is not what this script produces

Jon, Dec 17 2026: "you can subtract one from the contracts now since we're in season 4, except the
playoff resigns those are fresh".

- CONTRACTS3 is never changed; it stays the Season 3 record.
- Every active row loses one year. A row at 1 year goes to "0 yrs" and stays on the sheet as
  expiring, so the offseason re-sign / free agency step can still act on it.
- Contracts re-signed or extended during the S3 playoffs (from Dec 14, the first playoff games) are
  fresh: their length is the S4 term. They are listed in FRESH below.
- A 1-year deal with an open team option: the option year becomes the current year. The row keeps
  the option, is "1 yr" and is marked "option year" (option years cost no tokens).
- A 1-year option marked exercised / opted in (M50, Mr_Henry504, EmanDaGawd2140) goes to 0 and keeps
  "needs admin confirmation". Nothing is decided for them here.
- used = S4 tokens: guaranteed years left, captains excluded, option years free, expiring (0) rows
  nothing. null when a carried row has no posted length.
"""
import copy, json, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import offseason as O  # noqa: E402
import format_moves  # noqa: E402

# (team, gamertag or display, why). Playoff window: Dec 14 (Round 1, games 351-358) to the Final, game 365.
FRESH = {
    ('Team EJ', 'omgimsobricked'): 'Ahmad re-signed him for 2 yrs + player option, then traded him to EJ for Symmph. Logged as "Since Dec 10", exact date not given; treated as a playoff re-sign, confirm.',
    ('Team Cut', 'bruisercarter'): 'Cut re-signed him for 4 yrs + player option. Logged as "Since Dec 10", exact date not given; treated as a playoff re-sign, confirm.',
    ('Team Tone', 'ImBugzBunnyy'): 'Tone re-signed him for 2 yrs. Logged as "Since Dec 10", exact date not given; treated as a playoff re-sign, confirm.',
    ('Team Mace', 'GGucci187'): 'Extended 2 yrs on Dec 16, during the Finals. Extension treated as fresh, confirm.',
    ('Team Algorithm', 'B Evans 4'): 'Extended Dec 14 (Round 1 day), length not posted. Extension treated as fresh, confirm the length.',
}
S4_CAPS = {'Team Algorithm': 13}  # S3 champion gets a 13th token; Tone and EJ already have 13.


def ytext(n):
    return '1 yr' if n == 1 else '%d yrs' % n


def fix_left(deal, n):
    return re.sub(r'\((\d+) left\)', '(%d left)' % n, deal)


def rollover(moves):
    out = []
    for c3 in moves['CONTRACTS3']:
        team = c3['team']
        cap_name = (moves.get('CAPT3') or {}).get(team)
        c = copy.deepcopy(c3)
        rows = []
        used, unknown, fresh_names, exp_names, opt_names = 0, 0, [], [], []
        for r in c3['rows']:
            r = list(r)
            if O.is_left(r) or O.is_expired(r):
                rows.append(r)
                continue
            name = r[1] or r[0]
            deal = r[2] or ''
            yrs = O.years_of(r[3])
            reserve = 'reserve' in deal.lower()
            kind, ostate = O.option_of(deal)
            fresh = FRESH.get((team, name)) or FRESH.get((team, r[0]))
            if fresh:
                fresh_names.append(name)
                r[5] = ('Fresh for S4, not decremented: ' + fresh + (' ' + r[5] if r[5] else '')).strip()
                if yrs is None:
                    unknown += 1
                else:
                    used += yrs
                rows.append(r)
                continue
            if yrs is None:
                unknown += 1
                r[5] = ('S4: terms still not posted, so the year off cannot be applied. ' + (r[5] or '')).strip()
                rows.append(r)
                continue
            if yrs >= 2:
                n = yrs - 1
                r[2] = fix_left(deal, n)
                r[3] = ytext(n)
                used += n
                rows.append(r)
                continue
            # 1 year left in S3.
            if kind and ostate == 'open':
                r[2] = deal + ' · option year'
                r[3] = '1 yr'
                opt_names.append(name)
                r[5] = ('S4: the guaranteed year is done; the %s option year is now the current year if the %s picks it up (option years cost no tokens). '
                        'If it is declined he is a free agent; a player with an open team option can also be re-signed. ' % (kind, kind) + (r[5] or '')).strip()
                rows.append(r)
                continue
            r[3] = '0 yrs'
            exp_names.append(name)
            if reserve:
                note = "S4: reserve contract ended after S3. Goes to free agency; reserves can't be re-signed."
            elif kind and ostate == 'used':
                note = 'S4: 0 yrs left, expiring. The %s option is marked exercised/opted in; needs admin confirmation.' % kind
                r[4] = 'warn'
            else:
                note = 'S4: 0 yrs left, expiring. The team can re-sign him (1 re-sign per team) before S4 free agency; otherwise he becomes a free agent.'
            r[5] = (note + (' ' + r[5] if r[5] else '')).strip()
            rows.append(r)
        c['rows'] = rows
        c['used'] = None if unknown else used
        if team in S4_CAPS:
            c['cap'] = S4_CAPS[team]
        c['note'] = 'Season 4 rollover of the S3 sheet (' + (c3.get('note') or '') + ')'
        bits = ['Season 4 contract rollover: one year off every contract.']
        if fresh_names:
            bits.append('Fresh (playoff re-sign/extension, full length kept): ' + ', '.join(fresh_names) + '.')
        if exp_names:
            bits.append('Expiring, 0 yrs left: ' + ', '.join(exp_names) + '.')
        if opt_names:
            bits.append('Option year now: ' + ', '.join(opt_names) + '.')
        bits.append('Tokens are the S4 count: guaranteed years left, captains excluded, option years free.'
                    + (' Incomplete until the missing terms are posted.' if unknown else ''))
        c['fix'] = ' '.join(bits)
        out.append(c)
    return out


def main():
    path = os.path.join(ROOT, 'league_moves.json')
    moves = json.load(open(path, encoding='utf-8'))
    new = rollover(moves)
    if '--check' in sys.argv:
        sys.exit(0 if moves.get('CONTRACTS4') == new else 1)
    moves['CONTRACTS4'] = new
    open(path, 'w', encoding='utf-8').write(format_moves.dump_moves(moves))
    print('wrote CONTRACTS4 to', path)


if __name__ == '__main__':
    main()
