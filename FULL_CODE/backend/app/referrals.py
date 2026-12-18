"""Offline SMS referral queue & compact <=160-char SMS summary generator."""

from __future__ import annotations

import base64
import hashlib
import io
import json
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import segno


def build_compact_sms(referral: Dict[str, Any]) -> str:
    """Build a compact <=160 character SMS referral summary for 2G/SMS fallback."""
    name = str(referral.get("patientName", "Patient"))[:22]
    age = referral.get("age")
    age_part = f"({age}y)" if age else ""
    village = str(referral.get("village", ""))[:14]
    reason = str(referral.get("reason", "Urgent referral"))[:45]
    dest = str(referral.get("destination", "PHC/DH"))[:24]
    priority = str(referral.get("priority", "high")).upper()
    sms = f"REF {priority}:{name}{age_part}|{village}|{reason}|->{dest}|ASHA"
    return sms[:160]


class ReferralStore:
    def __init__(self, store_path: Optional[Path] = None):
        if store_path is None:
            store_path = Path(__file__).resolve().parent.parent / "data" / "referrals_queue.json"
        self.store_path = Path(store_path)
        self.tokens_path = self.store_path.with_name("referral_share_tokens.json")
        self.referrals: List[Dict[str, Any]] = self._load()
        self.share_tokens: List[Dict[str, Any]] = self._load_tokens()

    def _load(self) -> List[Dict[str, Any]]:
        if not self.store_path.exists():
            return []
        try:
            raw = json.loads(self.store_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError, ValueError):
            return []
        if not isinstance(raw, list):
            return []
        seen: set[str] = set()
        loaded: List[Dict[str, Any]] = []
        for entry in raw:
            if not isinstance(entry, dict):
                continue
            rid = str(entry.get("id") or "").strip()
            if rid:
                if rid in seen:
                    continue
                seen.add(rid)
            loaded.append(dict(entry))
        return loaded

    def _save(self) -> None:
        self.store_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.store_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.referrals, indent=2), encoding="utf-8")
        tmp.replace(self.store_path)

    def add(self, referral: Dict[str, Any]) -> Dict[str, Any]:
        item = dict(referral)
        rid = str(item.get("id") or "").strip()
        if not rid:
            raise ValueError("Referral id is required")
        item["id"] = rid
        item.setdefault("createdAt", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
        item["smsSummary"] = build_compact_sms(item)

        for idx, existing in enumerate(self.referrals):
            if existing.get("id") == rid:
                self.referrals[idx] = {**existing, **item}
                self._save()
                return self.referrals[idx]

        self.referrals.insert(0, item)
        self._save()
        return item

    def flush_queued(self) -> Dict[str, Any]:
        """Mark all queued offline referrals as sent/completed when 2G returns."""
        flushed = 0
        for r in self.referrals:
            if r.get("status") == "queued":
                r["status"] = "pending"
                r["smsSentAt"] = datetime.now(timezone.utc).isoformat()
                flushed += 1
        if flushed:
            self._save()
        return {"flushedCount": flushed, "total": len(self.referrals)}

    def _load_tokens(self) -> List[Dict[str, Any]]:
        if not self.tokens_path.exists():
            return []
        try:
            raw = json.loads(self.tokens_path.read_text(encoding="utf-8"))
            return [dict(x) for x in raw if isinstance(x, dict)] if isinstance(raw, list) else []
        except (OSError, json.JSONDecodeError, ValueError):
            return []

    def _save_tokens(self) -> None:
        self.tokens_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.tokens_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.share_tokens, indent=2), encoding="utf-8")
        tmp.replace(self.tokens_path)

    @staticmethod
    def _hash_token(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    @staticmethod
    def _build_qr_png_data_uri(url: str) -> str:
        qr = segno.make(url, error="m")
        buf = io.BytesIO()
        qr.save(buf, kind="png", scale=8, border=2, dark="#17243A", light="#FFFFFF")
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/png;base64,{b64}"

    def get_referral(self, referral_id: str) -> Optional[Dict[str, Any]]:
        for r in self.referrals:
            if r.get("id") == referral_id:
                return r
        return None

    def create_or_get_share_link(
        self,
        referral_id: str,
        base_url: str,
        ttl_hours: int = 168,
        force_regenerate: bool = False,
    ) -> Dict[str, Any]:
        if self.get_referral(referral_id) is None:
            raise KeyError(f"Referral not found: {referral_id}")
        now = datetime.now(timezone.utc)

        if force_regenerate:
            for t in self.share_tokens:
                if t.get("referral_id") == referral_id and not t.get("revoked"):
                    t["revoked"] = True
                    t["revoked_at"] = now.isoformat()
        else:
            for t in self.share_tokens:
                if (
                    t.get("referral_id") == referral_id
                    and not t.get("revoked")
                    and t.get("raw_token")
                    and t.get("expires_at", "") > now.isoformat()
                ):
                    share_url = f"{base_url.rstrip('/')}/shared-report/{t['raw_token']}"
                    return {
                        "referral_id": referral_id,
                        "share_url": share_url,
                        "qr_png_base64": self._build_qr_png_data_uri(share_url),
                        "active": True,
                        "created_at": t["created_at"],
                        "expires_at": t["expires_at"],
                    }

        raw_token = secrets.token_urlsafe(24)
        expires_at = (now + timedelta(hours=ttl_hours)).isoformat()
        record = {
            "referral_id": referral_id,
            "token_hash": self._hash_token(raw_token),
            "raw_token": raw_token,
            "created_at": now.isoformat(),
            "expires_at": expires_at,
            "revoked": False,
            "revoked_at": None,
        }
        self.share_tokens.insert(0, record)
        self._save_tokens()
        share_url = f"{base_url.rstrip('/')}/shared-report/{raw_token}"
        return {
            "referral_id": referral_id,
            "share_url": share_url,
            "qr_png_base64": self._build_qr_png_data_uri(share_url),
            "active": True,
            "created_at": record["created_at"],
            "expires_at": expires_at,
        }

    def revoke_share_links(self, referral_id: str) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        revoked_count = 0
        for t in self.share_tokens:
            if t.get("referral_id") == referral_id and not t.get("revoked"):
                t["revoked"] = True
                t["revoked_at"] = now
                revoked_count += 1
        self._save_tokens()
        return {"referral_id": referral_id, "revoked": True, "revoked_count": revoked_count}

    def resolve_share_token(self, token: str) -> Dict[str, Any]:
        token_hash = self._hash_token(token.strip())
        now_iso = datetime.now(timezone.utc).isoformat()
        for t in self.share_tokens:
            if t.get("token_hash") == token_hash:
                if t.get("revoked"):
                    return {"valid": False, "reason": "revoked"}
                if t.get("expires_at", "") <= now_iso:
                    return {"valid": False, "reason": "expired"}
                ref = self.get_referral(str(t.get("referral_id", "")))
                if ref is None:
                    return {"valid": False, "reason": "not_found"}
                return {
                    "valid": True,
                    "referral": ref,
                    "created_at": t.get("created_at"),
                    "expires_at": t.get("expires_at"),
                }
        return {"valid": False, "reason": "invalid"}
