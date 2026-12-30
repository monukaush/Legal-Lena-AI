# Legal Lena AI — Smart Legal Document Analyzer

An AI-assisted legal document platform built with **React (Vite + Tailwind CSS v4)**, **Django 6.1.4 + Django REST Framework**, **Simple JWT**, and **PostgreSQL**.

## Completed Phases

### Phase 1: Accounts Module (`backend/accounts/`)
- User registration with username & case-insensitive email uniqueness, password strength validation, and email verification dispatch.
- Case-insensitive email login backend alongside Django's default username `ModelBackend`.
- Versioned JWT access & refresh tokens (`token_version` claim), token rotation, refresh blacklisting, and owner-only logout.
- Profile retrieval & update (`PUT`/`PATCH`), password change (revokes existing sessions), forgot/reset password, and SHA-256 single-use email verification tokens.
- Endpoint-scoped DRF throttling and Django Admin integration.
- Documentation: [backend/accounts/README.md](backend/accounts/README.md)

### Phase 2: Frontend–Backend Authentication Integration (`frontend/`)
- Centralized Fetch API client (`frontend/src/services/api.js`) with single-flight JWT refresh queue, retry-on-401, XHR multipart upload progress, and authenticated blob downloads.
- Environment-based API URL (`frontend/.env.example` → `VITE_API_BASE_URL=http://127.0.0.1:8000/api/`).
- Live integration for `LoginPage`, `SignupPage` (`/signup` & `/register`), `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage`, `ProfilePage` (edit profile + change password + resend verification), `SettingsPage`, `Navbar`, and `ProtectedRoute` / `GuestRoute`.
- Demo login shortcuts and mock user data removed from the authentication flow.
- **Security Trade-Off Note**: Access tokens are cached in memory and tokens persist in `localStorage` ("Remember this device" checked) or `sessionStorage` (unchecked). Web storage is accessible to JS and therefore not immune to XSS; for hardened production deployments, move refresh tokens to `HttpOnly; Secure; SameSite` cookies.

### Phase 3: Documents Management Module (`backend/documents/` + `frontend/`)
- `Document` model in PostgreSQL with owner foreign key, indexes, `file_size > 0` check constraint, and private per-user media storage (`media/documents/user_<id>/<uuid>.<ext>`).
- Strict content validation (magic bytes for PDF, OOXML zip validation & 100 MB cap for DOCX, strict UTF-8 / binary check for TXT, path-traversal filename sanitization).
- Real server-side text extraction via **PyMuPDF** (page-by-page PDF, encrypted & scanned/OCR-required detection), **python-docx** (paragraphs + tables), and UTF-8 TXT.
- Endpoints: upload, paginated/searchable/filterable list, metadata details, authenticated attachment download, safe owner-only delete (with `post_delete` `on_commit` file cleanup), and page-structured text retrieval.
- Connected `UploadPage`, `DocumentsPage`, `DocumentsContext`, `DashboardPage`, and `HistoryPage` to the live Django APIs.
- Documentation: [backend/documents/README.md](backend/documents/README.md)

## Running Locally

### Backend (Django + PostgreSQL)
```powershell
cd backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver
```
Backend URL: `http://127.0.0.1:8000/`

### Frontend (React + Vite)
```powershell
cd frontend
npm install
npm run dev
```
Frontend URL: `http://localhost:5173/` (configured in `CORS_ALLOWED_ORIGINS`).

### Running Tests & Build
```powershell
# Backend automated tests (47 tests: 31 accounts + 16 documents)
backend\venv\Scripts\python.exe backend\manage.py test accounts documents --verbosity=2

# Frontend production build
npm --prefix frontend run build
```

## Remaining Future Phases (Not Yet Implemented)
- **Phase 4**: AI Analysis & risk scoring backend (`backend/analysis/`).
- **Phase 5**: RAG Legal AI Chatbot (`backend/chatbot/`), Contract Comparison (`backend/comparison/`), and PDF Reports backend (`backend/reports/`).
- **OCR Pipeline**: Scanned/image-only PDFs are stored and honestly flagged as `ocr_required` until OCR is added.
