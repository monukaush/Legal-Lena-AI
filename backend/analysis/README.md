# Legal Lena AI — Document Analysis Module (Phase 4)

AI-assisted preliminary legal document screening, structured clause extraction, evidence/page grounding verification, and explainable risk scoring powered by **Google Gemini API**, **Django 6.1.4**, **Django REST Framework**, and **PostgreSQL**.

> **Legal Safety Notice:** This module provides preliminary automated legal document screening and educational information — **not** professional legal advice. Findings distinguish potential risks, ambiguities, and missing protections from confirmed legal violations. Risk scores reflect weighted screening signals, never the probability that a contract is illegal.

---

## Database Model (`analysis.Analysis`)

| Field | Type | Description |
| ----- | ---- | ----------- |
| `id` | `BigAutoField` | Primary key |
| `user` | `ForeignKey(User)` | Owner of the analysis (`CASCADE`) |
| `document` | `ForeignKey(Document)` | Source uploaded document (`CASCADE`) |
| `document_type` | `CharField(120)` | Detected document type (e.g., `Non-Disclosure Agreement`, `Non-Legal Document`) |
| `is_legal_contract` | `BooleanField` | Whether the AI determined the document is a legal contract/agreement |
| `non_legal_reason` | `TextField` | Explanation when document is not a legal contract |
| `summary` | `TextField` | Concise summary grounded in the extracted document text |
| `risk_score` | `PositiveSmallIntegerField` (nullable) | Explainable 0–100 screening exposure index (`CheckConstraint`: `NULL` or `0–100`) |
| `risk_level` | `CharField(20)` | `low`, `medium`, `high`, or `not_applicable` |
| `risk_breakdown` | `JSONField` | Transparent formula, weights, counts, capped points, and interpretation |
| `identified_clauses` | `JSONField` | Key clauses found with evidence quotes, verification flags, and page references |
| `risky_clauses` | `JSONField` | Potential risks (`potential_risk`, `ambiguity`, `one_sided_term`, `missing_protection`) |
| `missing_clauses` | `JSONField` | Potentially absent standard clauses based on detected `document_type` |
| `suggestions` | `JSONField` | Practical review suggestions prioritized as `low`/`medium`/`high` |
| `analysis_status` | `CharField(25)` | `pending`, `processing`, `completed`, `not_applicable`, `failed` |
| `error_message` | `TextField` | Safe error diagnostic when analysis fails (no credentials or stack traces) |
| `ai_provider` | `CharField(50)` | Provider identifier (`google_gemini`) |
| `ai_model` | `CharField(100)` | Model used (e.g., `gemini-2.5-flash`) |
| `disclaimer` | `TextField` | Explicit preliminary screening disclaimer |
| `created_at` | `DateTimeField` | Creation timestamp (indexed) |
| `updated_at` | `DateTimeField` | Last update timestamp |

---

## Explainable Risk Scoring Methodology

Server-side deterministic formula computed from sanitized findings (`is_illegality_probability: false`):

- **Risky Clauses Component (max 75 pts):** `high = 18`, `medium = 10`, `low = 4`
- **Missing Clauses Component (max 25 pts):** `high = 7`, `medium = 4`, `low = 2`
- **Total Score:** `min(100, risky_points + missing_points)`
- **Levels:**
  - `0–30`: `low` (`Low Risk`)
  - `31–60`: `medium` (`Medium Risk`)
  - `61–100`: `high` (`High Risk`)
  - Non-legal / failed documents: `risk_score = null`, `risk_level = not_applicable`

---

## Environment Variables (`backend/.env`)

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `GEMINI_API_KEY` | *(required for live calls)* | Google Gemini API key (sent via `x-goog-api-key` header, never URL query params) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name |
| `GEMINI_API_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta` | Gemini REST API base URL |
| `GEMINI_TIMEOUT_SECONDS` | `60` | Request timeout in seconds |
| `MIN_ANALYSIS_TEXT_CHARS` | `100` | Minimum meaningful characters required before screening |
| `MIN_ANALYSIS_WORDS` | `15` | Minimum word count required before screening |
| `MAX_ANALYSIS_INPUT_CHARS` | `120000` | Character budget sent to Gemini |
| `THROTTLE_DOCUMENT_ANALYSIS` | `20/hour` | Per-user DRF throttle for `POST /api/analysis/analyze/` |
| `ANALYSIS_LOG_LEVEL` | `INFO` | Logger verbosity for `analysis` |

---

## API Endpoints

All endpoints require `Authorization: Bearer <access_token>` and enforce owner-only access (`401` unauthenticated, `403` cross-user).

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `POST` | `/api/analysis/analyze/` | Run Gemini screening on `{ "document_id": <id> }` |
| `GET` | `/api/analysis/` | Paginated list of caller's analyses (`search`, `document_id`, `analysis_status`, `risk_level`, `ordering`, `page`, `page_size`) |
| `GET` | `/api/analysis/<id>/` | Full structured analysis record |
| `DELETE` | `/api/analysis/<id>/` | Delete caller's analysis record (leaves source `Document` intact) |
