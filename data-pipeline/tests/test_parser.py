"""Unit tests for Kerala Lottery PDF parser and JSON schema validator."""

from __future__ import annotations

import sys
from pathlib import Path

import pymupdf as fitz
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from parser import parse_lottery_text, parse_pdf_bytes
from schema import SchemaValidationError, validate_draw_result


SAMPLE_WEEKLY_TEXT = """
KERALA STATE LOTTERIES
SAMRUDHI LOTTERY NO.SM-83th DRAW held on:- 29/11/2026 AT GORKY BHAVAN NEAR BAKERY JUNCTION THIRUVANANTHAPURAM

1st Prize Rs :10000000/-
MD 870197

Consolation Prize Rs :5000/-
870197

2nd Prize Rs :3000000/-
MA 412908

4th Prize Rs :5000/-
FOR THE TICKETS ENDING WITH THE FOLLOWING NUMBERS
0412    1893    4502
6721    8934    9104

8th Prize Rs :100/-
0211  1045  2678  3390
Page 1
"""


SAMPLE_BUMPER_TEXT = """
POOJA BUMPER LOTTERY NO.BR-100th DRAW held on 20-11-2026

1st Prize - ₹ 12,00,00,000/-
JC 253199

Consolation Prize - ₹ 1,00,000/-
253199

2nd Prize - ₹ 1,00,00,000/-
JA 110234   JB 882190

5th Prize - ₹ 5,000/-
1001  2002  3003
"""


def test_parse_weekly_full_last6_last4() -> None:
    result = parse_lottery_text(
        SAMPLE_WEEKLY_TEXT,
        pdf_url="https://www.lotteryagent.kerala.gov.in/result/public/sm83.pdf",
        updated_at="2026-11-29T11:15:00Z",
    )

    assert result["drawCode"] == "SM-83"
    assert result["lotteryName"] == "SAMRUDHI"
    assert result["drawDate"] == "2026-11-29"
    assert result["pdfUrl"] == "https://www.lotteryagent.kerala.gov.in/result/public/sm83.pdf"

    prizes_by_tier = {p["tier"]: p for p in result["prizes"]}

    assert prizes_by_tier["1st Prize"]["matchType"] == "full"
    assert prizes_by_tier["1st Prize"]["amount"] == 10000000
    assert prizes_by_tier["1st Prize"]["numbers"] == ["MD 870197"]

    assert prizes_by_tier["Consolation Prize"]["matchType"] == "last6"
    assert prizes_by_tier["Consolation Prize"]["amount"] == 5000
    assert prizes_by_tier["Consolation Prize"]["numbers"] == ["870197"]

    assert prizes_by_tier["2nd Prize"]["matchType"] == "full"
    assert prizes_by_tier["2nd Prize"]["numbers"] == ["MA 412908"]

    assert prizes_by_tier["4th Prize"]["matchType"] == "last4"
    assert prizes_by_tier["4th Prize"]["numbers"] == ["0412", "1893", "4502", "6721", "8934", "9104"]

    assert prizes_by_tier["8th Prize"]["matchType"] == "last4"
    assert prizes_by_tier["8th Prize"]["numbers"] == ["0211", "1045", "2678", "3390"]

    validate_draw_result(result)


def test_parse_dynamic_bumper_layout() -> None:
    result = parse_lottery_text(
        SAMPLE_BUMPER_TEXT,
        pdf_url="https://result.keralalotteries.com/br100.pdf",
        updated_at="2026-11-20T12:00:00Z",
    )

    assert result["drawCode"] == "BR-100"
    assert result["lotteryName"] == "POOJA BUMPER"
    assert result["drawDate"] == "2026-11-20"

    prizes_by_tier = {p["tier"]: p for p in result["prizes"]}
    assert prizes_by_tier["1st Prize"]["amount"] == 120000000
    assert prizes_by_tier["1st Prize"]["numbers"] == ["JC 253199"]
    assert prizes_by_tier["2nd Prize"]["numbers"] == ["JA 110234", "JB 882190"]
    assert prizes_by_tier["5th Prize"]["matchType"] == "last4"
    assert prizes_by_tier["5th Prize"]["numbers"] == ["1001", "2002", "3003"]

    validate_draw_result(result)


