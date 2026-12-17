import copy, json, os, pathlib, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import offseason as O

ROOT = os.path.join(os.path.dirname(__file__), '..')


def team(name, rows, used=0, cap=12):
    return {'team': name, 'used': used, 'cap': cap, 'note': '', 'rows': rows, 'fix': ''}


def moves(teams, caps=None, tx=None):
    return {'CONTRACTS3': teams, 'CAPT3': caps or {}, 'TX': tx or []}


class Rules(unittest.TestCase):
    def test_years_minus_one_and_expiring(self):
        m = moves([team('Team A', [
            ['x', 'three', '3 yrs', '3 yrs', 'ok', ''],
            ['x', 'two', '2 yrs', '2 yrs', 'ok', ''],
            ['x', 'one', '1 yr', '1 yr', 'ok', ''],
        ])], {'Team A': 'capA'})
        o = O.project(m)
        t = o['teams'][0]
        self.assertEqual([e['player'] for e in t['expiring']], ['one'])
        carry = {c['player']: c['years_s4'] for c in t['carry']}
        self.assertEqual(carry, {'capA': None, 'three': 2, 'two': 1})
        self.assertEqual(t['projected_tokens'], 3)
        self.assertTrue(t['tokens_complete'])
        self.assertIn('one', [f['player'] for f in o['free_agents']])

    def test_reserve_cannot_be_resigned(self):
        m = moves([team('Team A', [['x', 'res', '1 yr · reserve', '1 yr', 'ok', '']])])
        e = O.project(m)['teams'][0]['expiring'][0]
        self.assertTrue(e['reserve'])
        self.assertFalse(e['can_resign'])

    def test_open_team_option_due_vs_later_player_option(self):
        m = moves([team('Team A', [
            ['x', 'to', '1 yr + team option', '1 yr', 'ok', ''],
            ['x', 'po', '3 yrs · player option', '3 yrs', 'ok', ''],
            ['x', 'used', '1 yr · team option exercised', '1 yr', 'ok', ''],
        ])])
        t = O.project(m)['teams'][0]
        opts = {o['player']: o for o in t['options']}
        self.assertEqual(set(opts), {'to', 'po'})
        self.assertTrue(opts['to']['due_after_s3'])
        self.assertFalse(opts['po']['due_after_s3'])
        exp = {e['player']: e['option'] for e in t['expiring']}
        self.assertEqual(exp, {'to': 'team', 'used': None})
        carry = {c['player']: c for c in t['carry']}
        self.assertEqual(carry['to']['years_s4'], 1)
        self.assertNotIn('used', carry)
        self.assertEqual(t['projected_tokens'], 2)

    def test_departed_and_expired_rows_are_not_carried(self):
        m = moves([team('Team A', [
            ['Gone', 'traded', 'Traded', None, 'ok', ''],
            ['Cut', 'cutguy', 'Cut Dec 14', None, 'ok', ''],
            ['ph', 'expiredguy', '1 yr · reserve (expired)', None, 'ok', ''],
        ])])
        o = O.project(m)
        self.assertEqual(o['teams'][0]['carry'], [])
        fa = {f['player']: f for f in o['free_agents']}
        self.assertIn('cutguy', fa)
        self.assertNotIn('traded', fa)  # traded players went to another team

    def test_released_then_signed_elsewhere_is_not_free(self):
        m = moves([
            team('Team A', [['Released', 'mover', 'Released', None, 'ok', '']]),
            team('Team B', [['m', 'mover', '2 yrs', '2 yrs', 'ok', '']]),
        ], tx=[{'d': 'Dec 1', 'team': 'Team A', 'type': 'Waived', 'who': ['mover']}])
        self.assertNotIn('mover', [f['player'] for f in O.project(m)['free_agents']])

    def test_same_player_two_names_deduped(self):
        m = moves([team('Team V', [['Cut', 'X-iEatBots-X', 'Cut Dec 14', None, 'ok', '']])],
                  tx=[{'d': 'Dec 14', 'team': 'Team V', 'type': 'Cut', 'who': ['Leek 2wavey']}])
        fa = [f['player'] for f in O.project(m)['free_agents']]
        self.assertEqual(fa, ['X-iEatBots-X'])

    def test_box_score_player_on_no_roster(self):
        m = moves([team('Team A', [['x', 'known', '2 yrs', '2 yrs', 'ok', '']])], {'Team A': 'capA'})
        box = [('known', 'Team A'), ('capA', 'Team A'), ('ghost', 'Team A'), ('ghost', 'Team A')]
        fa = {f['player']: f for f in O.project(m, box)['free_agents']}
        self.assertEqual(set(fa), {'ghost'})
        self.assertEqual(fa['ghost']['games'], 2)

    def test_unknown_terms_flagged_incomplete(self):
        m = moves([team('Team A', [['s', 'pending', 'terms pending', None, 'warn', '']])])
        t = O.project(m)['teams'][0]
        self.assertFalse(t['tokens_complete'])
        self.assertEqual([p['player'] for p in t['pending_terms']], ['pending'])

    def test_underscore_spelling_matches(self):
        self.assertEqual(O.norm('Backdoor_K3'), O.norm('Backdoor__K3'))


