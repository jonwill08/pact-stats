"""Pick verified events for the website graphic set. Keys match compute2.py."""

from __future__ import annotations

import json
import math
from pathlib import Path

from .payloads import game_payload, ranking_payload, tx_payload
from .rank_math import build_board

CHAMPIONS = {"1": "Team Tone", "2": "Team EJ", "3": "Team Algorithm"}
TX_KEEP = ("signed", "trade", "re-signed", "extension", "released", "option")


def load_json(path: Path):
    return json.loads(path.read_text())


def _meta(root: Path, season: str) -> dict:
    sm = root / "season_meta.json"
    if not sm.is_file():
        return {}
    return load_json(sm).get(f"s{season}") or {}


def assign_keys(games: list[dict], season: str, root: Path) -> list[dict]:
    """Same labeling as compute2.py: regular g1..gN, playoffs p{id}."""
    block = _meta(root, season)
    labels = {int(k): v for k, v in (block.get("playoff_labels") or {}).items()}
    po_ids = {int(x) for x in (block.get("playoff_ids") or [])}
    n = 0
    out = []
    for raw in games:
        g = dict(raw)
        gid = int(g.get("id") or 0)
        if gid in po_ids:
            g["playoff"] = True
            g["label"] = labels.get(gid, "Playoffs")
            g["key"] = f"p{gid}"
        else:
            n += 1
            g["playoff"] = False
            g["label"] = f"Game {n}"
            g["key"] = f"g{n}"
        out.append(g)
    return out


def computed_data(root: Path, season: str) -> dict | None:
    path = root / ("data2.json" if season == "1" else f"data_s{season}.json")
    return load_json(path) if path.is_file() else None


def list_games(root: Path, season: str) -> list[dict]:
    data = computed_data(root, season)
    if data and data.get("games"):
        return list(data["games"])
    name = "games.json" if season == "1" else f"games_s{season}.json"
    path = root / name
    if not path.is_file():
        return []
    return assign_keys(load_json(path), season, root)


class _Blob:
    def __init__(self, seasons: dict[str, dict]):
        self._s = seasons
        nums = [s for s in seasons if s.isdigit()]
        self.current = max(nums, key=int) if nums else "1"

    def seasons(self):
        return sorted(self._s, key=lambda s: int(s) if str(s).isdigit() else 0)

    def games(self, s):
        return (self._s.get(str(s)) or {}).get("games") or []

    def standings(self, s):
        return (self._s.get(str(s)) or {}).get("standings") or []

    def season(self, s):
        return self._s.get(str(s)) or {}


def league_blob(root: Path) -> _Blob:
    seasons = {}
    for s in ("1", "2", "3", "4"):
        data = computed_data(root, s)
        if data:
            seasons[s] = data
        else:
            seasons[s] = {"games": list_games(root, s), "standings": [], "players": []}
    return _Blob(seasons)


def series_for(root: Path, season: str, game: dict) -> dict | None:
    block = _meta(root, season)
    gid = game.get("id")
    by_id = {g.get("id"): g for g in list_games(root, season)}
    for row in block.get("series") or []:
        ids = row.get("ids") or []
        if gid not in ids:
            continue
        wa = wb = 0
        for i in ids:
            g = by_id.get(i)
            if not g or len(g.get("sides") or []) < 2:
                continue
            a, b = g["sides"]
            winner = a["team"] if a["pts"] > b["pts"] else b["team"]
            if winner == row.get("a"):
                wa += 1
            elif winner == row.get("b"):
                wb += 1
        return {"round": row.get("round") or "Playoffs", "wa": wa, "wb": wb, "a": row.get("a"), "b": row.get("b")}
    return None


def qualify_min(data: dict) -> int:
    games = [g for g in (data.get("games") or []) if not g.get("playoff")]
    teams = {s.get("team") for g in games for s in (g.get("sides") or []) if s.get("team")}
    if not teams:
        return 1
    avg = 2 * len(games) / len(teams)
    return max(1, math.ceil(avg / 2 - 1e-9))


