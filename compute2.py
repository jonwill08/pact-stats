#!/usr/bin/env python3
"""Rebuild season data JSON from raw game files.
Usage: python3 compute2.py s1|s2|s3|s4
Reads games.json / games_s2.json / games_s3.json / games_s4.json, writes data2.json / data_s2.json / data_s3.json / data_s4.json.
A season whose games file does not exist yet (or is []) is computed as an empty season.
Also attaches NBA comps from knowledge/nba_seasons.csv (see nba_comps.py).
"""
import json, os, sys
from collections import defaultdict, Counter

SEASON = sys.argv[1] if len(sys.argv) > 1 else "s3"
SRC = {"s1": "games.json", "s2": "games_s2.json", "s3": "games_s3.json", "s4": "games_s4.json"}
OUT = {"s1": "data2.json", "s2": "data_s2.json", "s3": "data_s3.json", "s4": "data_s4.json"}
GM = json.load(open(SRC[SEASON])) if os.path.exists(SRC[SEASON]) else []
META = json.load(open("season_meta.json")).get(SEASON, {})   # crews, series, playoff labels (none yet for a new season)
POS = ["PG", "SG", "SF", "PF", "C"]
GR = {"A+": 4.3, "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0,
      "C-": 1.7, "D+": 1.3, "D": 1.0, "D-": 0.7, "F": 0.0}

def _sp(s):
    try:
        a, b = str(s).split("/")
        a = int(a) if a != "?" else 0
        b = int(b) if b != "?" else a
        return a, b
    except Exception:
        return 0, 0

def _sps(s):
    try:
        a, b = str(s).split("/"); return int(a), int(b)
    except Exception:
        return 0, 0

def _gs(p):
    fm, fa = _sp(p["fg"]); tm, ta = _sp(p["ft"])
    return p["pts"] + .4*fm - .7*fa - .4*(ta-tm) + .5*p["reb"] + p["stl"] + .7*p["ast"] + .7*p["blk"] - p["to"]

def _pie_ev(p):
    fm, fa = _sp(p["fg"]); tm, ta = _sp(p["ft"])
    return p["pts"] + fm + tm - fa - ta + .75*p["reb"] + p["ast"] + p["stl"] + .5*p["blk"] - p["to"]

def _poss(side):
    return sum(_sp(p["fg"])[1] + .44*_sp(p["ft"])[1] + p["to"] for p in side["players"])

def _grade(v):
    return min(GR, key=lambda k: (abs(GR[k]-v), -GR[k]))

# ---- game labels / keys ----
PO_IDS = set(META.get("playoff_ids", []))
PO_LABEL = {int(k): v for k, v in META.get("playoff_labels", {}).items()}
n = 0
for g in GM:
    g["playoff"] = g["id"] in PO_IDS
    if g["playoff"]:
        g["label"] = PO_LABEL.get(g["id"], "Playoffs"); g["key"] = "p%d" % g["id"]
    else:
        n += 1; g["label"] = "Game %d" % n; g["key"] = "g%d" % n
reg = [g for g in GM if not g["playoff"]]
po = [g for g in GM if g["playoff"]]

# ---- slot baselines (PIE+ and DRtg+) ----
_bg = list(reg)
if SEASON == "s3":
    _bg += [g for g in json.load(open("games_s2.json")) if g["id"] < 238]
elif SEASON not in ("s1", "s2"):
    # A new season borrows the slot averages of every earlier season until it has a real sample,
    # so PIE+ / DRtg+ are not measured against a flat default in the first weeks.
    _n = int(SEASON[1:])
    _bg += [g for k in sorted(SRC, key=lambda k: int(k[1:])) if int(k[1:]) < _n and os.path.exists(SRC[k]) for g in json.load(open(SRC[k]))]

def _slot_base(games):
    B = [[0.0, 0] for _ in range(5)]
    for g in games:
        if not g.get("full"): continue
        tot = sum(_pie_ev(p) for sd in g["sides"] for p in sd["players"]) or 1
        for sd in g["sides"]:
            for i, p in enumerate(sd["players"][:5]):
                if p.get("note") == "Graded out": continue
                B[i][0] += 100*_pie_ev(p)/tot; B[i][1] += 1
    return [b[0]/b[1] if b[1] else 10.0 for b in B]

def _slot_def(games):
    B = [[0.0, 0.0] for _ in range(5)]
    for g in games:
        if not g.get("full"): continue
        for si, sd in enumerate(g["sides"]):
            o = g["sides"][1-si]; ps = _poss(o)
            for i, (p, q) in enumerate(list(zip(sd["players"], o["players"]))[:5]):
                if p.get("note") == "Graded out": continue
                B[i][0] += q["pts"]; B[i][1] += ps
    return [b[0]/b[1] if b[1] else 0.18 for b in B]

SLOTB = _slot_base(_bg)
SLOTD = _slot_def(_bg)

# Matchup rules: player -> opponent slot he guards (0=PG..4=C), reported by teams.
MATCHUP_RULES = META.get("matchup_rules", {})

