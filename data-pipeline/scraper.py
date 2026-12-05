"""Automated scraper & multi-day backfill for official Kerala State Lottery PDFs."""

from __future__ import annotations

import json
import logging
import re
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

import requests
import urllib3
from bs4 import BeautifulSoup

from parser import parse_pdf_bytes
from schema import SchemaValidationError, validate_draw_result, validate_latest_index

PRIMARY_URL = "https://www.lotteryagent.kerala.gov.in/result/public/"
SECONDARY_URL = "https://result.keralalotteries.com/"

ROOT_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT_DIR / "public"
RESULTS_DIR = PUBLIC_DIR / "results"
LATEST_JSON_PATH = PUBLIC_DIR / "latest.json"

REQUEST_TIMEOUT = 25
MAX_RETRIES = 3
MAX_RETENTION_DRAWS = 7

ROW_DATE_RE = re.compile(r"\b(\d{2})[/\-.](\d{2})[/\-.](\d{4})\b")

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("k-lottery-scraper")


def _fetch_with_retries(url: str, max_retries: int = MAX_RETRIES) -> requests.Response:
    """Fetch a URL with exponential backoff and graceful SSL chain fallback."""
    headers = {"User-Agent": USER_AGENT}
    last_exc: Exception | None = None

    for attempt in range(max_retries):
        try:
            resp = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT, verify=True)
            resp.raise_for_status()
            return resp
        except requests.exceptions.SSLError as ssl_err:
            logger.warning("SSL verification issue for %s: %s. Retrying without strict chain.", url, ssl_err)
            urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
            try:
                resp = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT, verify=False)
                resp.raise_for_status()
                return resp
            except Exception as inner_exc:
                last_exc = inner_exc
        except Exception as exc:
            last_exc = exc

        if attempt < max_retries - 1:
            sleep_s = 2 ** (attempt + 1)
            logger.info("Retry %d/%d for %s in %ds...", attempt + 1, max_retries, url, sleep_s)
            time.sleep(sleep_s)

    raise RuntimeError(f"Failed to fetch {url} after {max_retries} attempts: {last_exc}")


def _parse_row_date(text: str) -> str | None:
    """Extract DD/MM/YYYY date from a table row and return YYYY-MM-DD."""
    m = ROW_DATE_RE.search(text)
    if not m:
        return None
    day, month, year = m.groups()
    try:
        return datetime(int(year), int(month), int(day)).strftime("%Y-%m-%d")
    except ValueError:
        return None


def _extract_portal_rows(html: str, base_url: str, limit: int = MAX_RETENTION_DRAWS) -> list[tuple[str | None, str]]:
    """Extract up to `limit` unique (draw_date_hint, pdf_url) pairs from portal HTML."""
    soup = BeautifulSoup(html, "html.parser")
    rows: list[tuple[str | None, str]] = []
    seen_urls: set[str] = set()

    for tr in soup.select("table tr"):
        anchors = tr.find_all("a", href=True)
        if not anchors:
            continue

        row_text = tr.get_text(" ", strip=True)
        date_hint = _parse_row_date(row_text)

        for anchor in anchors:
            href = str(anchor["href"]).strip()
            link_text = anchor.get_text(" ", strip=True).lower()
            lower_href = href.lower()
            if ".pdf" in lower_href or "view" in lower_href or "download" in link_text or "view" in link_text:
                full_url = urljoin(base_url, href)
                if full_url.startswith(("http://", "https://")) and full_url not in seen_urls:
                    seen_urls.add(full_url)
                    rows.append((date_hint, full_url))
                    break

        if len(rows) >= limit:
            break

    return rows


def _draw_payload_changed(existing: dict[str, Any], incoming: dict[str, Any]) -> bool:
    """Compare two draw payloads ignoring updatedAt timestamp."""
    existing_cmp = {k: v for k, v in existing.items() if k != "updatedAt"}
    incoming_cmp = {k: v for k, v in incoming.items() if k != "updatedAt"}
    return existing_cmp != incoming_cmp


