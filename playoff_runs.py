"""One player's games in one postseason.

A run is every full playoff game that player finished, not counting graded-out
lines. Ranking uses average Game Score, the same formula as compute2._gs.
The floor is 2 games, the same cutoff the site already uses before it ranks
playoff players.
"""
MIN_GAMES = 2

def _sp(s):
    try:
        a, b = str(s).split("/")
        a = int(a) if a != "?" else 0
        b = int(b) if b != "?" else a
        return a, b
    except Exception:
        return 0, 0

def game_score(p):
    fm, fa = _sp(p.get("fg", "0/0"))
    ftm, fta = _sp(p.get("ft", "0/0"))
    return (p["pts"] + .4 * fm - .7 * fa - .4 * (fta - ftm) + .5 * p["reb"]
            + p["stl"] + .7 * p["ast"] + .7 * p["blk"] - p["to"])

def _pct(made, att):
    if not att:
        return None
    return round(100.0 * made / att, 1)

def _r1(x):
    return round(x, 1)

def playoff_runs(games, season):
    """Runs that clear the floor, best average Game Score first."""
    buckets = {}
    for g in games:
        if not g.get("playoff") or not g.get("full") or len(g.get("sides") or []) < 2:
            continue
        for side in g["sides"]:
            team = side.get("team") or ""
            for p in side.get("players") or []:
                if p.get("note") == "Graded out":
                    continue
                name = p.get("p")
                if not name:
                    continue
                b = buckets.setdefault(name, {"gp": 0, "gs": 0.0, "pts": 0, "reb": 0, "ast": 0,
                                              "stl": 0, "blk": 0, "fgm": 0, "fga": 0, "tpm": 0, "tpa": 0,
                                              "ftm": 0, "fta": 0, "teams": {}})
                b["gp"] += 1
                b["gs"] += game_score(p)
                for k in ("pts", "reb", "ast", "stl", "blk"):
                    b[k] += p[k]
                fm, fa = _sp(p.get("fg", "0/0"))
                tm, ta = _sp(p.get("tp", "0/0"))
                ftm, fta = _sp(p.get("ft", "0/0"))
                b["fgm"] += fm
                b["fga"] += fa
                b["tpm"] += tm
                b["tpa"] += ta
                b["ftm"] += ftm
                b["fta"] += fta
                b["teams"][team] = b["teams"].get(team, 0) + 1
                b["last_team"] = team
    runs = []
    for name, b in buckets.items():
        if b["gp"] < MIN_GAMES:
            continue
        gp = b["gp"]
        # More games wins the team. A tie goes to the team in the later game.
        team = max(b["teams"], key=lambda t: (b["teams"][t], t == b.get("last_team")))
        runs.append({
            "player": name,
            "season": season,
            "team": team,
            "gp": gp,
            "gs": _r1(b["gs"] / gp),
            "pts": _r1(b["pts"] / gp),
            "reb": _r1(b["reb"] / gp),
            "ast": _r1(b["ast"] / gp),
            "stl": _r1(b["stl"] / gp),
            "blk": _r1(b["blk"] / gp),
            "fg": _pct(b["fgm"], b["fga"]),
            "tp": _pct(b["tpm"], b["tpa"]),
            "ft": _pct(b["ftm"], b["fta"]),
            "fgma": "%d/%d" % (b["fgm"], b["fga"]),
            "tpma": "%d/%d" % (b["tpm"], b["tpa"]),
            "ftma": "%d/%d" % (b["ftm"], b["fta"]),
        })
    runs.sort(key=lambda r: (-r["gs"], -r["pts"], r["player"]))
    return runs