def award_payloads(data: dict, season: str, logged: int) -> list[dict]:
    qa = qualify_min(data)
    players = [p for p in (data.get("players") or []) if (p.get("gp") or 0) >= qa and p.get("gs") is not None]
    stand = {t["team"]: t for t in data.get("standings") or []}

    def wp(team: str) -> float:
        st = stand.get(team)
        gp = (st.get("w", 0) + st.get("l", 0)) if st else 0
        return (st["w"] / gp) if st and gp else 0.5

    mvp = sorted(players, key=lambda p: -((p.get("gs") or 0) + 4 * (wp(p.get("team") or "") - 0.5)))
    dpoy = sorted(players, key=lambda p: -((p.get("stl") or 0) + (p.get("blk") or 0) + 0.25 * (p.get("reb") or 0)))
    out = []
    if mvp:
        rows = []
        for i, p in enumerate(mvp[:8], 1):
            v = (p.get("gs") or 0) + 4 * (wp(p.get("team") or "") - 0.5)
            rows.append({"name": p["player"], "team": p.get("team") or "", "rank": i, "value": f"{v:.1f}"})
        out.append({"id": f"mvp-s{season}", "payload": ranking_payload({"season": season, "started": True, "games": logged, "title": "MVP Ladder", "rows": rows}, variant="mvp")})
    if dpoy:
        rows = [{"name": p["player"], "team": p.get("team") or "", "rank": i, "value": f"{(p.get('stl') or 0) + (p.get('blk') or 0):.1f}"} for i, p in enumerate(dpoy[:8], 1)]
        out.append({"id": f"dpoy-s{season}", "payload": ranking_payload({"season": season, "started": True, "games": logged, "title": "DPOY Ladder", "rows": rows}, variant="dpoy")})
    awards = []
    for a in data.get("awards") or []:
        names = a.get("w") or a.get("players") or []
        if isinstance(names, list) and names and isinstance(names[0], list):
            names = [n[0] for n in names]
        for name in names:
            if isinstance(name, str):
                awards.append({"name": name, "value": a.get("name") or a.get("award") or "Award"})
    if awards:
        out.append({"id": f"awards-s{season}", "payload": ranking_payload({"season": season, "started": True, "games": logged, "title": "Official Awards", "rows": awards[:10]}, variant="awards")})
    return out


def site_events(root: Path) -> list[dict]:
    events = []
    blob = league_blob(root)
    for season in ("3", "2", "1"):
        games = list_games(root, season)
        logged = sum(1 for g in games if not g.get("playoff"))
        finals = [g for g in games if g.get("playoff") and "final" in str(g.get("label") or "").lower()]
        recent = [g for g in games if not g.get("playoff")][-3:]
        seen: set[tuple] = set()
        for g in ([finals[-1]] if finals else []) + recent:
            key = (season, g.get("id"))
            if key in seen:
                continue
            seen.add(key)
            series = series_for(root, season, g) if g.get("playoff") else None
            is_champ = bool(finals and g is finals[-1])
            payload = game_payload(g, season=season, games_logged=logged, series=series, championship=is_champ)
            events.append({"id": f"game-s{season}-{g.get('key')}", "payload": payload})
        if CHAMPIONS.get(season) and games:
            last = finals[-1] if finals else games[-1]
            payload = game_payload(last, season=season, games_logged=logged, series=series_for(root, season, last), championship=True)
            events.append({"id": f"champ-s{season}", "payload": payload})
        board = build_board(blob, season)
        if board.get("started"):
            events.append({"id": f"power-s{season}", "payload": ranking_payload({**board, "title": "Power Rankings"}, variant="power")})
        data = computed_data(root, season) or {}
        events.extend(award_payloads(data, season, logged))
    moves = root / "league_moves.json"
    if moves.is_file():
        wanted: dict[str, dict] = {}
        for row in reversed(load_json(moves).get("TX") or []):
            k = str(row.get("type") or "").lower()
            if k not in TX_KEEP or k in wanted:
                continue
            wanted[k] = row
            if len(wanted) >= 6:
                break
        for k, row in wanted.items():
            events.append({"id": f"tx-{k}", "payload": tx_payload(row, season="4")})
    return events
