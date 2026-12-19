"""Graphics from computed games and the site's canonical story and board selectors."""
from __future__ import annotations
import json
import re
import subprocess
from pathlib import Path
from .payloads import game_payload, ranking_payload, tx_payload

def load_json(path: Path):
    return json.loads(path.read_text())

def computed_data(root: Path, season: str):
    path = root / ("data2.json" if season == "1" else f"data_s{season}.json")
    return load_json(path) if path.is_file() else {}

def canonical_data(root: Path):
    return json.loads(subprocess.check_output(
        ["node", "--experimental-strip-types", "scripts/graphics-data.mjs"], cwd=root, text=True))

def site_events(root: Path, canonical=None):
    canonical = canonical if canonical is not None else canonical_data(root)
    league = load_json(root / "league.json")
    events = []
    for season, info in canonical.items():
        data = computed_data(root, season)
        games = data.get("games") or []
        logged = sum(not g.get("playoff") for g in games)
        official = league["seasons"].get(season, {})
        champion = official.get("champion")
        final = next((s for s in data.get("series", []) if re.match(r"^finals?\b", s.get("round", ""), re.I)), None)
        final_key = final["keys"][-1] if champion and final and final.get("keys") else None
        for g in games:
            series = None
            for row in data.get("series", []):
                if g["key"] not in row.get("keys", []):
                    continue
                # Series score at the time of this game, not the eventual result.
                wa = wb = 0
                keys = row["keys"][:row["keys"].index(g["key"])+1]
                for key in keys:
                    match = next((x for x in games if x["key"]==key), None)
                    if match and len(match.get("sides", [])) == 2:
                        a,b = match["sides"]
                        if a["pts"] == b["pts"]: continue
                        win = a["team"] if a["pts"] > b["pts"] else b["team"]
                        wa += win == row["a"]
                        wb += win == row["b"]
                series = {**row, "wa":wa,"wb":wb}
                break
            payload = game_payload(g, season=season, games_logged=logged, series=series)
            events.append({"id":f"game-s{season}-{g['key']}","payload":payload})
            if final_key == g["key"]:
                sides = g["sides"]
                winner = max(sides,key=lambda s:s["pts"])
                if winner["team"] == champion and sides[0]["pts"] != sides[1]["pts"]:
                    champ = game_payload(g,season=season,games_logged=logged,series=series,championship=True)
                    events.append({"id":f"champ-s{season}","payload":champ})
        for kind, board in info["boards"].items():
            events.append({"id":f"{kind}-s{season}","payload":ranking_payload(board,variant=kind)})
        awards = [{"name": name, "value": a["award"]} for a in official.get("awards", [])
                  for name in (a.get("players") or ([a["team"]] if a.get("team") else []))]
        if awards:
            events.append({"id":f"awards-s{season}","payload":ranking_payload({"season":season,"started":True,"games":logged,"title":"Official Awards · Highlights","rows":awards},variant="awards")})
        for tx in info["transactions"]:
            payload = tx_payload(tx,season=season)
            # This is the existing published story summary, not a fresh interpretation of terms.
            payload["deal"] = ""
            events.append({"id":tx["id"],"payload":payload})
    return events