def test_parse_pdf_bytes_roundtrip() -> None:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), SAMPLE_WEEKLY_TEXT)
    pdf_bytes = doc.tobytes()
    doc.close()

    result = parse_pdf_bytes(
        pdf_bytes,
        pdf_url="https://www.lotteryagent.kerala.gov.in/result/public/test.pdf",
    )
    validate_draw_result(result)
    assert result["drawCode"] == "SM-83"
    assert result["prizes"][0]["numbers"] == ["MD 870197"]


def test_parse_abbreviated_cons_prize() -> None:
    text = """
DHANALEKSHMI LOTTERY NO.DL-80th DRAW held on:- 02/12/2026
1st Prize Rs :10000000/-
1) DX 936197 (KOLLAM)
Cons Prize-Rs :5000/-
DN 936197 DO 936197 DP 936197
2nd Prize Rs :3000000/-
1) DS 968421 (IDUKKI)
"""
    result = parse_lottery_text(
        text,
        pdf_url="https://result.keralalotteries.com/viewlotisresult.php?drawserial=75457",
    )
    validate_draw_result(result)
    tiers = {p["tier"]: p for p in result["prizes"]}
    assert tiers["1st Prize"]["numbers"] == ["DX 936197"]
    assert tiers["Consolation Prize"]["amount"] == 5000
    assert tiers["Consolation Prize"]["numbers"] == ["DN 936197", "DO 936197", "DP 936197"]


def test_parse_flexible_consolation_headers() -> None:
    text = """
KARUNYA PLUS LOTTERY NO.KN-652th DRAW held on:- 03/12/2026
1st Prize Rs :10000000/-
PS 629693
Consolation Prize - Rs.5,000/-
PN 629693 PO 629693 PP 629693
2nd Prize Rs :3000000/-
PA 112233
"""
    result = parse_lottery_text(
        text,
        pdf_url="https://result.keralalotteries.com/viewlotisresult.php?drawserial=75458",
    )
    validate_draw_result(result)
    tiers = {p["tier"]: p for p in result["prizes"]}
    assert tiers["1st Prize"]["numbers"] == ["PS 629693"]
    assert tiers["Consolation Prize"]["amount"] == 5000
    assert tiers["Consolation Prize"]["numbers"] == ["PN 629693", "PO 629693", "PP 629693"]


def test_post_parse_safeguard_splits_merged_consolation() -> None:
    text = """
KARUNYA PLUS LOTTERY NO.KN-652th DRAW held on:- 03/12/2026
1st Prize Rs :10000000/-
PS 629693
PN 629693 PO 629693 PP 629693 PR 629693 PT 629693
PU 629693 PV 629693 PW 629693 PX 629693 PY 629693 PZ 629693
2nd Prize Rs :3000000/-
PA 112233
"""
    result = parse_lottery_text(
        text,
        pdf_url="https://result.keralalotteries.com/viewlotisresult.php?drawserial=75458",
    )
    validate_draw_result(result)
    assert result["prizes"][0]["tier"] == "1st Prize"
    assert result["prizes"][0]["numbers"] == ["PS 629693"]
    assert result["prizes"][1]["tier"] == "Consolation Prize"
    assert result["prizes"][1]["amount"] == 5000
    assert len(result["prizes"][1]["numbers"]) == 11


def test_schema_validation_rejects_invalid_payloads() -> None:
    with pytest.raises(SchemaValidationError):
        validate_draw_result({"drawCode": "SM-83"})

    with pytest.raises(SchemaValidationError):
        validate_draw_result(
            {
                "drawCode": "SM-83",
                "lotteryName": "SAMRUDHI",
                "drawDate": "29-11-2026",
                "pdfUrl": "https://example.com/a.pdf",
                "updatedAt": "2026-11-29T11:15:00Z",
                "prizes": [
                    {
                        "tier": "1st Prize",
                        "amount": 10000000,
                        "matchType": "full",
                        "numbers": ["MD 870197"],
                    }
                ],
            }
        )
