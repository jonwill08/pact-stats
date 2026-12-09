"""Nearest NBA player-season for each Pact player.

Reads knowledge/nba_seasons.csv (built by scripts/fetch_nba_seasons.py from
Basketball-Reference). Does not fetch anything. Attaches an optional "nba"
object onto regular-season player rows. Nothing else in the player record
is renamed or removed.

Profiles are rate stats, not per-game totals. League games are 20 minutes
and the five listed players play the whole game, so a Pact share is the
player's totals divided by his team's totals in the games he played.
NBA shares are production per minute on the floor divided by the team's
production per minute of game clock. Both are then z-scored against the
NBA pool and compared with a weighted distance.
"""
import csv, math
from pathlib import Path

CSV = Path(__file__).resolve().parent / "knowledge" / "nba_seasons.csv"
MIN_GP = 5
# Distance scale. 100 = the same profile. A typical nearest neighbor lands
# in the 60s–80s.
SIGMA = 1.05
FEATS = ["pts", "reb", "ast", "stl", "blk", "to", "fg", "tp", "tpr", "ftr", "ato"]
WEIGHTS = {
    "pts": 1.3, "reb": 1.4, "ast": 1.5, "stl": 0.9, "blk": 1.3, "to": 0.7,
    "fg": 0.8, "tp": 0.8, "tpr": 1.1, "ftr": 0.5, "ato": 1.0,
}
SHOW = ["pts", "reb", "ast", "fg", "tp"]
PHRASES = {
    "pts": ("high usage scorer", "low scoring load"),
    "reb": ("glass cleaner", "light on the glass"),
    "ast": ("pass-first", "not a creator"),
    "stl": ("elite steals", "few steals"),
    "blk": ("rim protector", "no shot blocking"),
    "to": ("turnover-prone", "protects the ball"),
    "fg": ("efficient finisher", "poor shooting"),
    "tp": ("knockdown 3-point shot", "poor 3P%"),
    "tpr": ("lives on threes", "rarely shoots threes"),
    "ftr": ("gets to the line", "few free throws"),
    "ato": ("sharp assist-to-turnover", "poor assist-to-turnover"),
}

def _shot(s):
    try:
        a, b = str(s).split("/")
        made = float(a) if a != "?" else 0.0
        att = float(b) if b not in ("?", "") else made
        return made, att
    except Exception:
        return 0.0, 0.0

def pact_profiles(games):
    """Regular-season rate profiles. Graded-out and partial lines are skipped."""
    acc = {}
    for g in games:
        if not g.get("full"):
            continue
        for side in g["sides"]:
            players = side["players"]
            t_pts = float(side.get("pts") or 0)
            t_reb = sum(p["reb"] for p in players)
            t_ast = sum(p["ast"] for p in players)
            t_stl = sum(p["stl"] for p in players)
            t_blk = sum(p["blk"] for p in players)
            t_to = sum(p["to"] for p in players)
            for p in players:
                if p.get("note") == "Graded out":
                    continue
                a = acc.setdefault(p["p"], {k: 0.0 for k in (
                    "gp", "pts", "tpts", "reb", "treb", "ast", "tast", "stl", "tstl",
                    "blk", "tblk", "to", "tto", "fgm", "fga", "tpm", "tpa", "fta")})
                a["gp"] += 1
                a["pts"] += p["pts"]; a["tpts"] += t_pts
                a["reb"] += p["reb"]; a["treb"] += t_reb
                a["ast"] += p["ast"]; a["tast"] += t_ast
                a["stl"] += p["stl"]; a["tstl"] += t_stl
                a["blk"] += p["blk"]; a["tblk"] += t_blk
                a["to"] += p["to"]; a["tto"] += t_to
                fm, fa = _shot(p["fg"])
                tm, ta = _shot(p["tp"])
                _, fta = _shot(p["ft"])
                a["fgm"] += fm; a["fga"] += fa
                a["tpm"] += tm; a["tpa"] += ta
                a["fta"] += fta
    out = {}
    for name, a in acc.items():
        gp = int(a["gp"])
        if gp < MIN_GP or a["fga"] <= 0 or a["tpts"] <= 0:
            out[name] = {"gp": gp, "profile": None}
            continue
        out[name] = {"gp": gp, "profile": {
            "pts": a["pts"] / a["tpts"],
            "reb": a["reb"] / a["treb"] if a["treb"] else 0.0,
            "ast": a["ast"] / a["tast"] if a["tast"] else 0.0,
            "stl": a["stl"] / a["tstl"] if a["tstl"] else 0.0,
            "blk": a["blk"] / a["tblk"] if a["tblk"] else 0.0,
            "to": a["to"] / a["tto"] if a["tto"] else 0.0,
            "fg": a["fgm"] / a["fga"],
            "tp": (a["tpm"] / a["tpa"]) if a["tpa"] >= 10 else None,
            "tpr": a["tpa"] / a["fga"],
            "ftr": a["fta"] / a["fga"],
            "ato": a["ast"] / max(a["to"], 1.0),
        }}
    return out

