#!/usr/bin/env python3
"""Rewrite league_moves.json in its canonical layout (one transaction / contract row per line).

    python3 scripts/format_moves.py            # reformat in place
    python3 scripts/format_moves.py --check    # exit 1 if the file is not formatted

PactBot writes the file with the same layout (pactbot/moves.py), so diffs stay one line per change.
"""
import json, os, sys

KEYS = ('TX', 'CONTRACTS3', 'CAPT3', 'CONTRACTS4', 'FREE_AGENTS_NOTE', 'FREE_AGENTS')


def j(v):
    return json.dumps(v, ensure_ascii=False)


def dump_moves(m):
    parts = []
    for k in list(KEYS) + [k for k in m if k not in KEYS]:
        if k not in m:
            continue
        v = m[k]
        if k in ('TX', 'FREE_AGENTS'):
            body = '[\n' + ',\n'.join('  ' + j(e) for e in v) + '\n ]' if v else '[]'
        elif k in ('CONTRACTS3', 'CONTRACTS4'):
            teams = []
            for t in v:
                fields = []
                for fk, fv in t.items():
                    if fk == 'rows':
                        rows = '[\n' + ',\n'.join('   ' + j(r) for r in fv) + '\n  ]' if fv else '[]'
                        fields.append(j(fk) + ': ' + rows)
                    else:
                        fields.append(j(fk) + ': ' + j(fv))
                teams.append('  {' + ', '.join(fields) + '}')
            body = '[\n' + ',\n'.join(teams) + '\n ]' if teams else '[]'
        elif isinstance(v, dict):
            body = '{\n' + ',\n'.join('  ' + j(a) + ': ' + j(b) for a, b in v.items()) + '\n }' if v else '{}'
        else:
            body = j(v)
        parts.append(' ' + j(k) + ': ' + body)
    return '{\n' + ',\n'.join(parts) + '\n}\n'


if __name__ == '__main__':
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'league_moves.json')
    raw = open(path, encoding='utf-8').read()
    out = dump_moves(json.loads(raw))
    if '--check' in sys.argv:
        sys.exit(0 if raw == out else 1)
    open(path, 'w', encoding='utf-8').write(out)
    print('formatted', path)
