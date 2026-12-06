"""Dynamic PDF parser for official Directorate of Kerala State Lotteries results."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

import pymupdf as fitz  # PyMuPDF

# Header patterns seen across weekly & bumper Kerala Lottery PDFs
HEADER_DRAW_RE = re.compile(
    r"([A-Z][A-Z\s\-]+?)\s+(?:LOTTERY\s+)?(?:NO\.?\s*|DRAW\s+NO\.?\s*:?\s*)([A-Z]{1,4}-\d+)",
    re.IGNORECASE,
)
FALLBACK_CODE_RE = re.compile(r"\b([A-Z]{2,4}-\d{1,4})\b")
DATE_RE = re.compile(r"(\d{2})[/\-.](\d{2})[/\-.](\d{4})")

# Prize tier header pattern: handles "1st Prize Rs :10000000/-", "Consolation Prize - Rs.5,000/-",
# "Cons Prize-Rs :5000/-", "Cons. Prize : ₹ 5,000/-", and multi-line whitespace
PRIZE_HEADER_RE = re.compile(
    r"((?:Consolation|Cons\.?)\s+Prize|\d+(?:st|nd|rd|th)\s+Prize)\s*[-–:.]?\s*(?:Rs\.?|₹)?\s*[:\-–]?\s*([\d,]+)\s*/?-?",
    re.IGNORECASE,
)

# Ticket number patterns
FULL_TICKET_RE = re.compile(r"\b([A-Z]{2})\s*(\d{6})\b")
SIX_DIGIT_RE = re.compile(r"\b(\d{6})\b")
FOUR_DIGIT_RE = re.compile(r"\b(\d{4})\b")


def _clean_lottery_name(raw_name: str) -> str:
    """Normalize extracted lottery name without hardcoding specific lottery titles."""
    cleaned = re.sub(r"\bKERALA\s+STATE\s+LOTTERIES\b", "", raw_name, flags=re.IGNORECASE)
    cleaned = re.sub(r"\bDIRECTORATE\s+OF\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" -:\t\n")
    return cleaned.upper() if cleaned else "KERALA LOTTERY"


def _normalize_tier_name(raw_tier: str) -> str:
    """Normalize tier casing, e.g., '1st Prize', 'Consolation Prize'."""
    parts = raw_tier.strip().split()
    normalized = []
    for part in parts:
        if re.match(r"^cons\.?$", part, re.IGNORECASE):
            normalized.append("Consolation")
        elif re.match(r"^\d+(st|nd|rd|th)$", part, re.IGNORECASE):
            normalized.append(part.lower())
        else:
            normalized.append(part.capitalize())
    return " ".join(normalized)


def _dedupe_preserve_order(items: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            result.append(item)
    return result


def _extract_metadata(text: str) -> tuple[str, str, str]:
    """Extract (lotteryName, drawCode, drawDate YYYY-MM-DD) from PDF text."""
    top_text = text[:2000]

    lottery_name = ""
    draw_code = ""

    header_match = HEADER_DRAW_RE.search(top_text)
    if header_match:
        # Take the last line of the matched name block to avoid agency boilerplate above it
        raw_name_lines = [ln.strip() for ln in header_match.group(1).splitlines() if ln.strip()]
        raw_name = raw_name_lines[-1] if raw_name_lines else header_match.group(1)
        lottery_name = _clean_lottery_name(raw_name)
        draw_code = header_match.group(2).upper().strip()
    else:
        code_match = FALLBACK_CODE_RE.search(top_text)
        if code_match:
            draw_code = code_match.group(1).upper()
        for line in top_text.splitlines():
            stripped = line.strip()
            if (
                stripped
                and "KERALA" not in stripped.upper()
                and "RESULT" not in stripped.upper()
                and "DATE" not in stripped.upper()
                and len(stripped) > 3
            ):
                lottery_name = _clean_lottery_name(stripped)
                break

    if not lottery_name:
        lottery_name = "KERALA LOTTERY"
    if not draw_code:
        draw_code = "KL-00"

    draw_date = ""
    date_match = DATE_RE.search(top_text)
    if date_match:
        day, month, year = date_match.groups()
        try:
            parsed_dt = datetime(int(year), int(month), int(day))
            draw_date = parsed_dt.strftime("%Y-%m-%d")
        except ValueError:
            draw_date = ""

    if not draw_date:
        draw_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    return lottery_name, draw_code, draw_date


def _extract_numbers_for_section(tier_name: str, section_body: str) -> tuple[str, list[str]]:
    """Determine matchType ('full' | 'last6' | 'last4') and extract ticket numbers."""
    # Remove common boilerplate lines that might contain numbers (e.g., Page 1, dates)
    cleaned_lines: list[str] = []
    for line in section_body.splitlines():
        upper = line.upper()
        if "PAGE" in upper and re.search(r"PAGE\s*\d+", upper):
            continue
        if "DIRECTORATE" in upper or "THIRUVANANTHAPURAM" in upper:
            continue
        cleaned_lines.append(line)
    body = "\n".join(cleaned_lines)

    # 1. Check for full ticket numbers (2-letter series + 6 digits)
    full_matches = FULL_TICKET_RE.findall(body)
    if full_matches:
        formatted = [f"{series.upper()} {digits}" for series, digits in full_matches]
        return "full", _dedupe_preserve_order(formatted)

    # 2. Check for 6-digit numbers (Consolation or series-less 6-digit tier)
    six_matches = SIX_DIGIT_RE.findall(body)
    if six_matches or "consolation" in tier_name.lower():
        if six_matches:
            return "last6", _dedupe_preserve_order(six_matches)

    # 3. Otherwise extract 4-digit blocks
    four_matches = FOUR_DIGIT_RE.findall(body)
    return "last4", _dedupe_preserve_order(four_matches)


def split_merged_consolation(prizes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Safeguard: split 1st Prize if Consolation numbers were merged into it."""
    has_consolation = any(p.get("tier", "").lower() == "consolation prize" for p in prizes)
    if has_consolation:
        return prizes

    updated: list[dict[str, Any]] = []
    for prize in prizes:
        if (
            prize.get("tier", "").lower() == "1st prize"
            and prize.get("matchType") == "full"
            and len(prize.get("numbers", [])) > 1
        ):
            numbers = prize["numbers"]
            six_digits = []
            for num in numbers:
                m = FULL_TICKET_RE.match(num.strip())
                if m:
                    six_digits.append(m.group(2))

            if len(six_digits) == len(numbers) and len(set(six_digits)) == 1:
                updated.append({**prize, "numbers": [numbers[0]]})
                updated.append(
                    {
                        "tier": "Consolation Prize",
                        "amount": 5000,
                        "matchType": "full",
                        "numbers": numbers[1:],
                    }
                )
                continue

        updated.append(prize)

    return updated


