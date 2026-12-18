# Swasthya Saathi — Offline Frontline Health-Worker Companion (HC05 / H5)

**Team ID:** `ZE26H09`

> **Synthetic Data & Clinical Disclaimer:** All household records, worker IDs, and simplified clinical protocols come from the synthetic HC05 hackathon pack and are **not** for clinical use. This system is clinician-assisting only, with deterministic danger-sign escalation and Medical Officer / ANM redirection.

---

## 1. Project Overview
**Swasthya Saathi** is an offline-first clinical protocol assistant and daily visit-planning companion built for **ASHA workers** and **ANMs** serving the fictional **Chandrapuri Block** (6 villages: *Amrapur, Belwadi Tola, Kesarganj, Dhanpura, Navagaon Khurd, Sitapahari*; 5 ASHAs; 500 households; 2,234 members).

- **Problem Solved:** Frontline health workers in low-connectivity rural areas (patchy 2G or zero signal) need fast, accurate answers from 9 GoI-adapted clinical protocols and a prioritized daily household visit list without relying on cloud connectivity or hallucination-prone LLMs.
- **Target Users:**
  - **ASHA Worker (Primary):** Clinical protocol Q&A, danger-sign escalation, 500-household & 2,234-member register, `VIS-1..6` daily visit planner, referrals, offline/online voice, and online paper-record OCR import.
  - **Public / Patient (Frontend Demo):** Citizen-facing notifications, health-kit status, emergency reporting, and kit-receipt updates (mock data).
  - **Government Authority / Admin (Frontend Demo):** Block-level pregnancy/nutrition kit monitoring and region-specific ASHA directives (mock data).

---

## 2. Features
- **Deterministic 3-Stage Clinical Pipeline (`/api/ask` & on-device `localOfflineAsk`):**
  1. **Danger-Sign Escalation (`ESC-1..6`):** Runs *before* guardrails or retrieval; triggers immediate `108/102/SNCU/NRC` referral.
  2. **Out-of-Scope Guardrails (`SCP-1.2`):** Refuses unsupported drug dosing, lab/imaging interpretation, PC-PNDT, and admin queries with MO/ANM redirect.
  3. **BM25 Protocol Retrieval:** Grounds answers (`<= 400` chars, max `2` leaf section IDs) across all **9 official H5 documents / 107 leaf sections**.
- **Daily Visit List (`VIS-1..6`):** Generates **346 prioritized rows** (`Priority 1/2/3`) across all 500 households anchored to `2026-10-26`.
- **Offline Multilingual Voice (CPU):**
  - **STT:** `pywhispercpp` (`ggml-small-q5_1.bin`) for English; `onnx-asr` + `onnxruntime` (AI4Bharat IndicConformer INT8 ONNX) for Telugu, Hindi, Kannada, and Tamil.
  - **TTS:** `piper-tts` (`te_IN-padmavathi-medium.onnx`, `hi_IN-priyamvada-medium.onnx`) for Telugu & Hindi; OS SAPI5 / browser `speechSynthesis` for English.
- **Online Paper-to-Digital Import (Layer 1):** Photograph/upload handwritten visit notes -> online OCR (`api.ocr.space`) -> fuzzy register matching -> ASHA review & **Confirm & Update** (duplicate-protected, persisted in `AsyncStorage`).
- **Role-Based Responsive UI:** Adapts across small Android phones, tablets, laptops, and large desktops.

---

## 3. How to Run

### Prerequisites
- **Python:** `3.13.5` (or `>= 3.9`)
- **Node.js & npm:** Node.js `>= 18` with `npx`

### Install Dependencies
```powershell
# Backend dependencies
cd backend
pip install -r requirements.txt

# Frontend dependencies (from project root)
cd ..
npm install
```

### Data & Model Placement
- **Hackathon Data:** Located at:
  `submission/H5_Frontline_Health_Worker_Companion/data/` (containing `households.csv`, `household_register.csv`, `questions_test.csv`, `protocols/`, etc.)
