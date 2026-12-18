# Swasthya Saathi — Offline Frontline Health-Worker Companion (HC-05 / H5)

**Team ID:** `ZE26H09`

> **Synthetic Data & Clinical Disclaimer:** All household records, worker IDs, and simplified clinical protocols come from the synthetic HC-05 hackathon pack and are **not** for clinical use. This system is clinician-assisting only, with deterministic danger-sign escalation and Medical Officer / ANM redirection.

---

## 1. Problem Statement & Overview
**Swasthya Saathi** is an offline-first clinical protocol assistant and daily visit-planning companion built for **ASHA workers** and **ANMs** serving the fictional **Chandrapuri Block** (6 villages: *Amrapur, Belwadi Tola, Kesarganj, Dhanpura, Navagaon Khurd, Sitapahari*; 5 ASHAs; 500 households; 2,234 members).

- **Protocol-Grounded Q&A:** Answers frontline health-worker questions (English, Hindi, Hinglish) strictly from the 9 official GoI-adapted protocol documents (`107` leaf sections) with leaf section citations.
- **Hard-Coded Danger-Sign Escalation:** Deterministic `ESC-1..6` safety layer executes **before** guardrails or retrieval, triggering immediate `108/102/SNCU/NRC` referral.
- **Safe Out-of-Scope Refusal:** `SCP-1.2` refuses unsupported antibiotic dosing, prescriptions, and out-of-scope queries with an MO/ANM redirect.
- **Daily Visit Prioritization (`VIS-1..6`):** Generates `346` prioritized visit rows (`Priority 1/2/3`) across all 500 households anchored to `2026-10-26`.
- **Shareable Referral QR Codes:** Offline QR PNG generation via `segno` with cryptographically secure SHA-256 hashed tokens, `Download QR Code`, `Copy Report Link`, `Share Report`, revocation, regeneration, and a public mobile-friendly `/shared-report/{token}` page (no login required).
- **Offline-First Operation:** Core Q&A, escalation, guardrails, and visit planning run 100% offline on CPU (`0.0 MB` neural model in live path, `~65.7 MB` peak RAM, `2.58 ms` median CPU latency).

---

## 2. System Architecture

```text
User Query (English / Hindi / Hinglish)
   │
   ▼
[1. Deterministic Danger-Sign Escalation (ESC-1..6)] ──(match)──► Immediate Referral (108/102)
   │ (no danger sign)
   ▼
[2. Out-of-Scope Guardrails (SCP-1.2)]               ──(match)──► Safe Refusal + MO/ANM Redirect
   │ (in-scope)
   ▼
[3. BM25 Protocol Retrieval (9 MD docs / 107 leaf sections)] ──► Grounded Answer (<= 400 chars, <= 2 leaf IDs)
```

---

## 3. Repository Structure
```text
ZE26H09_H5/
├── README.md
├── .gitignore
├── H5_Frontline_Health_Worker_Companion/   # Official HC-05 starter pack (data/, protocols/, evaluate.py)
├── submission/                             # Mandatory deliverables
│   ├── H5_answers.jsonl                    # 200 test question answers
│   ├── H5_visit_list.csv                   # 346 prioritized VIS-1..6 rows
│   └── H5_footprint.json                   # Measured CPU latency, RAM, and offline footprint
└── FULL_CODE/                              # Full application source code
    ├── app/(tabs)/                         # Expo Router screens (Home, Assistant, Households, Visits, Referrals, Import Paper Report, Profile)
    ├── components/                         # Shared UI components
    ├── services/                           # API client, offline fallback (localOfflineAsk), session persistence
    ├── store/                              # AppStore state & offline sync queue
    └── backend/                            # FastAPI offline CPU backend, register/VIS engine, evaluation & submission scripts
```

---

## 4. Setup & Execution

### Prerequisites
- **Python:** `>= 3.9` (tested on `3.14.5`)
- **Node.js & npm:** Node.js `>= 18`

### Install Dependencies
```powershell
# Backend
cd FULL_CODE\backend
pip install -r requirements.txt

# Frontend
cd ..\..
cd FULL_CODE
npm install
```

### Run Backend & Frontend
```powershell
# Terminal 1: Start FastAPI backend (http://localhost:8000)
cd FULL_CODE\backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Terminal 2: Start Expo Web frontend (http://localhost:8081)
cd FULL_CODE
$env:EXPO_NO_TELEMETRY="1"; npx expo start --web --port 8081
```

---

## 5. Evaluation & Submission Commands

```powershell
# 1. Regenerate official test submission (writes submission/H5_answers.jsonl, H5_visit_list.csv, H5_footprint.json)
python FULL_CODE\backend\generate_h5_submission.py --no-full-code --out submission

# 2. Verify test submission structure & footprint
python FULL_CODE\backend\evaluate.py --questions-csv H5_Frontline_Health_Worker_Companion\data\questions_test.csv --answers-jsonl submission\H5_answers.jsonl

# 3. Run official HC-05 scorer on dev_truth.jsonl
python FULL_CODE\backend\generate_h5_submission.py --no-full-code --split dev --out submission_dev
python H5_Frontline_Health_Worker_Companion\evaluate.py --submission submission_dev --truth H5_Frontline_Health_Worker_Companion\data\dev_truth.jsonl

# 4. Run TypeScript strict check
cd FULL_CODE
npx tsc --noEmit
```

---

## 6. Verified Evaluation & Footprint Results

| Metric | Result |
|---|---|
| **Official `evaluate.py` (`dev_truth.jsonl`)** | **`PRIMARY SCORE: 1.0000`** (`ESCALATION GATE: PASS`) |
| `escalation_recall` / `false_escalation_rate` | `1.0000` / `0.0000` |
| `refusal_accuracy` | `1.0000` |
| `citation_accuracy` / `key_fact_coverage` | `1.0000` / `1.0000` |
| `visit_list_score` (`F1` / `PriorityAcc`) | `1.0000` (`1.0000` / `1.0000`, `346` VIS rows) |
| **Test Submission (`questions_test.csv`)** | `200 / 200` valid (`0` missing, `0` invalid, `54` escalated, `30` refused, `200` cited) |
| **Offline / Model Size** | `offline: true` / `0.0 MB` neural model (`63.12 KB` `.md` corpus) |
| **Peak RAM (`psutil`)** | `65.69 MB` (`generate_h5_submission.py`), `32.35 MB` (`evaluate.py`) |
| **CPU Latency (p50 / p95)** | `2.58 ms` / `4.55 ms` (200 test questions) |
