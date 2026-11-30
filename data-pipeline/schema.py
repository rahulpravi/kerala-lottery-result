"""Schema validation for K Lottery JSON outputs."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any

VALID_MATCH_TYPES = {"full", "last6", "last4"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class SchemaValidationError(ValueError):
    """Raised when a parsed draw or index payload fails schema validation."""


def validate_draw_result(data: dict[str, Any]) -> None:
    """Validate a single draw result dictionary against the K Lottery schema."""
    if not isinstance(data, dict):
        raise SchemaValidationError("Draw result must be a JSON object.")

    for field in ("drawCode", "lotteryName", "drawDate", "pdfUrl", "updatedAt"):
        val = data.get(field)
        if not isinstance(val, str) or not val.strip():
            raise SchemaValidationError(f"Missing or invalid string field: '{field}'.")

    draw_date = data["drawDate"]
    if not DATE_RE.match(draw_date):
        raise SchemaValidationError(f"Invalid drawDate format '{draw_date}'; expected YYYY-MM-DD.")
    try:
        datetime.strptime(draw_date, "%Y-%m-%d")
    except ValueError as exc:
        raise SchemaValidationError(f"Invalid calendar date '{draw_date}'.") from exc

    if not data["pdfUrl"].startswith(("http://", "https://")):
        raise SchemaValidationError("pdfUrl must be an HTTP/HTTPS URL.")

    prizes = data.get("prizes")
    if not isinstance(prizes, list) or len(prizes) == 0:
        raise SchemaValidationError("'prizes' must be a non-empty list.")

    has_first_or_full = False
    for idx, prize in enumerate(prizes):
        if not isinstance(prize, dict):
            raise SchemaValidationError(f"Prize entry at index {idx} must be an object.")

        tier = prize.get("tier")
        if not isinstance(tier, str) or not tier.strip():
            raise SchemaValidationError(f"Prize[{idx}] missing valid 'tier'.")

        amount = prize.get("amount")
        if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
            raise SchemaValidationError(f"Prize[{idx}] ({tier}) 'amount' must be a positive integer.")

        match_type = prize.get("matchType")
        if match_type not in VALID_MATCH_TYPES:
            raise SchemaValidationError(
                f"Prize[{idx}] ({tier}) invalid matchType '{match_type}'; "
                f"expected one of {sorted(VALID_MATCH_TYPES)}."
            )

        numbers = prize.get("numbers")
        if not isinstance(numbers, list) or len(numbers) == 0:
            raise SchemaValidationError(f"Prize[{idx}] ({tier}) 'numbers' must be a non-empty list.")

        for num in numbers:
            if not isinstance(num, str) or not num.strip():
                raise SchemaValidationError(f"Prize[{idx}] ({tier}) contains an invalid ticket number.")

        if match_type == "full" or "1st" in tier.lower():
            has_first_or_full = True

    if not has_first_or_full:
        raise SchemaValidationError("Draw result must contain at least a 1st Prize or 'full' match tier.")


def validate_latest_index(data: dict[str, Any]) -> None:
    """Validate latest.json structure."""
    if not isinstance(data, dict):
        raise SchemaValidationError("latest.json must be a JSON object.")

    if "latest" not in data:
        raise SchemaValidationError("latest.json missing 'latest' key.")
    validate_draw_result(data["latest"])

    history = data.get("history")
    if not isinstance(history, list):
        raise SchemaValidationError("latest.json 'history' must be a list.")

    for idx, item in enumerate(history):
        if not isinstance(item, dict):
            raise SchemaValidationError(f"history[{idx}] must be an object.")
        for field in ("drawDate", "drawCode", "lotteryName", "file"):
            val = item.get(field)
            if not isinstance(val, str) or not val.strip():
                raise SchemaValidationError(f"history[{idx}] missing valid '{field}'.")