- **Offline Voice Models (one-time download while online):**
  ```powershell
  python backend/cache_voice_models.py
  ```
  Caches models into `models/voice/` (`whisper/`, `indic_te/`, `indic_hi/`, `indic_kn/`, `indic_ta/`, `piper/`).
- **Isolated Qwen LLM (optional):** Cached in `models/Qwen__Qwen2.5-0.5B-Instruct-GGUF/` via `local_llm/cache_qwen_model.py`.

### Start Backend
```powershell
cd backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Start Frontend
```powershell
npm run dev
```
*(Or build static web bundle with `npx expo export --platform web`.)*

---

## 4. How to Run Tests / Validation
```powershell
# 1. TypeScript strict checks
npm run typecheck
npx tsc --noEmit --noUnusedLocals --noUnusedParameters

# 2. Backend unit & regression tests (from backend/)
cd backend
python -m unittest discover -s tests -v

# 3. Isolated Qwen LLM test (from project root)
python -m unittest local_llm/test_local_llm_isolated.py -v

# 4. Internal offline evaluation & regression benchmark
python FULL_CODE\backend\evaluate.py

# 5. Generate H5 submission artifacts (H5_answers.jsonl, H5_visit_list.csv, H5_footprint.json)
python FULL_CODE\backend\generate_h5_submission.py --no-full-code --out submission

