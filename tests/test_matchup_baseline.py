"""Matchup +/- compares a man with his regular-season games only, so playoff games never move the regular board."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def compute(folder, games=None):
    if games is not None:
        (folder / 'games_s3.json').write_text(json.dumps(games))
    subprocess.run([sys.executable, 'compute2.py', 's3'], cwd=folder, check=True, stdout=subprocess.DEVNULL)
    return json.loads((folder / 'data_s3.json').read_text())


class MatchupBaselineTests(unittest.TestCase):
    def test_playoff_games_leave_the_regular_season_numbers_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for f in [*ROOT.glob('*.py'), *ROOT.glob('games*.json'), ROOT / 'season_meta.json']:
                shutil.copy(f, folder)
            shutil.copytree(ROOT / 'knowledge', folder / 'knowledge')
            full = compute(folder)
            playoff_ids = set(json.loads((folder / 'season_meta.json').read_text())['s3']['playoff_ids'])
            games = json.loads((folder / 'games_s3.json').read_text())
            regular = [g for g in games if g['id'] not in playoff_ids]
            self.assertLess(len(regular), len(games))
            before = compute(folder, regular)
        pick = lambda d: {p['player']: (p['mpm'], p['mraw'], p['mgsd'], p['mn'], [r[5] for r in p['mlog']]) for p in d['players']}
        self.assertEqual(pick(full), pick(before))
        self.assertTrue(any(p['mpm'] is not None for p in full['po_players']))


if __name__ == '__main__':
    unittest.main()