def parse_lottery_text(
    text: str,
    pdf_url: str,
    updated_at: str | None = None,
) -> dict[str, Any]:
    """Parse extracted Kerala Lottery PDF text into the standardized JSON dictionary."""
    lottery_name, draw_code, draw_date = _extract_metadata(text)

    matches = list(PRIZE_HEADER_RE.finditer(text))
    prizes: list[dict[str, Any]] = []

    for idx, match in enumerate(matches):
        tier_name = _normalize_tier_name(match.group(1))
        amount_str = match.group(2).replace(",", "")
        try:
            amount = int(amount_str)
        except ValueError:
            continue

        start_pos = match.end()
        end_pos = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        section_body = text[start_pos:end_pos]

        match_type, numbers = _extract_numbers_for_section(tier_name, section_body)
        if not numbers:
            continue

        prizes.append(
            {
                "tier": tier_name,
                "amount": amount,
                "matchType": match_type,
                "numbers": numbers,
            }
        )

    prizes = split_merged_consolation(prizes)

    if updated_at is None:
        updated_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    return {
        "drawCode": draw_code,
        "lotteryName": lottery_name,
        "drawDate": draw_date,
        "pdfUrl": pdf_url,
        "updatedAt": updated_at,
        "prizes": prizes,
    }


def parse_pdf_bytes(
    pdf_bytes: bytes,
    pdf_url: str,
    updated_at: str | None = None,
) -> dict[str, Any]:
    """Extract text from raw PDF bytes using PyMuPDF and parse into structured JSON."""
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        pages_text = [page.get_text("text") for page in doc]
    finally:
        doc.close()

    full_text = "\n".join(pages_text)
    return parse_lottery_text(full_text, pdf_url=pdf_url, updated_at=updated_at)
