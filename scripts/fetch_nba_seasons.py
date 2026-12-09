#!/usr/bin/env python3
"""Refresh knowledge/nba_seasons.csv from Basketball-Reference.

One polite pass over NBA season pages, 1979-80 through the latest season that
is published. Not used by the site build. Run it by hand when you want a
newer pool:

    python3 scripts/fetch_nba_seasons.py

Source: https://www.basketball-reference.com/leagues/
Player counting totals and team counting totals. Rates (share of team
production while on the floor, shooting, assist-to-turnover) are derived
here and stored so compute2.py does not hit the network.
"""
import csv, sys, time
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "knowledge" / "nba_seasons.csv"
UA = "pact-stats/1.0 (league stats comp pool; polite seasonal refresh; +https://github.com/jonwill08/pact-stats)"
DELAY = 2.5
# Ending year of the season. 1980 = 1979-80, the first 3-point season.
FIRST = 1980
LAST = 2026
MIN_G = 50
MIN_MPG = 15

class TableGrab(HTMLParser):
    def __init__(self, table_id):
        super().__init__()
        self.table_id = table_id
        self.in_table = False
        self.depth = 0
        self.in_cell = False
        self.cell = ""
        self.href = ""
        self.row = []
        self.rows = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table" and a.get("id") == self.table_id:
            self.in_table = True
            self.depth = 1
            return
        if not self.in_table:
            return
        if tag == "table":
            self.depth += 1
        if tag == "tr":
            self.row = []
        if tag in ("td", "th"):
            self.in_cell = True
            self.cell = ""
            self.href = ""
        if tag == "a" and self.in_cell and a.get("href") and not self.href:
            self.href = a["href"]
    def handle_endtag(self, tag):
        if not self.in_table:
            return
        if tag in ("td", "th") and self.in_cell:
            self.row.append((self.cell.strip().replace("\xa0", " "), self.href))
            self.in_cell = False
        if tag == "tr" and self.row:
            self.rows.append(self.row)
        if tag == "table":
            self.depth -= 1
            if self.depth <= 0:
                self.in_table = False
    def handle_data(self, data):
        if self.in_cell:
            self.cell += data

def fetch(url):
    req = Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    for attempt in range(4):
        try:
            with urlopen(req, timeout=60) as res:
                if res.status != 200:
                    raise RuntimeError("HTTP %s" % res.status)
                return res.read().decode("utf-8", "replace")
        except Exception as e:
            wait = 8 * (attempt + 1)
            print("  retry", url, e, "in", wait, "s", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError("failed " + url)

def table(html, table_id):
    p = TableGrab(table_id)
    p.feed(html)
    if not p.rows:
        return []
    header = [c[0] for c in p.rows[0]]
    out = []
    for row in p.rows[1:]:
        if not row or row[0][0] in ("Rk", "") or (len(row) > 1 and row[1][0] in ("Player", "Team")):
            continue
        rec = {}
        for i, (text, href) in enumerate(row):
            if i < len(header):
                rec[header[i]] = text
                if href:
                    rec[header[i] + "_href"] = href
        out.append(rec)
    return out

def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0

def abbr(href):
    # /teams/DAL/2024.html
    parts = (href or "").split("/")
    if len(parts) >= 3 and parts[1] == "teams":
        return parts[2]
    return ""

def season_label(end_year):
    return "%d-%02d" % (end_year - 1, end_year % 100)

def main():
    rows = []
    for end in range(FIRST, LAST + 1):
        label = season_label(end)
        print(label, flush=True)
        try:
            players_html = fetch("https://www.basketball-reference.com/leagues/NBA_%d_totals.html" % end)
        except Exception as e:
            print("  skip players", e, file=sys.stderr)
            continue
        time.sleep(DELAY)
        try:
            teams_html = fetch("https://www.basketball-reference.com/leagues/NBA_%d.html" % end)
        except Exception as e:
            print("  skip teams", e, file=sys.stderr)
            continue
        time.sleep(DELAY)
        teams = {}
        for t in table(teams_html, "totals-team"):
            code = abbr(t.get("Team_href", ""))
            if not code:
                continue
            teams[code] = t
        # Stints, skipping the combined TOT line. Shares use that stint's team.
        stints = {}
        for p in table(players_html, "totals_stats"):
            team = p.get("Team") or ""
            if team in ("", "TOT"):
                continue
            name = (p.get("Player") or "").rstrip("*")
            if not name or team not in teams:
                continue
            key = name
            stints.setdefault(key, []).append(p)
        kept = 0
        for name, parts in stints.items():
            g = sum(num(p.get("G")) for p in parts)
            mp = sum(num(p.get("MP")) for p in parts)
            if g < MIN_G or mp / g < MIN_MPG:
                continue
            fg = sum(num(p.get("FG")) for p in parts)
            fga = sum(num(p.get("FGA")) for p in parts)
            tp = sum(num(p.get("3P")) for p in parts)
            tpa = sum(num(p.get("3PA")) for p in parts)
            fta = sum(num(p.get("FTA")) for p in parts)
            ast = sum(num(p.get("AST")) for p in parts)
            tov = sum(num(p.get("TOV")) for p in parts)
            shares = {k: 0.0 for k in ("pts", "reb", "ast", "stl", "blk", "to")}
            wmp = 0.0
            best = max(parts, key=lambda p: num(p.get("MP")))
            for p in table_parts(parts, teams, shares):
                wmp += p
            if wmp <= 0 or fga <= 0:
                continue
            for k in shares:
                shares[k] /= wmp
            pos = best.get("Pos") or ""
            rows.append({
                "name": name,
                "season": label,
                "team": best.get("Team") or "",
                "pos": pos.split("-")[0],
                "g": int(g),
                "mpg": round(mp / g, 1),
                "pts": round(shares["pts"], 4),
                "reb": round(shares["reb"], 4),
                "ast": round(shares["ast"], 4),
                "stl": round(shares["stl"], 4),
                "blk": round(shares["blk"], 4),
                "to": round(shares["to"], 4),
                "fg": round(fg / fga, 4),
                "tp": round(tp / tpa, 4) if tpa >= 20 else "",
                "tpr": round(tpa / fga, 4),
                "ftr": round(fta / fga, 4),
                "ato": round(ast / max(tov, 1), 3),
            })
            kept += 1
        print("  ", kept, "player-seasons", flush=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fields = ["name", "season", "team", "pos", "g", "mpg", "pts", "reb", "ast", "stl", "blk", "to", "fg", "tp", "tpr", "ftr", "ato"]
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    print("wrote", OUT, len(rows))

def table_parts(parts, teams, shares):
    """Yield minutes for each stint after adding its minute-weighted shares."""
    for p in parts:
        team = teams.get(p.get("Team") or "")
        mp = num(p.get("MP"))
        if not team or mp <= 0:
            continue
        tmp = num(team.get("MP"))
        if tmp <= 0:
            continue
        # Share of team production per minute on the floor.
        # Team MP is the sum of five players, so game-clock minutes are MP/5.
        clock = tmp / 5.0
        mapping = (
            ("pts", "PTS", "PTS"),
            ("reb", "TRB", "TRB"),
            ("ast", "AST", "AST"),
            ("stl", "STL", "STL"),
            ("blk", "BLK", "BLK"),
            ("to", "TOV", "TOV"),
        )
        for key, pk, tk in mapping:
            tstat = num(team.get(tk))
            if tstat <= 0:
                continue
            shares[key] += mp * ((num(p.get(pk)) / mp) / (tstat / clock))
        yield mp

if __name__ == "__main__":
    main()
