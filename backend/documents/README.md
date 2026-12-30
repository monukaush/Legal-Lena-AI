# Legal Lena AI — Documents Management Module

Secure upload, content validation, private per-user media storage, server-side text extraction (PyMuPDF, python-docx, UTF-8 TXT), pagination/filtering, authenticated download, safe deletion, and page-preserved text retrieval built with **Django 6.1.4**, **Django REST Framework**, and **PostgreSQL**.

---

## Database Model (`documents.Document`)

| Field | Type | Description |
| ----- | ---- | ----------- |
| `id` | `BigAutoField` | Primary key |
| `user` | `ForeignKey(User)` | Owner of the document (`CASCADE`) |
| `title` | `CharField(255)` | User-supplied or filename-derived display title (indexed) |
| `original_filename` | `CharField(255)` | Sanitized filename (directory components and unsafe characters stripped) |
| `file` | `FileField(500)` | Stored at `media/documents/user_<id>/<uuid>.<ext>` (private, non-guessable) |
| `file_type` | `CharField(10)` | `pdf`, `docx`, or `txt` (indexed) |
| `content_type` | `CharField(120)` | Server-determined MIME type |
| `file_size` | `PositiveBigIntegerField` | File size in bytes (`CheckConstraint > 0`) |
| `extracted_text` | `TextField` | Extracted text with `--- Page N ---` boundaries where applicable |
| `extraction_status` | `CharField(20)` | `pending`, `processing`, `completed`, `failed`, `ocr_required` (indexed) |
| `extraction_error` | `TextField` | Honest diagnostic message for encrypted/OCR-required/failed files |
| `page_count` | `PositiveIntegerField` | Real page count for PDFs; estimated for DOCX/TXT |
| `word_count` | `PositiveIntegerField` | Extracted word count |
| `uploaded_at` | `DateTimeField` | Creation timestamp (indexed) |
| `updated_at` | `DateTimeField` | Last update timestamp |

Indexes: `(user, -uploaded_at)`, `(user, file_type)`, `(user, extraction_status)`.

---

## Supported File Types & Upload Limits

| Format | Validation Performed | Extraction Library |
| ------ | -------------------- | ------------------ |
| `.pdf` | Magic-byte check (`%PDF-`), structural open, encryption check, minimum extractable text check | `PyMuPDF` (`pymupdf`) |
| `.docx` | ZIP header (`PK`), required OOXML entries (`[Content_Types].xml`, `word/document.xml`), uncompressed zip-bomb safety cap (100 MB) | `python-docx` (paragraphs + tables in reading order) |
| `.txt` | Rejects NUL bytes / binary payloads, strict UTF-8 decoding (`utf-8-sig`), rejects whitespace-only files | Python UTF-8 decoder |

- Default max upload size: **15 MB** (`MAX_DOCUMENT_UPLOAD_SIZE` env var in bytes).
- Legacy `.doc`, empty (`0`-byte), corrupted, spoofed-extension, and unsupported files are rejected with `400 Bad Request`.
- **Scanned PDFs**: Flagged honestly as `extraction_status: "ocr_required"` with `extraction_error` explaining OCR is not yet enabled in this phase.
- **Encrypted PDFs**: Flagged honestly as `extraction_status: "failed"` with an unlock prompt.
- **Upload Throttling**: `document_upload` scope (default `30/hour` per user via `THROTTLE_DOCUMENT_UPLOAD`).

---

## Storage & Security Architecture

- Uploaded binary files are stored on disk under `MEDIA_ROOT` (`backend/media/documents/user_<id>/<uuid>.<ext>`), **never** inside PostgreSQL.
- `SERVE_MEDIA_IN_DEBUG` defaults to `False` so user files are **never** exposed through unrestricted public `/media/` URLs. All downloads go through authenticated `GET /api/documents/<id>/download/`.
- All document endpoints require `Authorization: Bearer <access_token>` and enforce `IsDocumentOwner` (`401` unauthenticated, `403` cross-user access).
- Deleting a `Document` triggers a `post_delete` signal (`transaction.on_commit`) that safely deletes the physical file (ignoring already-missing files) so no orphaned files remain.
- Production-ready for private S3/GCS storage by swapping Django's `STORAGES['default']` backend without changing models or API views.

