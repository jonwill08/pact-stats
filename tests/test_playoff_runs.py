"""Checks for a single postseason run. No site data, just made-up box scores."""
import unittest
from playoff_runs import MIN_GAMES, game_score, playoff_runs

def line(name, pts, reb, ast, stl, blk, to, fg, tp, ft, note=None):
    p = {"p": name, "pts": pts, "reb": reb, "ast": ast, "stl": stl, "blk": blk, "to": to,
         "fg": fg, "tp": tp, "ft": ft, "g": "A"}
    if note:
        p["note"] = note
    return p

def game(gid, playoff, full, a_name, a_players, b_name="Team B", b_players=None):
    if b_players is None:
        b_players = [line("Other%d" % gid, 4, 1, 1, 0, 0, 1, "2/4", "0/1", "0/0")]
    return {
        "id": gid, "playoff": playoff, "full": full, "key": "p%d" % gid,
        "sides": [
            {"team": a_name, "pts": 40, "players": a_players},
            {"team": b_name, "pts": 30, "players": b_players},
        ],
    }

class GameScoreTest(unittest.TestCase):
    def test_formula_matches_compute2(self):
        # 20 + 0.4*8 - 0.7*16 - 0.4*0 + 0.5*5 + 1 + 0.7*4 + 0.7*1 - 2 = 17
        p = line("Ace", 20, 5, 4, 1, 1, 2, "8/16", "2/5", "4/4")
        self.assertEqual(game_score(p), 17)

class RunTest(unittest.TestCase):
    def test_floor_is_two_games(self):
        self.assertEqual(MIN_GAMES, 2)

    def test_average_game_score_and_shooting_totals(self):
        g1 = game(1, True, True, "Team A", [line("Ace", 20, 5, 4, 1, 1, 2, "8/16", "2/5", "4/4")])
        g2 = game(2, True, True, "Team A", [line("Ace", 10, 2, 2, 0, 0, 3, "4/10", "1/4", "2/2")])
        runs = playoff_runs([g1, g2], "s1")
        self.assertEqual(len(runs), 1)
        r = runs[0]
        self.assertEqual(r["player"], "Ace")
        self.assertEqual(r["season"], "s1")
        self.assertEqual(r["team"], "Team A")
        self.assertEqual(r["gp"], 2)
        # (17 + 4) / 2 = 10.5. Second game score is 4.
        self.assertEqual(game_score(g2["sides"][0]["players"][0]), 4)
        self.assertEqual(r["gs"], 10.5)
        self.assertEqual(r["pts"], 15.0)
        self.assertEqual(r["reb"], 3.5)
        self.assertEqual(r["ast"], 3.0)
        self.assertEqual(r["fgma"], "12/26")
        self.assertEqual(r["fg"], 46.2)
        self.assertEqual(r["tpma"], "3/9")

    def test_one_game_does_not_qualify(self):
        g1 = game(1, True, True, "Team A", [line("Ace", 20, 5, 4, 1, 1, 2, "8/16", "2/5", "4/4")])
        self.assertEqual(playoff_runs([g1], "s2"), [])

    def test_graded_out_and_regular_season_are_left_out(self):
        counted = game(1, True, True, "Team A", [line("Ace", 20, 5, 4, 1, 1, 2, "8/16", "2/5", "4/4")])
        counted2 = game(2, True, True, "Team A", [line("Ace", 10, 2, 2, 0, 0, 3, "4/10", "1/4", "2/2")])
        graded = game(3, True, True, "Team A", [line("Ace", 0, 0, 0, 0, 0, 0, "0/0", "0/0", "0/0", note="Graded out")])
        regular = game(4, False, True, "Team A", [line("Ace", 40, 20, 20, 5, 5, 0, "16/20", "6/8", "2/2")])
        partial = game(5, True, False, "Team A", [line("Ace", 30, 10, 10, 3, 3, 0, "10/12", "4/5", "6/6")])
        runs = playoff_runs([counted, counted2, graded, regular, partial], "s1")
        self.assertEqual(len(runs), 1)
        self.assertEqual(runs[0]["gp"], 2)
        self.assertEqual(runs[0]["gs"], 10.5)

    def test_team_is_the_one_with_more_games(self):
        games = [
            game(1, True, True, "Team A", [line("Ace", 10, 2, 2, 0, 0, 1, "4/8", "0/2", "2/2")]),
            game(2, True, True, "Team A", [line("Ace", 10, 2, 2, 0, 0, 1, "4/8", "0/2", "2/2")]),
            game(3, True, True, "Team B", [line("Ace", 12, 2, 2, 0, 0, 1, "5/8", "1/2", "1/2")]),
        ]
        runs = playoff_runs(games, "s2")
        self.assertEqual(runs[0]["team"], "Team A")
        self.assertEqual(runs[0]["gp"], 3)

    def test_rank_order_is_average_game_score(self):
        hi = [game(i, True, True, "Team A", [line("Hot", 20, 5, 4, 1, 1, 2, "8/16", "2/5", "4/4")]) for i in (1, 2)]
        lo = [game(i, True, True, "Team B", [line("Cold", 10, 2, 2, 0, 0, 3, "4/10", "1/4", "2/2")]) for i in (3, 4)]
        runs = playoff_runs(hi + lo, "s1")
        self.assertEqual([r["player"] for r in runs], ["Hot", "Cold"])
        self.assertGreater(runs[0]["gs"], runs[1]["gs"])

if __name__ == "__main__":
    unittest.main()