def _assign(side):
    a = list(range(len(side["players"])))
    for k, p in enumerate(side["players"]):
        t = MATCHUP_RULES.get(p["p"])
        if t is not None and t != k and t < len(a):
            j = a.index(t); a[j], a[k] = a[k], a[j]
    return a

# A man's usual: his regular-season games only (league rule, Dec 23 2026), so the board never moves once playoffs start.
_LOG = defaultdict(list)
for _g in reg:
    for _s in _g["sides"]:
        for _p in _s["players"]:
            if _p.get("note") != "Graded out":
                _LOG[_p["p"]].append((_g["id"], _p["pts"], _gs(_p)))
MSHRINK = 3

def league(games):
    gs = []; pts = 0; fga = 0; fta = 0
    for g in games:
        for sd in g["sides"]:
            for p in sd["players"]:
                if g.get("full"): gs.append(_gs(p))
                pts += p["pts"]; fga += _sp(p["fg"])[1]; fta += _sp(p["ft"])[1]
    return {"gs": sum(gs)/len(gs) if gs else None,
            "ts": 100*pts/(2*(fga+.44*fta)) if fga+fta else None}

def averages(games, pos=None, lgx=None):
    P = defaultdict(lambda: defaultdict(float)); teams = defaultdict(Counter); order = []
    for g in games:
        tot = sum(_pie_ev(p) for sd in g["sides"] for p in sd["players"]) or 1
        for si, s in enumerate(g["sides"]):
            o = g["sides"][1-si]
            _a = _assign(s)
            for r, p in enumerate(s["players"]):
                if pos is not None and r != pos: continue
                q = o["players"][_a[r]] if _a[r] < len(o["players"]) else o["players"][min(r, len(o["players"])-1)]
                if p["p"] not in P: order.append(p["p"])
                d = P[p["p"]]; teams[p["p"]][s["team"]] += 1
                d["gp"] += 1; d["w"] += s["pts"] > o["pts"]; d["grd"] += GR.get(p["g"], 2.0)
                for k in ("pts", "reb", "ast", "stl", "blk", "to"): d[k] += p[k]
                for k in ("fg", "tp", "ft"):
                    m, a = _sps(p[k]); d[k+"m"] += m; d[k+"a"] += a
                if not g.get("full"): d["part"] += 1
                else:
                    d["gs"] += _gs(p); d["pie"] += 100*_pie_ev(p)/tot; d["gsn"] += 1
                    d["xpie"] += SLOTB[min(r, 4)]
                d["opp"] += q["pts"]
                m, a = _sp(q["fg"]); d["ofgm"] += m; d["ofga"] += a
                if g.get("full") and p.get("note") != "Graded out":
                    _ps = _poss(o); d["dop"] += q["pts"]; d["dposs"] += _ps; d["dx"] += SLOTD[min(_a[r], 4)]*_ps
                    if q.get("note") != "Graded out":
                        _oth = [x for x in _LOG[q["p"]] if x[0] != g["id"]]
                        flag = 1 if _a[r] != r else 0
                        if len(_oth) >= 2:
                            _ep = sum(x[1] for x in _oth)/len(_oth); _eg = sum(x[2] for x in _oth)/len(_oth)
                            d["msum"] += q["pts"]-_ep; d["mgs"] += _gs(q)-_eg; d["mn"] += 1
                            d.setdefault("mlog", []).append([g.get("label", ""), o["team"], q["p"], q["pts"], q["fg"], round(_ep, 1), round(q["pts"]-_ep, 1), flag])
                        else:
                            d.setdefault("mlog", []).append([g.get("label", ""), o["team"], q["p"], q["pts"], q["fg"], None, None, flag])
    lg = lgx or league(games)
    out = []
    for name in order:
        d = P[name]; gp = d["gp"]
        pc = lambda m, a: round(100*m/a, 1) if a else None
        avg = lambda k: round(d[k]/gp, 1)
        tsa = 2*(d["fga"] + .44*d["fta"])
        tsr = 100*d["pts"]/tsa if tsa else None; ts = round(tsr, 1) if tsa else None
        gsr = d["gs"]/d["gsn"] if d["gsn"] else None; gs = round(gsr, 1) if d["gsn"] else None
        r = dict(player=name, team=teams[name].most_common(1)[0][0], teams=dict(teams[name]), gp=int(gp), w=int(d["w"]),
                 pts=avg("pts"), reb=avg("reb"), ast=avg("ast"), stl=avg("stl"), blk=avg("blk"), to=avg("to"),
                 fg=pc(d["fgm"], d["fga"]), tp=pc(d["tpm"], d["tpa"]), ft=pc(d["ftm"], d["fta"]),
                 fgma="%d/%d" % (d["fgm"], d["fga"]), tpma="%d/%d" % (d["tpm"], d["tpa"]), ftma="%d/%d" % (d["ftm"], d["fta"]),
                 opp=avg("opp"), net=round((d["pts"]-d["opp"])/gp, 1), ofg=pc(d["ofgm"], d["ofga"]), ofgma="%d/%d" % (d["ofgm"], d["ofga"]),
                 grd=_grade(d["grd"]/gp), partial=d["part"] > 0, gs=gs,
                 pie=round(d["pie"]/d["gsn"], 1) if d["gsn"] else None,
                 piep=round(100*d["pie"]/d["xpie"]) if d["xpie"] else None,
                 drtg=round(500*d["dop"]/d["dposs"], 1) if d["dposs"] else None,
                 drp=round(100*d["dx"]/max(d["dop"], 1)) if d["dposs"] else None,
                 mpm=round(d["msum"]/(d["mn"]+MSHRINK), 1) if d["mn"] else None,
                 mraw=round(d["msum"]/d["mn"], 1) if d["mn"] else None,
                 mgsd=round(d["mgs"]/d["mn"], 1) if d["mn"] else None,
                 msum=round(d["msum"], 2), mn=int(d["mn"]), mlog=d.get("mlog", []) if pos is None else [],
                 dop=d["dop"], dposs=round(d["dposs"], 2), dx=round(d["dx"], 3),
                 gsp=round(100*gsr/lg["gs"]) if gs is not None and lg["gs"] else None,
                 ts=ts, tsp=round(100*tsr/lg["ts"]) if ts is not None and lg["ts"] else None, lg={k: round(v, 1) if v is not None else None for k, v in lg.items()})
        out.append(r)
    return out

