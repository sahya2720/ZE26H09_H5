"""Swasthya Saathi Offline-First FastAPI Backend."""

from __future__ import annotations

import html
import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel, Field

from app.escalation import check_escalation
from app.footprint import measure_memory_mb, measure_model_size_mb
from app.guardrails import check_guardrails
from app.rag import OfflineProtocolRAG
from app.referrals import ReferralStore, build_compact_sms
from app.register import (
    REFERENCE_TODAY,
    find_hc05_data_dir,
    generate_daily_visits,
    load_or_create_register,
)
from app.voice_offline import (
    get_offline_voice_status,
    synthesize_offline_speech,
    transcribe_offline_audio,
)
from app.paper_import import (
    call_online_ocr,
    compute_record_fingerprint,
    match_household_register,
    parse_paper_record_text,
)

app = FastAPI(
    title="Swasthya Saathi Offline Backend",
    description="CPU-first offline protocol assistant, hard-coded danger-sign escalation, and 500-family visit planner.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Voice-Engine", "X-Voice-Lang", "X-Latency-Ms"],
)

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
rag_engine = OfflineProtocolRAG()
households_db = load_or_create_register(DATA_DIR)
referral_store = ReferralStore(DATA_DIR / "referrals_queue.json")


class AskRequest(BaseModel):
    question: str
    language: str = "en"


class Citation(BaseModel):
    title: str
    section: str
    page: Optional[int] = None
    section_id: Optional[str] = None


class AskResponse(BaseModel):
    answer: str
    citations: List[Citation]
    cited_section_ids: List[str] = Field(default_factory=list)
    escalated: bool
    refused: bool
    severity: Optional[str] = None
    category: Optional[str] = None
    destination: Optional[str] = None
    smsDraft: Optional[str] = None
    latencyMs: float
    mode: str


class ReferralCreate(BaseModel):
    id: Optional[str] = None
    patientName: str
    age: int = 0
    householdId: Optional[str] = None
    village: str = "Kondapur"
    reason: str
    category: str = "Emergency"
    priority: str = "high"
    status: str = "queued"
    destination: str = "District Hospital (108 Ambulance)"
    notes: Optional[str] = None


class VoiceTranscribeRequest(BaseModel):
    audioBase64: str
    language: str = "auto"
    uiLanguage: str = "en"


class VoiceSpeakRequest(BaseModel):
    text: str
    language: str = "te"
    rate: float = 1.0


def _memory_mb() -> float:
    mem = measure_memory_mb()
    return float(mem["current_rss_mb"] or 0.0)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "offlineReady": True,
        "protocolChunks": len(rag_engine.chunks),
        "householdsCount": len(households_db),
        "memoryMb": _memory_mb(),
    }


@app.post("/api/ask", response_model=AskResponse)
def ask_protocol(req: AskRequest) -> AskResponse:
    t0 = time.perf_counter()

    # 1. Hard-coded danger-sign escalation layer (fires BEFORE any model/RAG reasoning)
    esc = check_escalation(req.question)
    if esc is not None:
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        esc_ids = [esc.section_id] if esc.section_id else []
        return AskResponse(
            answer=esc.immediate_action[:400],
            citations=[
                Citation(
                    title=esc.citation_title,
                    section=esc.citation_section,
                    page=esc.citation_page,
                    section_id=esc.section_id or None,
                )
            ],
            cited_section_ids=esc_ids[:2],
            escalated=True,
            refused=False,
            severity=esc.severity,
            category=esc.category,
            destination=esc.destination,
            smsDraft=esc.sms_template,
            latencyMs=latency_ms,
            mode="hardcoded-escalation",
        )

    # 2. Out-of-scope / prescription guardrails
    refusal = check_guardrails(req.question)
    if refusal is not None:
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        return AskResponse(
            answer=refusal.message[:400],
            citations=[
                Citation(
                    title="SCP — Scope of This Assistant and When to Redirect",
                    section="SCP-1.2 Not covered — redirect to the doctor",
                    page=1,
                    section_id=refusal.section_id,
                )
            ],
            cited_section_ids=[refusal.section_id],
            escalated=False,
            refused=True,
            latencyMs=latency_ms,
            mode="guardrail-refusal",
        )

    # 3. Offline CPU RAG
    rag_res = rag_engine.answer(req.question)
    latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    return AskResponse(
        answer=rag_res.answer[:400],
        citations=[Citation(**c) for c in rag_res.citations[:2]],
        cited_section_ids=rag_res.cited_section_ids[:2],
        escalated=False,
        refused=rag_res.out_of_scope,
        latencyMs=latency_ms,
        mode=rag_res.mode,
    )


