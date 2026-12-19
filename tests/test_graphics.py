"""Graphics engine: sizes, verified data only, fallbacks, duplicate policy."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from graphics.announce import already_sent, announcement_key, is_backfill, record_sent, should_announce
from graphics.payloads import game_payload, game_score, ranking_payload, tx_payload
from graphics.templates import SIZES, render_png

ROOT = Path(__file__).resolve().parents[1]


def box(name="Star", pts=30, reb=10, ast=8, **kw):
    row = {"p": name, "pts": pts, "reb": reb, "ast": ast, "stl": 1, "blk": 1, "to": 2, "fg": "12/20", "ft": "4/4"}
    row.update(kw)
    return row


def game(**kw):
    g = {
        "id": 31,
        "key": "g31",
        "label": "Finals G2",
        "date": "Dec 15",
        "playoff": True,
        "sides": [
            {"team": "Team Algorithm", "pts": 72, "players": [box("JohnnyNoHands", 28, 12, 9), box("Helper", 10, 4, 3)]},
            {"team": "Team Cut", "pts": 61, "players": [box("Ace", 22, 5, 4)]},
        ],
    }
    g.update(kw)
    return g


def test_sizes_and_png_headers():
    payload = game_payload(game(), season="3", games_logged=56, championship=True)
    for size, (w, h) in SIZES.items():
        raw = render_png(payload, size)
        assert raw[:8] == b"\x89PNG\r\n\x1a\n"
        from PIL import Image
        from io import BytesIO
        im = Image.open(BytesIO(raw))
        assert im.size == (w, h)


def test_long_gamertag_and_blowout_score():
    g = game()
    g["sides"][0]["players"][0]["p"] = "XxThisGamertagIsWayTooLongForOneLine12345Xx"
    g["sides"][0]["pts"] = 150
    g["sides"][1]["pts"] = 7
    payload = game_payload(g, season="3", games_logged=12)
    render_png(payload, "poster")
    render_png(payload, "preview")


def test_missing_team_logo_and_optional_stats():
    g = game()
    g["sides"][1]["team"] = "Team Phantom"
    g["sides"][1]["players"] = [{"p": "Quiet", "pts": 7, "reb": 1, "ast": 0, "to": 2, "fg": "3/11", "ft": "1/2"}]
    payload = game_payload(g, season="3", games_logged=4)
    assert payload["potg"]["name"] == "JohnnyNoHands"
    render_png(payload, "preview")


def test_transaction_kinds_use_confirmed_deal_only():
    sign = tx_payload({"type": "Signed", "team": "Team Cut", "who": ["CashoutAC"], "note": "2 years + a player option."}, season="4")
    assert sign["deal"] == "" and "2 years" in sign["note"]
    trade = tx_payload({"type": "Trade", "team": "Team Mace", "who": ["A", "B"], "note": "Mace sends A to Team Vee for B."}, season="4")
    assert trade["deal"] == ""
    render_png(sign, "poster")
    render_png(trade, "preview")


def test_rankings_need_logged_games():
    with pytest.raises(ValueError):
        ranking_payload({"season": "4", "started": False, "rows": [], "reason": "No logged games"})
    board = ranking_payload({"season": "3", "started": True, "games": 56, "rows": [{"team": "Team Algorithm", "rank": 1, "record": "12–2"}]}, variant="power")
    render_png(board, "poster")


def test_game_score_matches_box_formula():
    p = box(pts=20, reb=10, ast=5, stl=2, blk=1, to=3, fg="8/16", ft="2/2")
    assert game_score(p) == pytest.approx(20 + 0.4 * 8 - 0.7 * 16 - 0.4 * 0 + 5 + 2 + 3.5 + 0.7 - 3)


def test_announce_defaults_off_and_skips_backfill_and_duplicates():
    env = {}
    key = announcement_key("game", "3", 31)
    change = {"kind": "add_game"}
    assert should_announce(change, committed=True, key=key, env=env) is False
    env = {"GRAPHICS_ANNOUNCE": "1"}
    assert should_announce(change, committed=False, key=key, env=env) is False
    assert should_announce({"args": {"header": "Backfill"}}, committed=True, key=key, env=env) is False
    assert is_backfill({"backfill": True})
    state = record_sent({}, key)
    assert already_sent(state, key)
    assert should_announce(change, committed=True, key=key, state=state, env=env) is False
    assert should_announce(change, committed=True, key=key, state={}, env=env) is True


def test_render_failure_is_visible():
    with pytest.raises(ValueError):
        render_png({"kind": "game", "sides": []}, "poster")


def test_site_catalog_from_verified_files():
    from graphics.catalog import site_events
    events = site_events(ROOT)
    kinds = {e["payload"]["kind"] for e in events}
    assert "championship" in kinds or "game" in kinds
    assert any(e["id"].startswith("tx-") for e in events)
    ids = {e["id"] for e in events}
    assert any(i.startswith("game-s3-p") for i in ids), ids
    assert "power-s3" in ids
    champs = [e for e in events if e["id"].startswith("champ-")]
    assert champs
    render_png(champs[0]["payload"], "preview")


def test_catalog_graphics_match_real_games_and_story_ids():
    from graphics.catalog import canonical_data,site_events
    canonical=canonical_data(ROOT)
    events=site_events(ROOT,canonical)
    ids=[e["id"] for e in events]
    assert len(set(ids))==len(ids)
    for e in events:
        p=e["payload"]
        if e["id"].startswith("game-"):
            assert p["kind"] != "championship"
        if e["id"].startswith("tx-"):
            tx=next(t for t in canonical[p["season"]]["transactions"] if t["id"]==e["id"])
            assert p["who"]==tx["who"] and p["note"]==tx["note"]
        if p["kind"] in ("mvp","dpoy","power"):
            assert p["rows"]==canonical[p["season"]]["boards"][p["kind"]]["rows"]
    assert not any(e["id"].startswith("example-") for e in events)


def test_broadcast_palette_and_analysis_templates():
    from graphics import brand
    from graphics.templates import render
    from graphics.canvas import load_mark

    assert brand.logo_path(None).name == "pact-elite-logo.png"
    assert load_mark(None, (82, 82)).getbbox()
    payloads = [
        {"kind": "stock", "season_label": "Season 3", "games_logged": 50,
         "up": [{"kind": "team", "name": "Team Cut", "delta": 24,
                 "note": "Point differential moved 1.3 → 25.3", "sample": "3 vs prior 3"}] * 6,
         "down": [{"kind": "player", "name": "VeryLongGamertag0123456789", "delta": -7.4,
                   "note": "Game Score slid 15.1 → 7.7"}] * 6},
        {"kind": "fraud", "season_label": "Season 3", "games_logged": 50,
         "rows": ["Star: Star averages 16.3 points on Team Tre across 10 games. · Across teams, when Star is in the logged box, their teams are 3–7. · True shooting 59.1 percent."] * 3},
        {"kind": "power", "season_label": "Season 3", "games_logged": 50,
         "rows": [{"team": "Team Cut", "rank": i, "record": "7–7"} for i in range(1, 9)]},
        tx_payload({"type": "Trade", "team": "Team Cut", "who": ["A", "B"], "note": "Recorded trade."}, season="4"),
    ]
    for payload in payloads:
        for size in SIZES:
            frame = render(payload, size)
            assert frame.img.getpixel((0, 0)) == brand.NAVY == (0, 32, 72)
            assert frame.img.getpixel((0, 135 if size == "preview" else 203)) == brand.ICE
            assert frame.img.getpixel((0, frame.h - 1)) == brand.WHITE
