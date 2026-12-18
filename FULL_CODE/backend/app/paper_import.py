"""Online Paper-to-Digital Field Record Import (Layer 1).

Extracts structured visit/follow-up fields from photographed paper records via
online OCR, matches against the 500-household / 2,234-member H5 register,
and detects changes without mutating any clinical/ESC/SCP/BM25/VIS logic.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
import urllib.parse
import urllib.request
from difflib import SequenceMatcher
from typing import Any, Dict, List, Optional, Tuple

from .register import load_or_create_register

_CHANDRAPURI_VILLAGES = (
    "Amrapur",
    "Belwadi Tola",
    "Kesarganj",
    "Dhanpura",
    "Navagaon Khurd",
    "Sitapahari",
)

_OCR_SPACE_URL = "https://api.ocr.space/parse/image"
_OCR_SPACE_DEMO_KEY = "helloworld"

_EMERGENCY_RE = re.compile(
    r"\b(bleeding|convulsion|fits|unconscious|lethargic|severe\s+headache|high\s+bp|"
    r"chest\s+indrawing|fast\s+breathing|urgent|emergency|refer\s+immediately|108|102)\b",
    re.IGNORECASE,
)

_HH_ID_RE = re.compile(r"\b(HH-[A-Z0-9]{4,8})\b", re.IGNORECASE)
_DATE_RE = re.compile(r"\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b")


def call_online_ocr(image_base64: str, mime_type: str = "image/jpeg") -> Tuple[str, str]:
    """Send base64 image to online OCR.space API and return (extracted_text, provider)."""
    clean_b64 = image_base64.strip()
    if "," in clean_b64 and clean_b64.startswith("data:"):
        clean_b64 = clean_b64.split(",", 1)[1]

    # Validate base64
    base64.b64decode(clean_b64, validate=True)
    data_uri = f"data:{mime_type};base64,{clean_b64}"

    payload = urllib.parse.urlencode(
        {
            "apikey": _OCR_SPACE_DEMO_KEY,
            "base64Image": data_uri,
            "language": "eng",
            "isOverlayRequired": "false",
            "OCREngine": "2",
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        _OCR_SPACE_URL,
        data=payload,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = json.loads(resp.read().decode("utf-8", errors="replace"))

    if raw.get("IsErroredOnProcessing"):
        err_msg = "; ".join(raw.get("ErrorMessage") or ["Online OCR processing error"])
        raise RuntimeError(err_msg)

    parsed_results = raw.get("ParsedResults") or []
    text_parts = [str(p.get("ParsedText") or "").strip() for p in parsed_results]
    full_text = "\n".join(t for t in text_parts if t).strip()
    return full_text, "ocr.space-online-v2"


def parse_paper_record_text(raw_text: str) -> Dict[str, Any]:
    """Parse structured ASHA field-record fields from OCR text."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    joined = "\n".join(lines)

    hh_match = _HH_ID_RE.search(joined)
    household_id = hh_match.group(1).upper() if hh_match else ""

    dates = _DATE_RE.findall(joined)
    visit_date = dates[0] if dates else ""
    followup_date = dates[1] if len(dates) > 1 else ""

    def _extract_label(patterns: Tuple[str, ...]) -> str:
        for ln in lines:
            for pat in patterns:
                m = re.match(rf"^(?:{pat})\s*[:\-]\s*(.+)$", ln, re.IGNORECASE)
                if m:
                    return m.group(1).strip()
        return ""

    village = _extract_label(("village", "gaon", "gram"))
    if not village:
        for known_v in ("Amrapur", "Belwadi Tola", "Kesarganj", "Dhanpura", "Navagaon Khurd", "Sitapahari"):
            if re.search(rf"\b{re.escape(known_v)}\b", joined, re.IGNORECASE):
                village = known_v
                break

    member_name = _extract_label(("member\\s*name", "patient\\s*name", "name", "patient", "member"))
    if not member_name:
        for ln in lines:
            if ":" in ln or _HH_ID_RE.search(ln) or _DATE_RE.fullmatch(ln):
                continue
            if re.fullmatch(r"(?:mark\s+as\s+)?(?:done|completed|visited|pending|due)", ln, re.IGNORECASE):
                continue
            if len(ln.split()) >= 1 and re.search(r"[A-Za-z]", ln):
                member_name = ln
                break
    visit_status = _extract_label(("visit\\s*status", "visit", "status"))
    followup_status = _extract_label(("follow[-\\s]*up\\s*status", "follow[-\\s]*up"))
    if not followup_date:
        fu_date_field = _extract_label(("follow[-\\s]*up\\s*date", "next\\s*visit"))
        if fu_date_field:
            followup_date = fu_date_field
    referral = _extract_label(("referral", "refer", "ref"))
    notes = _extract_label(("notes?", "remarks?", "observation"))

    if not visit_status:
        if re.search(r"\b(completed|done|visited)\b", joined, re.IGNORECASE):
            visit_status = "Completed"
        elif re.search(r"\b(pending|due|missed)\b", joined, re.IGNORECASE):
            visit_status = "Pending"

    if not followup_status and re.search(r"\bfollow[-\s]*up\s+(?:completed|done)\b", joined, re.IGNORECASE):
        followup_status = "Completed"

    if not notes and lines:
        notes = lines[-1][:200]

    emergency_flag = bool(_EMERGENCY_RE.search(joined))

    return {
        "date": visit_date,
        "village": village,
        "householdId": household_id,
        "memberName": member_name,
        "visitStatus": visit_status or "Completed",
        "followupStatus": followup_status,
        "followupDate": followup_date,
        "referral": referral,
        "notes": notes,
        "emergencyFlag": emergency_flag,
        "rawText": raw_text,
    }