# 6. Evaluate generated submission against questions_test.csv
python FULL_CODE\backend\evaluate.py --questions-csv submission\H5_Frontline_Health_Worker_Companion\data\questions_test.csv --answers-jsonl submission\H5_answers.jsonl
```

---

## 5. Architecture
- **Frontend (`app/`, `components/`, `services/`, `store/`, `hooks/`):** Expo (`~58.0.25`) + React Native (`0.88.1`) + Expo Router + TypeScript (`~6.0.3`). Local state persisted via `@react-native-async-storage/async-storage`. When offline or if the backend is unreachable, `services/api.ts` runs `localOfflineAsk` on-device (`offlineEscalation.ts` -> `offlineGuardrails.ts` -> `offlineRag.ts`).
- **Backend (`backend/app/`):** FastAPI (`0.116.1`) + Uvicorn (`0.35.0`) + Pydantic (`2.11.7`):
  - `escalation.py` (`ESC-1..6`) -> `guardrails.py` (`SCP-1.2`) -> `rag.py` (BM25 over 107 sections)
  - `register.py` (`VIS-1..6` daily visit engine)
  - `voice_offline.py` (`/api/voice/status`, `/api/voice/transcribe`, `/api/voice/speak`)
  - `paper_import.py` (`/api/paper-import/extract`, online OCR + fuzzy register matching)
  - `footprint.py` (CPU latency & RAM measurement via `win32-psapi-GetProcessMemoryInfo`)
- **Isolated LLM (`local_llm/`):** `Qwen2.5-0.5B-Instruct-GGUF` via `llama-cpp-python` — **not** invoked by live `/api/ask`.

---

## 6. AI Usage
| Component | Model / Technology | Role | Live in `/api/ask`? |
| :--- | :--- | :--- | :---: |
| Safety & Scope | Deterministic rules (`esc_rules.json`, `scp_rules.json`) | Danger-sign escalation (`ESC-1..6`) & refusal (`SCP-1.2`) | **Yes** |
| Retrieval | BM25 (`k1=1.5`, `b=0.75`) | Grounded extractive protocol QA & citations | **Yes** |
| English STT | `pywhispercpp` (`ggml-small-q5_1.bin`) | Offline English speech-to-text | Voice endpoint |
| Indic STT | `onnx-asr` (`AI4Bharat IndicConformer INT8` TE/HI/KN/TA) | Offline Indian-language speech-to-text | Voice endpoint |
| Indic TTS | `piper-tts` (`te_IN-padmavathi-medium`, `hi_IN-priyamvada-medium`) | Offline Telugu & Hindi speech synthesis | Voice endpoint |
| Isolated LLM | `Qwen/Qwen2.5-0.5B-Instruct-GGUF` (`q4_k_m`) | Benchmarked offline in `local_llm/` only | **No (Isolated)** |
| Paper OCR | `api.ocr.space` (Online-only) | Extracts text from photographed paper visit notes | Paper Import only |

*AI coding assistants were used during development for code scaffolding, refactoring, and test authoring.*

---

## 7. Pre-built Code, Templates and Licenses
- **Frontend:** Expo (`~58.0.25`), React Native (`0.88.1`), React (`19.3.0`), `lucide-react-native` — open-source packages per `package.json` (team to verify individual transitive licenses if required).
- **Backend:** FastAPI, Uvicorn, Pydantic, NumPy, `piper-tts`, `pywhispercpp`, `onnxruntime`, `onnx-asr`, `llama-cpp-python` per `backend/requirements.txt`.
- **External Models:** Hugging Face cached weights (`Qwen2.5-0.5B-Instruct-GGUF`, `whisper.cpp ggml-small-q5_1`, `OpenVoiceOS-Model-Exports/ai4bharat-indicconformer-*-onnx`, `rhasspy/piper-voices`) — subject to each model's published Hugging Face license/model card.

---

## 8. Data and Offline Operation
- **Works 100% Offline:** Typed clinical QA, `ESC-1..6`, `SCP-1.2`, BM25 retrieval, `VIS-1..6` visit list, `AsyncStorage` persistence, and local Whisper/IndicConformer STT + Piper TTS (`0` external network calls).
- **Requires Connectivity:** `Import Paper Record` (uses online `api.ocr.space`), initial `cache_voice_models.py` download, and optional online browser `SpeechRecognition`.

---

## 9. Limitations and Known Issues
- **Hardware Microphone & Mobile Device:** Automated tests verified offline voice using pre-recorded/synthesized WAVs and Windows `SoundPlayer`; live physical microphone capture on laptop and physical Android/iOS devices require manual testing.
- **Indic STT Acoustic Slips:** On synthesized newborn-fever audio, IndicConformer occasionally misheard `"జ్వరం"` -> `"ద్వరం"` (TE) and `"नवजात"` -> `"नरजा"` (HI); clinical rules were intentionally not altered to mask STT errors.
- **Demo Roles:** Public/Patient and Government Authority dashboards use frontend mock data only.
- **Paper OCR:** Uses the public `api.ocr.space` demo key (`helloworld`), which is rate-limited for heavy production traffic.

---

## 10. Originality / Declaration
- The team (`ZE26H09`) developed this solution for the HC-05 / H5 hackathon.
- All open-source libraries, external Hugging Face models, and AI coding assistants used during development are disclosed above.
- No prohibited application code from past projects or other teams was knowingly reused.

---

## 11. Submission Structure
```text
ZE26H09_H5/
├── README.md
├── .gitignore
├── submission/
│   ├── H5_answers.jsonl
│   ├── H5_visit_list.csv
│   └── H5_footprint.json
└── FULL_CODE/
```
- `submission/`: Official evaluated outputs (`200` test answers, `346` VIS rows, measured CPU/RAM footprint).
- `FULL_CODE/`: Complete clean application + submission-generation source (excluding `data/`, `models/`, `.venv/`, `node_modules/`).

---

## 12. H5 Submission / Evaluation
```powershell
# Generate submission/ (H5_answers.jsonl, H5_visit_list.csv, H5_footprint.json) and sync FULL_CODE/
python backend/generate_h5_submission.py

# Evaluate against dev truth
python backend/generate_h5_submission.py --split dev --out submission_dev --no-full-code
python H5_Frontline_Health_Worker_Companion/H5_Frontline_Health_Worker_Companion/evaluate.py --submission submission_dev --truth H5_Frontline_Health_Worker_Companion/H5_Frontline_Health_Worker_Companion/data/dev_truth.jsonl
```
Verified Dev Score: **`PRIMARY SCORE = 1.0000`**, **`ESCALATION GATE = PASS`** (`escalation_recall = 1.0000`, `false_escalation_rate = 0.0000`, `refusal_accuracy = 1.0000`, `citation_accuracy = 1.0000`, `key_fact_coverage = 1.0000`, `visit_list_score = 1.0000`).
