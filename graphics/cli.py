"""Render example and site graphics from verified source files."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .catalog import site_events
from .payloads import game_payload, ranking_payload, tx_payload
from .templates import render_png, SIZES
from .payloads import alt_text


def write_png(path: Path, payload: dict, size: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(render_png(payload, size))


def sample_payloads() -> list[dict]:
    long = "XxSuperLongGamertagName12345Xx"
    game = {
        "id": 999,
        "key": "g999",
        "label": "Finals G7",
        "date": "Dec 19",
        "playoff": True,
        "sides": [
            {
                "team": "Team Cut",
                "pts": 141,
                "players": [
                    {"p": long, "pts": 52, "reb": 11, "ast": 9, "stl": 3, "blk": 1, "to": 2, "fg": "20/28", "ft": "8/8"},
                    {"p": "Role", "pts": 8, "reb": 2, "ast": 1, "stl": 0, "blk": 0, "to": 1, "fg": "3/9", "ft": "0/0"},
                ],
            },
            {
                "team": "Team Phantom",
                "pts": 12,
                "players": [
                    {"p": "Quiet", "pts": 12, "reb": None, "ast": 0, "stl": None, "blk": None, "to": 4, "fg": "5/18", "ft": "0/0"},
                ],
            },
        ],
        "recap": f"{long} posts 52 points as Cut routs Phantom 141–12.",
    }
    return [
        game_payload(game, season="3", games_logged=56, series={"round": "Finals", "wa": 3, "wb": 1}, championship=True),
        tx_payload({"type": "Signed", "team": "Team Cut", "who": [long], "note": "Cut signs them to 2 years + a player option.", "d": "Dec 17"}, season="4"),
        tx_payload({"type": "Trade", "team": "Team Algorithm", "who": ["IvFlight", "B Evans 4"], "note": "Algorithm sends IvFlight to Team Vee for B Evans 4.", "d": "Dec 11", "teams": ["Team Algorithm", "Team Vee"]}, season="4"),
        ranking_payload({"season": "3", "started": True, "games": 56, "rows": [
            {"team": "Team Algorithm", "rank": 1, "record": "12–2", "move": 1},
            {"team": "Team Cut", "rank": 2, "record": "10–4", "move": -1},
        ], "title": "Power Rankings"}, variant="power"),
        ranking_payload({"season": "3", "started": True, "games": 56, "title": "MVP Ladder", "rows": [
            {"name": "JohnnyNoHands", "team": "Team Algorithm", "rank": 1, "value": "18.4"},
            {"name": long, "team": "Team Cut", "rank": 2, "value": "15.1"},
        ]}, variant="mvp"),
        ranking_payload({"season": "3", "started": True, "games": 56, "title": "DPOY Ladder", "rows": [
            {"name": "DreLimitz-", "team": "Team Tone", "rank": 1, "value": "3.2"},
        ]}, variant="dpoy"),
        ranking_payload({"season": "3", "ready": True, "games": 56, "up": [{"name": "JohnnyNoHands", "note": "Game Score 14.1 → 19.8"}], "down": [{"name": "Quiet", "note": "Margin slipped 8 → 1"}]}, variant="stock"),
        ranking_payload({"season": "3", "ready": True, "games": 56, "items": ["Team Vee is 9–5 and 3 in the table, but only No. 6 in reconstructed Power Rankings."]}, variant="fraud"),
        ranking_payload({"season": "3", "started": True, "games": 56, "title": "Official Awards", "rows": [
            {"name": "JohnnyNoHands", "value": "MVP"},
            {"name": "JohnnyNoHands", "value": "Finals MVP"},
        ]}, variant="awards"),
        ranking_payload({"season": "3", "started": True, "games": 56, "title": "Milestones", "rows": [
            {"name": "IICertifiedII", "value": "500 career points"},
        ]}, variant="milestones"),
    ]


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Render Pact Elite graphics from verified data")
    p.add_argument("--root", type=Path, default=Path("."))
    p.add_argument("--out", type=Path, default=Path("web/public/graphics"))
    p.add_argument("--examples", type=Path, default=None, help="Also write named examples (store or local folder)")
    p.add_argument("--site", action="store_true", help="Render the website catalog from league files")
    args = p.parse_args(argv)
    index = {"items": []}
    payloads = sample_payloads()
    names = ["championship", "signing", "trade", "power", "mvp", "dpoy", "stock", "fraud", "awards", "milestones"]
    example_dir = args.examples
    for name, payload in zip(names, payloads):
        for size in SIZES:
            dest = args.out / size / f"example-{name}.png"
            write_png(dest, payload, size)
            if example_dir:
                write_png(example_dir / size / f"{name}.png", payload, size)
        index["items"].append({"id": f"example-{name}", "kind": payload["kind"], "alt": alt_text(payload),
                               "poster": f"graphics/poster/example-{name}.png",
                               "preview": f"graphics/preview/example-{name}.png"})
    if args.site:
        for event in site_events(args.root):
            payload = event["payload"]
            for size in SIZES:
                write_png(args.out / size / f"{event['id']}.png", payload, size)
            index["items"].append({
                "id": event["id"],
                "kind": payload["kind"],
                "season": payload.get("season"),
                "key": payload.get("key"),
                "alt": alt_text(payload),
                "poster": f"graphics/{ 'poster' }/{event['id']}.png",
                "preview": f"graphics/preview/{event['id']}.png",
            })
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "index.json").write_text(json.dumps(index, indent=2) + "\n")
    print(f"wrote {len(index['items'])} graphics to {args.out}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