class RealData(unittest.TestCase):
    def setUp(self):
        os.chdir(ROOT)
        self.o = O.build()

    def test_every_team_present(self):
        self.assertEqual(len(self.o['teams']), len(json.load(open('league_moves.json', encoding='utf-8'))['CONTRACTS3']))

    def test_expiring_have_one_year_left(self):
        for t in self.o['teams']:
            for e in t['expiring']:
                self.assertEqual(O.years_of(e['years_left']), 1, e)

    def test_carry_is_years_minus_one(self):
        for t in self.o['teams']:
            for c in t['carry']:
                y = O.years_of(c['years_left'])
                if c['deal'] != 'Captain' and y and y > 1 and not c['note'].startswith('fresh'):
                    self.assertEqual(c['years_s4'], y - 1, c)
                if c['note'].startswith('fresh') and y:
                    self.assertEqual(c['years_s4'], y, c)

    def test_rollover_matches_s4_book(self):
        m = json.load(open('league_moves.json', encoding='utf-8'))
        if not m.get('CONTRACTS4'):
            self.skipTest('no rollover yet')
        self.assertTrue(self.o['rolled_over'])
        # CONTRACTS3 keeps the S3 years: nothing in it is marked as rolled over to 0 yrs.
        for c in m['CONTRACTS3']:
            for r in c['rows']:
                self.assertNotEqual(O.years_of(r[3]), 0, r)
                self.assertFalse(str(r[5] or '').startswith(('S4:', 'Fresh for S4')), r)
        c4 = {c['team']: c for c in m['CONTRACTS4']}
        for t in self.o['teams']:
            rows = {(r[1] or r[0]): r for r in c4[t['team']]['rows']}
            for c in t['carry']:
                if c['deal'] == 'Captain':
                    continue
                r = rows.get(c['player']) or next(r for r in c4[t['team']]['rows'] if r[0] == c['display'])
                self.assertEqual(c['years_s4'], O.years_of(r[3]), c)
            if c4[t['team']]['used'] is not None:
                self.assertEqual(t['projected_tokens'], c4[t['team']]['used'], t['team'])

    def test_free_agents_unique(self):
        names = [O.norm(f['player']) for f in self.o['free_agents']]
        self.assertEqual(len(names), len(set(names)))
        self.assertEqual(self.o['free_agent_count'], len(names))

    def test_does_not_modify_moves_file(self):
        before = pathlib.Path('league_moves.json').read_bytes()
        O.build()
        self.assertEqual(before, pathlib.Path('league_moves.json').read_bytes())


class JonRules(unittest.TestCase):
    def setUp(self):
        os.chdir(ROOT)
        self.o = O.build()
        self.by = {t['team']: t for t in self.o['teams']}

    def test_algorithm_gets_13th_token(self):
        self.assertEqual(O.champions_from(), ['Team Algorithm'])
        self.assertEqual(self.by['Team Algorithm']['s4_cap'], 13)
        self.assertEqual(self.by['Team EJ']['s4_cap'], 13)
        self.assertEqual(self.by['Team Tone']['s4_cap'], 13)

    def test_exercised_options_need_confirmation(self):
        flagged = sorted(e['player'] for t in self.o['teams'] for e in t['expiring'] if e['needs_confirmation'])
        self.assertEqual(flagged, ['EmanDaGawd2140', 'M50', 'Mr_Henry504'])

    def test_open_team_option_can_be_resigned(self):
        r = next(e for e in self.by['Team Tone']['expiring'] if e['player'] == 'Rayskii914')
        self.assertEqual(r['option'], 'team')
        self.assertTrue(r['can_resign'])
        self.assertIn('Rayskii914', self.by['Team Tone']['resign_candidates'])

    def test_roster_max_8_without_captain(self):
        tone = self.by['Team Tone']
        self.assertEqual(tone['roster_now'], 8)
        self.assertEqual(tone['roster_now_with_captain'], 9)
        for t in self.o['teams']:
            for f in t['flags']:
                self.assertNotIn('maximum roster is 6', f)

    def test_released_tokens_not_counted(self):
        # Projected tokens are only the carried years; departed rows never add.
        for t in self.o['teams']:
            carried = sum(c['years_s4'] or 0 for c in t['carry'] if c['deal'] != 'Captain' and not str(c['note']).startswith(('player option', 'team option')))
            self.assertEqual(t['projected_tokens'], carried)

    def test_unrostered_box_players_are_unclear(self):
        for f in self.o['free_agents']:
            if f['reason'].startswith('played in S3 but on no contract sheet'):
                self.assertEqual(f['status'], 'unclear')


if __name__ == '__main__':
    unittest.main()


class OffseasonResigns(unittest.TestCase):
    def test_offseason_resigns_counted_from_dec_17_and_unlimited(self):
        tx = [
            {'d': 'Nov 7', 'team': 'Team A', 'type': 'Re-signed', 'who': ['early']},
            {'d': 'Dec 17', 'team': 'Team A', 'type': 'Re-signed', 'who': ['one']},
            {'d': 'Dec 18 · 3:00 PM', 'team': 'Team A', 'type': 'Re-signed', 'who': ['two']},
            {'d': 'Dec 17', 'team': 'Team B', 'type': 'Re-signed', 'who': ['other']},
        ]
        self.assertEqual(O.offseason_resigns(tx, 'Team A'), ['one', 'two'])
        m = moves([team('Team A', [['x', 'p', '1 yr', '1 yr', 'ok', '']])], tx=tx)
        t = O.project(m)['teams'][0]
        self.assertIsNone(t['resign_slots'])
        self.assertEqual(t['offseason_resigns'], ['one', 'two'])