def _load_pool():
    if not CSV.exists():
        raise FileNotFoundError("missing %s — run scripts/fetch_nba_seasons.py" % CSV)
    rows = []
    with CSV.open(newline="") as f:
        for r in csv.DictReader(f):
            rec = {"name": r["name"], "season": r["season"], "team": r["team"], "pos": r.get("pos") or ""}
            for k in FEATS:
                raw = r.get(k, "")
                rec[k] = float(raw) if raw not in ("", None) else None
            rows.append(rec)
    stats = {}
    for k in FEATS:
        vals = [r[k] for r in rows if r[k] is not None]
        mean = sum(vals) / len(vals)
        var = sum((v - mean) ** 2 for v in vals) / len(vals)
        stats[k] = (mean, math.sqrt(var) or 1.0)
    for r in rows:
        r["z"] = {k: 0.0 if r[k] is None else (r[k] - stats[k][0]) / stats[k][1] for k in FEATS}
    return rows, stats

_CACHE = None

def pool():
    global _CACHE
    if _CACHE is None:
        _CACHE = _load_pool()
    return _CACHE

def _z(profile, stats):
    out = {}
    for k in FEATS:
        v = profile[k]
        if v is None:
            out[k] = 0.0
        else:
            mean, sd = stats[k]
            out[k] = (v - mean) / sd
    return out

def _dist(a, b):
    num = 0.0
    den = 0.0
    for k in FEATS:
        w = WEIGHTS[k]
        num += w * (a[k] - b[k]) ** 2
        den += w
    return math.sqrt(num / den)

def _why(zp, zn):
    agreed = []
    for k, (hi, lo) in PHRASES.items():
        if abs(zp[k]) < 0.7 or abs(zp[k] - zn[k]) > 0.85:
            continue
        agreed.append((abs(zp[k]), hi if zp[k] > 0 else lo))
    agreed.sort(reverse=True)
    bits = [t for _, t in agreed[:3]]
    if len(bits) < 2:
        order = sorted(FEATS, key=lambda k: abs(zp[k]), reverse=True)[:3]
        bits = [PHRASES[k][0 if zp[k] >= 0 else 1] for k in order]
    return ", ".join(bits)

def _shown(profile):
    out = {}
    for k in SHOW:
        v = profile.get(k)
        out[k] = None if v is None else round(v, 4)
    return out

def comps_for(profile, rows, stats, n=3):
    """Closest seasons, one per NBA player. A second year of the same player is dropped."""
    z = _z(profile, stats)
    ranked = sorted(rows, key=lambda r: _dist(z, r["z"]))
    out = []
    seen = set()
    for r in ranked:
        if r["name"] in seen:
            continue
        seen.add(r["name"])
        d = _dist(z, r["z"])
        score = int(round(100 * math.exp(-(d * d) / (2 * SIGMA * SIGMA))))
        out.append({
            "name": r["name"],
            "season": r["season"],
            "team": r["team"],
            "pos": r["pos"],
            "score": score,
            "why": _why(z, r["z"]),
            "stats": _shown(r),
        })
        if len(out) == n:
            break
    return out

def attach_nba_comps(players, reg_games):
    """Add player['nba'] for every regular-season player. Other keys stay put."""
    rows, stats = pool()
    profiles = pact_profiles(reg_games)
    for p in players:
        info = profiles.get(p["player"])
        gp = info["gp"] if info else 0
        profile = info["profile"] if info else None
        if not profile:
            p["nba"] = {"gp": gp, "min": MIN_GP, "comps": []}
            continue
        p["nba"] = {
            "gp": gp,
            "min": MIN_GP,
            "you": _shown(profile),
            "comps": comps_for(profile, rows, stats),
        }
    return players