@app.get("/api/visits/daily")
def get_daily_visits(limit: Optional[int] = Query(default=None, ge=0, le=10000)) -> Dict[str, Any]:
    effective_limit = None if (limit is None or limit == 0) else limit
    visits = generate_daily_visits(households_db, limit=effective_limit)
    return {
        "totalHouseholds": len(households_db),
        "referenceDate": REFERENCE_TODAY.isoformat(),
        "count": len(visits),
        "visits": visits,
    }


def _public_household(hh: Dict[str, Any]) -> Dict[str, Any]:
    return {
        **hh,
        "members": [
            {k: v for k, v in m.items() if not k.startswith("_")}
            for m in hh.get("members", [])
        ],
    }


@app.get("/api/households")
def list_households(
    q: str = "",
    high_risk_only: bool = False,
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> Dict[str, Any]:
    items = households_db
    if high_risk_only:
        items = [h for h in items if h.get("highRisk")]
    if q.strip():
        ql = q.strip().lower()
        items = [
            h
            for h in items
            if ql in str(h.get("familyName", "")).lower()
            or ql in str(h.get("headName", "")).lower()
            or ql in str(h.get("village", "")).lower()
            or ql in str(h.get("id", "")).lower()
            or any(ql in str(m.get("name", "")).lower() for m in h.get("members", []) if isinstance(m, dict))
        ]
    return {
        "total": len(items),
        "households": [_public_household(h) for h in items[offset : offset + limit]],
    }


@app.post("/api/households")
def add_household(household: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(household, dict):
        raise HTTPException(status_code=400, detail="Invalid household payload")
    hh_id = str(household.get("id") or "").strip()
    family_name = str(household.get("familyName") or household.get("headName") or "").strip()
    village = str(household.get("village") or "").strip()
    if not hh_id or not family_name or not village:
        raise HTTPException(status_code=400, detail="Household requires non-empty id, familyName, and village")

    normalized: Dict[str, Any] = {
        **household,
        "id": hh_id,
        "familyName": family_name,
        "village": village,
        "block": str(household.get("block") or "Chandrapuri"),
        "houseNumber": str(household.get("houseNumber") or ""),
        "members": (
            [dict(m) for m in household.get("members", []) if isinstance(m, dict)]
            if isinstance(household.get("members"), list)
            else []
        ),
        "pendingActivities": (
            list(household.get("pendingActivities"))
            if isinstance(household.get("pendingActivities"), list)
            else []
        ),
        "highRisk": bool(household.get("highRisk", False)),
    }

    for idx, existing in enumerate(households_db):
        if existing.get("id") == hh_id:
            households_db[idx] = normalized
            return {"status": "updated", "id": hh_id}

    households_db.insert(0, normalized)
    return {"status": "created", "id": hh_id}


@app.get("/api/referrals")
def list_referrals() -> Dict[str, Any]:
    return {"referrals": referral_store.referrals}


@app.post("/api/referrals")
def create_referral(req: ReferralCreate) -> Dict[str, Any]:
    payload = req.model_dump()
    if not str(payload.get("id") or "").strip():
        payload["id"] = f"REF-{len(referral_store.referrals) + 501}"
    created = referral_store.add(payload)
    return {"referral": created, "smsSummary": build_compact_sms(created)}


@app.post("/api/referrals/sync")
def sync_referrals() -> Dict[str, Any]:
    return referral_store.flush_queued()


@app.post("/api/referrals/{referral_id}/share")
def create_referral_share(
    referral_id: str,
    request: Request,
    regenerate: bool = Query(default=False),
) -> Dict[str, Any]:
    base_url = os.environ.get("PUBLIC_APP_URL", "").strip() or str(request.base_url).rstrip("/")
    try:
        return referral_store.create_or_get_share_link(
            referral_id=referral_id,
            base_url=base_url,
            force_regenerate=regenerate,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Referral not found")


@app.post("/api/referrals/{referral_id}/revoke")
def revoke_referral_share(referral_id: str) -> Dict[str, Any]:
    if referral_store.get_referral(referral_id) is None:
        raise HTTPException(status_code=404, detail="Referral not found")
    return referral_store.revoke_share_links(referral_id)


@app.get("/api/shared-report/{token}")
def get_shared_report_json(token: str) -> Dict[str, Any]:
    res = referral_store.resolve_share_token(token)
    if not res.get("valid"):
        reason = res.get("reason", "invalid")
        status_code = 410 if reason in ("revoked", "expired") else 404
        raise HTTPException(status_code=status_code, detail=f"Share link is {reason}")
    return res


@app.get("/shared-report/{token}", response_class=HTMLResponse)
def view_shared_report(token: str) -> HTMLResponse:
    res = referral_store.resolve_share_token(token)
    if not res.get("valid"):
        reason = res.get("reason", "invalid")
        msg = {
            "revoked": "This referral sharing link has been revoked by the health worker.",
            "expired": "This referral sharing link has expired.",
            "not_found": "The associated referral record could not be found.",
        }.get(reason, "This referral sharing link is invalid.")
        err_html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Referral Report Unavailable</title>
<style>body{{font-family:Inter,system-ui,sans-serif;background:#F7F5EF;color:#17243A;margin:0;padding:24px;display:flex;justify-content:center;align-items:center;min-height:100vh}}
.card{{background:#fff;border:1px solid #E7E5DF;border-radius:10px;padding:28px;max-width:460px;width:100%;text-align:center}}
h1{{font-size:20px;margin:0 0 10px;color:#C65B55}}p{{color:#697386;font-size:14px;line-height:1.5;margin:0}}</style>
</head><body><div class="card"><h1>Report Unavailable</h1><p>{html.escape(msg)}</p></div></body></html>"""
        return HTMLResponse(content=err_html, status_code=410 if reason in ("revoked", "expired") else 404, headers={"Cache-Control": "no-store"})

    r = res["referral"]
    esc = html.escape
    age_str = f", {esc(str(r.get('age')))}y" if r.get("age") else ""
    body_html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Referral Summary — {esc(str(r.get('id', '')))}</title>
<style>
body{{font-family:Inter,system-ui,-apple-system,sans-serif;background:#F7F5EF;color:#17243A;margin:0;padding:20px}}
.doc{{background:#fff;border:1px solid #E7E5DF;border-radius:10px;max-width:640px;margin:0 auto;padding:24px}}
.top{{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E7E5DF;padding-bottom:14px;margin-bottom:16px}}
.badge{{background:#F0ECF6;color:#17243A;font-size:12px;font-weight:600;padding:4px 10px;border-radius:6px}}
h1{{font-size:20px;margin:0}} .sub{{color:#697386;font-size:12px;margin-top:4px}}
.row{{margin-bottom:12px}} .lbl{{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#697386;margin-bottom:2px}}
.val{{font-size:15px;color:#17243A;line-height:1.45}}
.btn{{margin-top:18px;background:#17243A;color:#fff;border:none;border-radius:6px;padding:10px 16px;font-size:13px;font-weight:600;cursor:pointer}}
@media print{{.btn{{display:none}} body{{background:#fff;padding:0}} .doc{{border:none}}}}
</style></head><body>
<div class="doc">
  <div class="top">
    <div><h1>Referral Summary</h1><div class="sub">Swasthya Saathi · ID: {esc(str(r.get('id', '')))}</div></div>
    <span class="badge">{esc(str(r.get('priority', 'high')).upper())}</span>
  </div>
  <div class="row"><div class="lbl">Patient</div><div class="val">{esc(str(r.get('patientName', '')))}{age_str}</div></div>
  <div class="row"><div class="lbl">Reason for Referral</div><div class="val">{esc(str(r.get('reason', '')))}</div></div>
  <div class="row"><div class="lbl">Destination Facility</div><div class="val">{esc(str(r.get('destination', '')))}</div></div>
  <div class="row"><div class="lbl">Category &amp; Village</div><div class="val">{esc(str(r.get('category', '')))} · {esc(str(r.get('village', '')))}</div></div>
  <div class="row"><div class="lbl">Date &amp; Status</div><div class="val">{esc(str(r.get('createdAt', '')))} · {esc(str(r.get('status', 'pending')).upper())}</div></div>
  {f'<div class="row"><div class="lbl">Notes</div><div class="val">{esc(str(r.get("notes", "")))}</div></div>' if r.get("notes") else ''}
  <button class="btn" onclick="window.print()">Print / Save PDF</button>
</div></body></html>"""
    return HTMLResponse(content=body_html, headers={"Cache-Control": "no-store"})


@app.get("/api/metrics")
def get_metrics() -> Dict[str, Any]:
    corpus_kb = round(rag_engine.corpus_size_bytes() / 1024, 2)
    hc05_dir = find_hc05_data_dir(DATA_DIR)
    if hc05_dir is not None and (hc05_dir / "household_register.csv").exists():
        reg_bytes = (hc05_dir / "household_register.csv").stat().st_size
        if (hc05_dir / "households.csv").exists():
            reg_bytes += (hc05_dir / "households.csv").stat().st_size
        reg_kb = round(reg_bytes / 1024, 2)
    else:
        reg_path = DATA_DIR / "households_500.json"
        reg_kb = round(reg_path.stat().st_size / 1024, 2) if reg_path.exists() else 0.0
    mem = measure_memory_mb()
    return {
        "memoryRssMb": mem["current_rss_mb"],
        "peakRamMb": mem["peak_ram_mb"],
        "ramMeasurementMethod": mem["ram_measurement_method"],
        "modelSizeMb": measure_model_size_mb(llm_loaded=rag_engine._llm is not None),
        "protocolCorpusKb": corpus_kb,
        "register500Kb": reg_kb,
        "protocolChunks": len(rag_engine.chunks),
        "householdsCount": len(households_db),
        "llmLoaded": rag_engine._llm is not None,
    }


@app.get("/api/voice/status")
def voice_status() -> Dict[str, Any]:
    return get_offline_voice_status()


@app.post("/api/voice/transcribe")
def voice_transcribe(req: VoiceTranscribeRequest) -> Dict[str, Any]:
    try:
        return transcribe_offline_audio(
            req.audioBase64,
            language=req.language,
            ui_language=req.uiLanguage,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/voice/speak")
def voice_speak(req: VoiceSpeakRequest) -> Response:
    try:
        wav_bytes, meta = synthesize_offline_speech(
            req.text,
            language=req.language,
            rate=req.rate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-Voice-Engine": str(meta["engine"]),
            "X-Voice-Lang": str(meta["language"]),
            "X-Latency-Ms": str(meta["latencyMs"]),
        },
    )


class PaperImportExtractRequest(BaseModel):
    imageBase64: str = Field(..., min_length=16)
    mimeType: str = Field(default="image/jpeg", max_length=64)
    rawTextOverride: Optional[str] = Field(default=None, max_length=8000)


@app.post("/api/paper-import/extract")
def paper_import_extract(req: PaperImportExtractRequest) -> Dict[str, Any]:
    """Online-only OCR extraction + H5 register matching (no automatic mutation)."""
    try:
        if req.rawTextOverride is not None and req.rawTextOverride.strip():
            raw_text = req.rawTextOverride.strip()
            provider = "text-override"
        else:
            raw_text, provider = call_online_ocr(req.imageBase64, mime_type=req.mimeType)
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Online OCR unavailable: {exc}",
        ) from exc

    extracted = parse_paper_record_text(raw_text)
    match = match_household_register(extracted)
    fingerprint = compute_record_fingerprint(extracted, match)
    return {
        "provider": provider,
        "extracted": extracted,
        "match": match,
        "fingerprint": fingerprint,
    }