def _write_draw_if_needed(draw_data: dict[str, Any]) -> bool:
    """Atomically write results/YYYY-MM-DD.json if missing or changed."""
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    draw_file = RESULTS_DIR / f"{draw_data['drawDate']}.json"

    if draw_file.exists():
        try:
            existing = json.loads(draw_file.read_text(encoding="utf-8"))
            if not _draw_payload_changed(existing, draw_data):
                logger.debug("No changes for %s; skipping write.", draw_file.name)
                return False
        except Exception:
            pass

    tmp_draw = draw_file.with_suffix(".json.tmp")
    tmp_draw.write_text(json.dumps(draw_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp_draw.replace(draw_file)
    logger.info("Saved %s (%s %s)", draw_file.name, draw_data["lotteryName"], draw_data["drawCode"])
    return True


def _backfill_from_portals() -> int:
    """Fetch and backfill any missing draws from the latest 10 portal rows."""
    saved_count = 0

    for portal_url in (PRIMARY_URL, SECONDARY_URL):
        try:
            logger.info("Checking portal: %s", portal_url)
            page_resp = _fetch_with_retries(portal_url)
            rows = _extract_portal_rows(page_resp.text, portal_url, limit=MAX_RETENTION_DRAWS)

            if not rows:
                logger.info("No direct result rows found on %s; trying next portal.", portal_url)
                continue

            logger.info("Found %d candidate rows on %s.", len(rows), portal_url)

            for idx, (date_hint, pdf_url) in enumerate(rows, start=1):
                if date_hint and (RESULTS_DIR / f"{date_hint}.json").exists():
                    logger.debug("Row %d (%s) already exists locally; skipping.", idx, date_hint)
                    continue

                try:
                    logger.info("Row %d/%d fetching PDF (%s): %s", idx, len(rows), date_hint or "unknown date", pdf_url)
                    pdf_resp = _fetch_with_retries(pdf_url)
                    content_type = pdf_resp.headers.get("Content-Type", "").lower()
                    if "pdf" not in content_type and not pdf_resp.content.startswith(b"%PDF"):
                        logger.warning("Row %d (%s) did not return a PDF (Content-Type=%s); skipping.", idx, pdf_url, content_type)
                        continue

                    parsed = parse_pdf_bytes(pdf_resp.content, pdf_url=pdf_url)
                    validate_draw_result(parsed)
                    if _write_draw_if_needed(parsed):
                        saved_count += 1
                except SchemaValidationError as val_err:
                    logger.error("Row %d (%s) schema validation failed: %s", idx, pdf_url, val_err)
                except Exception as row_err:
                    logger.error("Row %d (%s) failed: %s", idx, pdf_url, row_err)

            # Stop after the first portal that provided actual result rows
            break
        except Exception as portal_err:
            logger.warning("Portal %s unavailable: %s", portal_url, portal_err)

    return saved_count


def rebuild_latest_index() -> bool:
    """Scan all valid results/*.json files, prune beyond MAX_RETENTION_DRAWS, and update latest.json."""
    if not RESULTS_DIR.exists():
        logger.warning("Results directory %s does not exist; skipping latest.json.", RESULTS_DIR)
        return False

    valid_entries: list[tuple[Path, dict[str, Any]]] = []
    for json_file in RESULTS_DIR.glob("*.json"):
        try:
            data = json.loads(json_file.read_text(encoding="utf-8"))
            validate_draw_result(data)
            valid_entries.append((json_file, data))
        except Exception as exc:
            logger.warning("Skipping invalid result file %s: %s", json_file.name, exc)

    if not valid_entries:
        logger.warning("No valid draw JSON files found in %s.", RESULTS_DIR)
        return False

    valid_entries.sort(key=lambda pair: pair[1]["drawDate"], reverse=True)

    # Prune draws older than the latest MAX_RETENTION_DRAWS
    retained_entries = valid_entries[:MAX_RETENTION_DRAWS]
    stale_entries = valid_entries[MAX_RETENTION_DRAWS:]
    for stale_file, stale_data in stale_entries:
        try:
            stale_file.unlink()
            logger.info("Deleted old result file %s (%s)", stale_file.name, stale_data["drawDate"])
        except OSError as exc:
            logger.warning("Failed to delete old result file %s: %s", stale_file.name, exc)

    valid_draws = [data for _, data in retained_entries]
    newest_draw = valid_draws[0]
    history = [
        {
            "drawDate": d["drawDate"],
            "drawCode": d["drawCode"],
            "lotteryName": d["lotteryName"],
            "file": f"results/{d['drawDate']}.json",
        }
        for d in valid_draws
    ]

    latest_payload = {
        "latest": newest_draw,
        "history": history,
    }
    validate_latest_index(latest_payload)

    latest_changed = True
    if LATEST_JSON_PATH.exists():
        try:
            existing_latest = json.loads(LATEST_JSON_PATH.read_text(encoding="utf-8"))
            if (
                not _draw_payload_changed(existing_latest.get("latest", {}), newest_draw)
                and existing_latest.get("history") == history
            ):
                latest_changed = False
        except Exception:
            latest_changed = True

    if latest_changed:
        tmp_latest = LATEST_JSON_PATH.with_suffix(".json.tmp")
        tmp_latest.write_text(
            json.dumps(latest_payload, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        tmp_latest.replace(LATEST_JSON_PATH)
        logger.info("Updated %s (latest=%s, history=%d draws)", LATEST_JSON_PATH.name, newest_draw["drawDate"], len(history))

    return latest_changed


def main() -> int:
    _backfill_from_portals()
    rebuild_latest_index()
    return 0


if __name__ == "__main__":
    sys.exit(main())
