"""Season 3 is over, so counting its box scores must always give the final records."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FINAL_S3 = {
    'Team Algorithm': (10, 4), 'Team Vee': (9, 5), 'Team EJ': (9, 1), 'Team Cut': (7, 7),
    'Team Ahmad': (6, 8), 'Team Tone': (4, 6), 'Team Tre': (3, 7), 'Team Mace': (2, 12),
}


class StandingsTests(unittest.TestCase):
    def test_season_3_box_scores_give_the_final_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for f in [*ROOT.glob('*.py'), *ROOT.glob('games*.json'), ROOT / 'season_meta.json']:
                shutil.copy(f, folder)
            shutil.copytree(ROOT / 'knowledge', folder / 'knowledge')
            subprocess.run([sys.executable, 'compute2.py', 's3'], cwd=folder, check=True, stdout=subprocess.DEVNULL)
            rows = json.loads((folder / 'data_s3.json').read_text())['standings']
        self.assertEqual({r['team']: (r['w'], r['l']) for r in rows}, FINAL_S3)


if __name__ == '__main__':
    unittest.main()