def standings(games):
    T = defaultdict(lambda: dict(w=0, l=0, pf=0, pa=0, gp=0, sw=0, sl=0))
    for g in games:
        a, b = g["sides"]
        for s, o in ((a, b), (b, a)):
            t = T[s["team"]]; t["gp"] += 1; t["pf"] += s["pts"]; t["pa"] += o["pts"]
            t["w" if s["pts"] > o["pts"] else "l"] += 1
    groups = defaultdict(list)
    for g in games:
        groups[(frozenset(s["team"] for s in g["sides"]), g.get("date"))].append(g)
    for gs in groups.values():
        w = Counter()
        for g in gs:
            a, b = g["sides"]; w[a["team"] if a["pts"] > b["pts"] else b["team"]] += 1
        t1, t2 = list({s["team"] for s in gs[0]["sides"]})
        if w[t1] != w[t2]:
            win, lose = (t1, t2) if w[t1] > w[t2] else (t2, t1)
            T[win]["sw"] += 1; T[lose]["sl"] += 1
    crews = META.get("crews", {})
    rows = [dict(team=t, crew=crews.get(t, ""), sw=v["sw"], sl=v["sl"], w=v["w"], l=v["l"], pf=v["pf"], pa=v["pa"], gp=v["gp"]) for t, v in T.items()]
    rows.sort(key=lambda r: (-r["w"], r["l"]))
    return rows

def series():
    out = []
    by = {g["id"]: g for g in GM}
    for s in META.get("series", []):
        gs = [by[i] for i in s["ids"] if i in by]
        w = Counter()
        for g in gs:
            a, b = g["sides"]; w[a["team"] if a["pts"] > b["pts"] else b["team"]] += 1
        out.append(dict(round=s["round"], keys=[g["key"] for g in gs], a=s["a"], b=s["b"], wa=w[s["a"]], wb=w[s["b"]]))
    return out

from recap import recap as _recap
for _g in GM:
    if _g.get("full"):
        _g["recap"] = _recap(_g)

LG = league(reg)
LGR = {k: round(v, 1) if v is not None else None for k, v in LG.items()}
data = dict(slotd=[round(500*x, 1) for x in SLOTD], slotb=[round(x, 1) for x in SLOTB],
            players=averages(reg, lgx=LG), po_players=averages(po) if po else [],
            by_pos={POS[i]: averages(reg, pos=i, lgx=LGR) for i in range(5)},
            po_by_pos={POS[i]: averages(po, pos=i, lgx={k: round(v, 1) for k, v in league(po).items()}) if po else [] for i in range(5)},
            games=GM, standings=standings(reg), series=series())
from nba_comps import attach_nba_comps
attach_nba_comps(data["players"], reg)
from playoff_runs import MIN_GAMES, playoff_runs
data["playoff_runs"] = playoff_runs(po, SEASON)
data["playoff_run_min"] = MIN_GAMES
# Season status from season_meta.json: regular season final, the commissioner's seeds, games never played.
data["final"] = bool(META.get("regular_season_final"))
data["seeds"] = META.get("seeds", [])
data["unplayed"] = META.get("unplayed", [])
data["matchup_rules"] = MATCHUP_RULES  # the site's award races assign matchups from the same list
data["playoff_note"] = META.get("playoff_note", "")
json.dump(data, open(OUT[SEASON], "w"))
print(SEASON, len(reg), "reg games,", len(po), "playoff games,", len(data["players"]), "players")
