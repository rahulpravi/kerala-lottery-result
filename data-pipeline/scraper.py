"""Automated scraper for official Kerala State Lottery PDFs (LOTIS primary + fallback)."""

from __future__ import annotations

import json
import logging
import sys
import time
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
MAX_HISTORY_ITEMS = 30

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


def _extract_pdf_links(html: str, base_url: str) -> list[str]:
    """Find candidate PDF result URLs from an official lottery listing page."""
    soup = BeautifulSoup(html, "html.parser")
    links: list[str] = []

    for anchor in soup.find_all("a", href=True):
        href = str(anchor["href"]).strip()
        text = anchor.get_text(" ", strip=True).lower()
        lower_href = href.lower()

        if ".pdf" in lower_href or "view" in lower_href or "download" in text or "pdf" in text:
            full_url = urljoin(base_url, href)
            if full_url not in links and full_url.startswith(("http://", "https://")):
                links.append(full_url)

    return links


def _discover_and_parse_latest() -> dict[str, Any] | None:
    """Try primary LOTIS portal, then secondary portal, returning a validated draw dict."""
    for portal_url in (PRIMARY_URL, SECONDARY_URL):
        try:
            logger.info("Checking portal: %s", portal_url)
            page_resp = _fetch_with_retries(portal_url)
            pdf_links = _extract_pdf_links(page_resp.text, portal_url)

            if not pdf_links:
                logger.warning("No PDF links discovered on %s", portal_url)
                continue

            for pdf_url in pdf_links[:5]:
                try:
                    logger.info("Fetching PDF: %s", pdf_url)
                    pdf_resp = _fetch_with_retries(pdf_url)
                    content_type = pdf_resp.headers.get("Content-Type", "").lower()
                    if "pdf" not in content_type and not pdf_resp.content.startswith(b"%PDF"):
                        logger.debug("Skipping non-PDF response at %s", pdf_url)
                        continue

                    parsed = parse_pdf_bytes(pdf_resp.content, pdf_url=pdf_url)
                    validate_draw_result(parsed)
                    logger.info(
                        "Parsed draw %s (%s) for %s with %d prize tiers.",
                        parsed["drawCode"],
                        parsed["lotteryName"],
                        parsed["drawDate"],
                        len(parsed["prizes"]),
                    )
                    return parsed
                except SchemaValidationError as val_err:
                    logger.warning("Validation failed for %s: %s", pdf_url, val_err)
                except Exception as pdf_err:
                    logger.warning("Failed to process PDF %s: %s", pdf_url, pdf_err)
        except Exception as portal_err:
            logger.warning("Portal %s unavailable: %s", portal_url, portal_err)

    return None


def _draw_payload_changed(existing: dict[str, Any], incoming: dict[str, Any]) -> bool:
    """Compare two draw payloads ignoring updatedAt timestamp."""
    existing_cmp = {k: v for k, v in existing.items() if k != "updatedAt"}
    incoming_cmp = {k: v for k, v in incoming.items() if k != "updatedAt"}
    return existing_cmp != incoming_cmp


def _build_history_index() -> list[dict[str, str]]:
    """Build sorted 30-day history index from existing results/YYYY-MM-DD.json files."""
    if not RESULTS_DIR.exists():
        return []

    entries: list[dict[str, str]] = []
    for json_file in sorted(RESULTS_DIR.glob("*.json"), reverse=True):
        try:
            data = json.loads(json_file.read_text(encoding="utf-8"))
            entries.append(
                {
                    "drawDate": data["drawDate"],
                    "drawCode": data["drawCode"],
                    "lotteryName": data["lotteryName"],
                    "file": f"results/{json_file.name}",
                }
            )
        except Exception as exc:
            logger.warning("Skipping unreadable result file %s: %s", json_file.name, exc)

    entries.sort(key=lambda item: item["drawDate"], reverse=True)
    return entries[:MAX_HISTORY_ITEMS]


def save_draw_idempotently(draw_data: dict[str, Any]) -> bool:
    """Write daily result JSON and latest.json only if content changed."""
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    draw_file = RESULTS_DIR / f"{draw_data['drawDate']}.json"

    changed = True
    if draw_file.exists():
        try:
            existing = json.loads(draw_file.read_text(encoding="utf-8"))
            changed = _draw_payload_changed(existing, draw_data)
        except Exception:
            changed = True

    if changed:
        tmp_draw = draw_file.with_suffix(".json.tmp")
        tmp_draw.write_text(json.dumps(draw_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        tmp_draw.replace(draw_file)
        logger.info("Updated %s", draw_file)
    else:
        logger.info("No changes detected for %s; skipping write.", draw_file.name)

    history = _build_history_index()
    latest_payload = {
        "latest": draw_data,
        "history": history,
    }
    validate_latest_index(latest_payload)

    latest_changed = True
    if LATEST_JSON_PATH.exists():
        try:
            existing_latest = json.loads(LATEST_JSON_PATH.read_text(encoding="utf-8"))
            if (
                not _draw_payload_changed(existing_latest.get("latest", {}), draw_data)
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
        logger.info("Updated %s", LATEST_JSON_PATH)

    return changed or latest_changed


def main() -> int:
    draw_data = _discover_and_parse_latest()
    if draw_data is None:
        logger.warning("No new valid lottery result could be fetched; keeping existing files intact.")
        return 0

    save_draw_idempotently(draw_data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