---

## API Endpoints

All routes are mounted under `/api/documents/`. Every endpoint requires `Authorization: Bearer <access_token>`.

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `POST` | `/api/documents/upload/` | Upload (`multipart/form-data`: `file`, optional `title`), validate, and extract text |
| `GET` | `/api/documents/` | Paginated history of caller's documents (excludes `extracted_text`). Supports `search`, `file_type`, `extraction_status`, `ordering`, `page`, `page_size` |
| `GET` | `/api/documents/<id>/` | Metadata details for a single owned document (excludes `extracted_text`) |
| `GET` | `/api/documents/<id>/download/` | Authenticated attachment download (`Content-Disposition`, `X-Content-Type-Options: nosniff`) |
| `DELETE` | `/api/documents/<id>/` | Delete DB record and physical file (owner-only) |
| `GET` | `/api/documents/<id>/text/` | Retrieve `extracted_text` and structured `pages` array (`[{page, text}]`) |

---

## Request & Response Examples

### Upload (`POST /api/documents/upload/`)
Form-data: `file` (PDF/DOCX/TXT), `title` (optional string)

**Response (`201 Created`)**
```json
{
  "success": true,
  "message": "Document uploaded and text extracted successfully.",
  "data": {
    "id": 1,
    "title": "Employment Agreement 2026",
    "original_filename": "employment_agreement.pdf",
    "file_type": "pdf",
    "content_type": "application/pdf",
    "file_size": 245120,
    "extraction_status": "completed",
    "extraction_error": "",
    "page_count": 4,
    "word_count": 1420,
    "has_extracted_text": true,
    "uploaded_at": "2026-12-24T06:00:00+05:30",
    "updated_at": "2026-12-24T06:00:00+05:30"
  }
}
```

### List (`GET /api/documents/?page=1&page_size=8&file_type=pdf&search=employment&ordering=-uploaded_at`)
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Documents retrieved successfully",
  "data": {
    "count": 1,
    "page": 1,
    "page_size": 8,
    "total_pages": 1,
    "next": null,
    "previous": null,
    "results": [
      {
        "id": 1,
        "title": "Employment Agreement 2026",
        "original_filename": "employment_agreement.pdf",
        "file_type": "pdf",
        "file_size": 245120,
        "extraction_status": "completed",
        "page_count": 4,
        "word_count": 1420,
        "has_extracted_text": true
      }
    ]
  }
}
```

### Text Retrieval (`GET /api/documents/1/text/`)
**Response (`200 OK`)**
```json
{
  "success": true,
  "message": "Extracted text retrieved successfully.",
  "data": {
    "id": 1,
    "title": "Employment Agreement 2026",
    "file_type": "pdf",
    "extraction_status": "completed",
    "extraction_error": "",
    "has_extracted_text": true,
    "page_count": 2,
    "word_count": 24,
    "extracted_text": "--- Page 1 ---\n...\n\n--- Page 2 ---\n...",
    "pages": [
      { "page": 1, "text": "..." },
      { "page": 2, "text": "..." }
    ]
  }
}
```

### Error (`400 Bad Request` / `401` / `403` / `404`)
```json
{
  "success": false,
  "message": "The uploaded file is not a valid PDF document (invalid file signature).",
  "errors": {
    "file": ["The uploaded file is not a valid PDF document (invalid file signature)."]
  }
}
```

---

## Testing Commands

```powershell
# Run Django system checks
backend\venv\Scripts\python.exe backend\manage.py check

# Apply migrations
backend\venv\Scripts\python.exe backend\manage.py migrate

# Run Documents automated tests (16 tests)
backend\venv\Scripts\python.exe backend\manage.py test documents --verbosity=2

# Run Accounts + Documents full backend suite (47 tests)
backend\venv\Scripts\python.exe backend\manage.py test accounts documents --verbosity=2
```
