"""Unit tests for 7-draw retention and auto-cleanup in scraper.py."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import scraper


def _make_draw(draw_date: str, idx: int) -> dict:
    return {
        "drawCode": f"KL-{idx:02d}",
        "lotteryName": "SAMRUDHI",
        "drawDate": draw_date,
        "pdfUrl": f"https://result.keralalotteries.com/viewlotisresult.php?drawserial={75400 + idx}",
        "updatedAt": f"{draw_date}T11:15:00Z",
        "prizes": [
            {
                "tier": "1st Prize",
                "amount": 10000000,
                "matchType": "full",
                "numbers": [f"KA {100000 + idx}"],
            }
        ],
    }


def test_retention_prunes_files_older_than_7_draws(tmp_path: Path, monkeypatch) -> None:
    results_dir = tmp_path / "results"
    results_dir.mkdir(parents=True)
    latest_path = tmp_path / "latest.json"

    dates = [f"2026-12-{day:02d}" for day in range(1, 11)]
    for idx, d in enumerate(dates, start=1):
        (results_dir / f"{d}.json").write_text(
            json.dumps(_make_draw(d, idx)),
            encoding="utf-8",
        )

    monkeypatch.setattr(scraper, "RESULTS_DIR", results_dir)
    monkeypatch.setattr(scraper, "LATEST_JSON_PATH", latest_path)

    changed = scraper.rebuild_latest_index()
    assert changed is True

    remaining_files = sorted(p.name for p in results_dir.glob("*.json"))
    assert remaining_files == [f"2026-12-{day:02d}.json" for day in range(4, 11)]

    latest_data = json.loads(latest_path.read_text(encoding="utf-8"))
    assert latest_data["latest"]["drawDate"] == "2026-12-10"
    assert len(latest_data["history"]) == scraper.MAX_RETENTION_DRAWS
    assert [h["drawDate"] for h in latest_data["history"]] == [
        f"2026-12-{day:02d}" for day in range(10, 3, -1)
    ]