def _norm_text(s: str) -> str:
    return re.sub(r"[^a-z0-9\s]", " ", s.lower()).strip()


def _fuzzy_ratio(a: str, b: str) -> float:
    na, nb = _norm_text(a), _norm_text(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    return SequenceMatcher(None, na, nb).ratio()


def _normalize_village(raw_village: str) -> str:
    if not raw_village.strip():
        return ""
    best_v = raw_village.strip()
    best_r = 0.0
    for v in _CHANDRAPURI_VILLAGES:
        r = _fuzzy_ratio(raw_village, v)
        if r > best_r:
            best_r = r
            best_v = v
    return best_v if best_r >= 0.70 else raw_village.strip()


def match_household_register(extracted: Dict[str, Any]) -> Dict[str, Any]:
    """Match extracted record against the 500-household / 2,234-member H5 register."""
    households = load_or_create_register()
    hh_id = (extracted.get("householdId") or "").strip().upper()
    name_q = (extracted.get("memberName") or "").strip()
    norm_village = _normalize_village(extracted.get("village") or "")

    # 1. Exact Household ID match (prioritized)
    if hh_id:
        for hh in households:
            if str(hh.get("id", "")).upper() == hh_id:
                members = hh.get("members") or []
                matched_member = None
                best_m_ratio = 0.0
                if name_q:
                    for m in members:
                        r = _fuzzy_ratio(name_q, str(m.get("name", "")))
                        if r > best_m_ratio:
                            best_m_ratio = r
                            matched_member = m
                if matched_member and best_m_ratio < 0.55:
                    matched_member = None
                return {
                    "matched": True,
                    "confidence": "high",
                    "confidenceScore": 98,
                    "matchReason": f"Exact Household ID match ({hh_id})",
                    "householdId": hh["id"],
                    "householdName": hh.get("headName", ""),
                    "village": hh.get("village", ""),
                    "memberId": matched_member.get("id") if matched_member else None,
                    "memberName": matched_member.get("name") if matched_member else (hh.get("headName", "") or name_q),
                    "needsConfirmation": False,
                }

    # 2. Fuzzy Village + Fuzzy Member/Head Name match
    candidates: List[Tuple[float, bool, Dict[str, Any], Optional[Dict[str, Any]]]] = []
    for hh in households:
        hh_village = str(hh.get("village", ""))
        v_ok = bool(norm_village and _fuzzy_ratio(norm_village, hh_village) >= 0.78)
        best_r = _fuzzy_ratio(name_q, str(hh.get("headName", ""))) if name_q else 0.0
        best_m: Optional[Dict[str, Any]] = None
        for m in hh.get("members") or []:
            r = _fuzzy_ratio(name_q, str(m.get("name", "")))
            if r > best_r:
                best_r = r
                best_m = m
        if best_r >= 0.68:
            score = best_r + (0.25 if v_ok else 0.0)
            candidates.append((score, v_ok, hh, best_m))

    candidates.sort(key=lambda x: x[0], reverse=True)
    if candidates:
        top_score, v_ok, hh, m = candidates[0]
        raw_name_sim = top_score - (0.25 if v_ok else 0.0)
        if v_ok and raw_name_sim >= 0.80:
            conf = "high" if raw_name_sim >= 0.88 else "medium"
            return {
                "matched": True,
                "confidence": conf,
                "confidenceScore": int(min(96, round(raw_name_sim * 100))),
                "matchReason": f"Fuzzy name + village match ({hh.get('village', '')})",
                "householdId": hh["id"],
                "householdName": hh.get("headName", ""),
                "village": hh.get("village", ""),
                "memberId": m.get("id") if m else None,
                "memberName": m.get("name") if m else hh.get("headName", ""),
                "needsConfirmation": raw_name_sim < 0.88 or len(candidates) > 1,
            }
        return {
            "matched": True,
            "confidence": "low",
            "confidenceScore": int(round(raw_name_sim * 100)),
            "matchReason": "Uncertain/partial name match — ASHA confirmation required",
            "householdId": hh["id"],
            "householdName": hh.get("headName", ""),
            "village": hh.get("village", ""),
            "memberId": m.get("id") if m else None,
            "memberName": m.get("name") if m else hh.get("headName", ""),
            "needsConfirmation": True,
        }

    return {
        "matched": False,
        "confidence": "low",
        "confidenceScore": 0,
        "matchReason": "No matching household/member found in register — review or create new record",
        "householdId": hh_id or "",
        "householdName": name_q,
        "village": norm_village or "",
        "memberId": None,
        "memberName": name_q,
        "needsConfirmation": True,
    }


def compute_record_fingerprint(extracted: Dict[str, Any], match: Dict[str, Any]) -> str:
    """Deterministic fingerprint to prevent duplicate paper-record imports."""
    key = "|".join(
        [
            str(match.get("householdId") or extracted.get("householdId") or "").upper(),
            str(extracted.get("date") or ""),
            str(extracted.get("visitStatus") or "").lower(),
            str(extracted.get("followupDate") or ""),
            str(extracted.get("referral") or "").lower(),
        ]
    )
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
