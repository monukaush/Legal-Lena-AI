"""File validation and text extraction services for Legal Lena AI documents.

Validates actual file contents (magic bytes / archive structure / encoding)
rather than trusting client-provided MIME types or extensions.
"""

from __future__ import annotations

import io
import os
import re
import zipfile
from dataclasses import dataclass, field

import pymupdf
from django.conf import settings
from docx import Document as DocxDocument

from .ocr_service import is_tesseract_available, ocr_pdf_page

ALLOWED_EXTENSIONS = {
    '.pdf': ('pdf', 'application/pdf'),
    '.docx': (
        'docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ),
    '.txt': ('txt', 'text/plain; charset=utf-8'),
}

PAGE_MARKER_PATTERN = re.compile(r'^--- Page (\d+) ---\s*$', re.MULTILINE)
UNSAFE_FILENAME_CHARS = re.compile(r'[^A-Za-z0-9._\-\s()]')
MAX_DOCX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024  # 100 MB zip-bomb safety cap


class DocumentValidationError(Exception):
    """Raised when an uploaded file fails security, type, size, or integrity validation."""

    def __init__(self, message: str, field: str = 'file'):
        super().__init__(message)
        self.message = message
        self.field = field


@dataclass
class ExtractionResult:
    file_type: str
    content_type: str
    sanitized_filename: str
    file_size: int
    extracted_text: str
    extraction_status: str
    extraction_error: str
    page_count: int
    word_count: int
    extraction_method: str = ''
    ocr_confidence: float | None = None
    ocr_pages_count: int = 0
    extraction_metadata: dict = field(default_factory=dict)


def sanitize_filename(filename: str) -> str:
    """Strip directory components and dangerous characters from a user-supplied filename."""
    raw = str(filename or '').replace('\x00', '').replace('\\', '/')
    base = os.path.basename(raw).strip()
    if not base:
        raise DocumentValidationError('Invalid filename.')

    stem, ext = os.path.splitext(base)
    ext = ext.lower()
    safe_stem = UNSAFE_FILENAME_CHARS.sub('_', stem).strip(' ._')
    if not safe_stem:
        safe_stem = 'document'
    safe_stem = safe_stem[:180]
    return f'{safe_stem}{ext}'


def _count_words(text: str) -> int:
    if not text:
        return 0
    return len(re.findall(r'\S+', text))


def _meaningful_char_count(text: str) -> int:
    return len(re.findall(r'[A-Za-z0-9\u0900-\u097F]', text or ''))


def _extract_pdf(file_bytes: bytes, sanitized_filename: str) -> ExtractionResult:
    """Validate PDF signature and extract text page-by-page using PyMuPDF."""
    if not file_bytes.startswith(b'%PDF-'):
        raise DocumentValidationError(
            'The uploaded file is not a valid PDF document (invalid file signature).'
        )

    try:
        pdf_doc = pymupdf.open(stream=file_bytes, filetype='pdf')
    except Exception as exc:
        raise DocumentValidationError(
            'The PDF file appears to be corrupted or unreadable.'
        ) from exc

    try:
        page_count = pdf_doc.page_count
        if pdf_doc.is_encrypted:
            # Handle encrypted PDFs honestly without pretending extraction succeeded.
            if not pdf_doc.authenticate(''):
                return ExtractionResult(
                    file_type='pdf',
                    content_type='application/pdf',
                    sanitized_filename=sanitized_filename,
                    file_size=len(file_bytes),
                    extracted_text='',
                    extraction_status='failed',
                    extraction_error=(
                        'This PDF is password-protected or encrypted. '
                        'Please upload an unlocked PDF for text extraction.'
                    ),
                    page_count=page_count,
                    word_count=0,
                )

        if page_count <= 0:
            raise DocumentValidationError('The PDF document contains no readable pages.')

        min_page_chars = int(getattr(settings, 'MIN_PAGE_TEXT_CHARS', 30))
        min_doc_chars = int(getattr(settings, 'MIN_EXTRACTABLE_TEXT_CHARS', 30))
        ocr_enabled = bool(getattr(settings, 'OCR_ENABLED', True))
        tesseract_ready = ocr_enabled and is_tesseract_available()

        page_chunks: list[str] = []
        raw_text_total: list[str] = []
        page_details: list[dict] = []
        ocr_confidences: list[float] = []
        low_confidence_pages: list[int] = []
        low_conf_threshold = float(getattr(settings, 'OCR_LOW_CONFIDENCE_THRESHOLD', 70.0))
        ocr_pages_used = 0
        pymupdf_pages_used = 0
        ocr_needed_pages: list[int] = []
        ocr_errors: list[str] = []

        for idx in range(page_count):
            page_num = idx + 1
            page = pdf_doc.load_page(idx)
            pymupdf_text = (page.get_text('text') or '').replace('\x00', '').strip()

            # Page already has sufficient selectable text -> keep PyMuPDF output (skip OCR)
            if _meaningful_char_count(pymupdf_text) >= min_page_chars:
                pymupdf_pages_used += 1
                raw_text_total.append(pymupdf_text)
                page_chunks.append(f'--- Page {page_num} ---\n{pymupdf_text}')
                page_details.append({
                    'page': page_num,
                    'method': 'pymupdf',
                    'chars': len(pymupdf_text),
                    'confidence': None,
                })
                continue

            # Page has insufficient text -> attempt Tesseract OCR if available
            ocr_needed_pages.append(page_num)
            if tesseract_ready:
                ocr_res = ocr_pdf_page(page, page_number=page_num)
                if ocr_res.text and _meaningful_char_count(ocr_res.text) >= 10:
                    ocr_pages_used += 1
                    is_low_conf = bool(
                        ocr_res.low_confidence
                        or (ocr_res.confidence is not None and ocr_res.confidence < low_conf_threshold)
                    )
                    if is_low_conf:
                        low_confidence_pages.append(page_num)
                    if ocr_res.confidence is not None:
                        ocr_confidences.append(ocr_res.confidence)
                    raw_text_total.append(ocr_res.text)
                    page_chunks.append(f'--- Page {page_num} ---\n{ocr_res.text}')
                    page_details.append({
                        'page': page_num,
                        'method': 'ocr',
                        'chars': len(ocr_res.text),
                        'confidence': ocr_res.confidence,
                        'low_confidence': is_low_conf,
                        'psm_used': ocr_res.psm_used or '',
                    })
                else:
                    if ocr_res.error:
                        ocr_errors.append(ocr_res.error)
                    # Keep whatever minimal text PyMuPDF had, if any
                    raw_text_total.append(pymupdf_text)
                    page_chunks.append(f'--- Page {page_num} ---\n{pymupdf_text}')
                    page_details.append({
                        'page': page_num,
                        'method': 'ocr_empty',
                        'chars': len(pymupdf_text),
                        'confidence': ocr_res.confidence,
                    })
            else:
                raw_text_total.append(pymupdf_text)
                page_chunks.append(f'--- Page {page_num} ---\n{pymupdf_text}')
                page_details.append({
                    'page': page_num,
                    'method': 'ocr_unavailable',
                    'chars': len(pymupdf_text),
                    'confidence': None,
                })

        combined_raw = '\n'.join(t for t in raw_text_total if t).strip()
        avg_ocr_conf = (
            round(sum(ocr_confidences) / len(ocr_confidences), 2)
            if ocr_confidences
            else None
        )

        # Determine extraction method honestly
        if pymupdf_pages_used > 0 and ocr_pages_used > 0:
            method = 'hybrid'
        elif ocr_pages_used > 0:
            method = 'ocr'
        elif pymupdf_pages_used > 0:
            method = 'pymupdf'
        else:
            method = ''

        manual_verification_required = bool(
            low_confidence_pages
            or (avg_ocr_conf is not None and avg_ocr_conf < low_conf_threshold)
        )
        metadata = {
            'tesseract_available': tesseract_ready,
            'pymupdf_pages': pymupdf_pages_used,
            'ocr_pages': ocr_pages_used,
            'ocr_needed_pages': ocr_needed_pages,
            'low_confidence_pages': low_confidence_pages,
            'manual_verification_required': manual_verification_required,
            'ocr_low_confidence_threshold': low_conf_threshold,
            'pages': page_details,
        }
        if manual_verification_required:
            metadata['quality_warning'] = (
                'One or more scanned pages had low OCR confidence '
                f'(pages: {low_confidence_pages}). Please manually verify extracted '
                'amounts, dates, and clause text against the original document.'
            )
        if ocr_errors:
            metadata['ocr_errors'] = ocr_errors[:10]

        if _meaningful_char_count(combined_raw) < min_doc_chars:
            if ocr_needed_pages and not tesseract_ready:
                err_msg = (
                    'Scanned or image-based PDF detected, but Tesseract OCR is not installed '
                    'on this server (or TESSERACT_CMD is not configured). Install Tesseract OCR '
                    'and set TESSERACT_CMD in backend/.env to enable OCR extraction.'
                )
            elif ocr_errors:
                err_msg = (
                    'Insufficient text could be extracted even after OCR processing. '
                    f'Details: {ocr_errors[0]}'
                )
            else:
                err_msg = (
                    'Insufficient extractable text detected. This PDF appears to be scanned '
                    'or image-only and requires clearer OCR input.'
                )
            return ExtractionResult(
                file_type='pdf',
                content_type='application/pdf',
                sanitized_filename=sanitized_filename,
                file_size=len(file_bytes),
                extracted_text='',
                extraction_status='ocr_required',
                extraction_error=err_msg,
                page_count=page_count,
                word_count=0,
                extraction_method=method,
                ocr_confidence=avg_ocr_conf,
                ocr_pages_count=ocr_pages_used,
                extraction_metadata=metadata,
            )

        extracted_text = '\n\n'.join(page_chunks)
        return ExtractionResult(
            file_type='pdf',
            content_type='application/pdf',
            sanitized_filename=sanitized_filename,
            file_size=len(file_bytes),
            extracted_text=extracted_text,
            extraction_status='completed',
            extraction_error='',
            page_count=page_count,
            word_count=_count_words(combined_raw),
            extraction_method=method or 'pymupdf',
            ocr_confidence=avg_ocr_conf,
            ocr_pages_count=ocr_pages_used,
            extraction_metadata=metadata,
        )
    except DocumentValidationError:
        raise
    except Exception as exc:
        raise DocumentValidationError(
            'Unable to parse the PDF file. It may be damaged or malformed.'
        ) from exc
    finally:
        pdf_doc.close()


def _extract_docx(file_bytes: bytes, sanitized_filename: str) -> ExtractionResult:
    """Validate DOCX archive integrity and extract paragraphs and tables via python-docx."""
    if not file_bytes.startswith(b'PK'):
        raise DocumentValidationError(
            'The uploaded file is not a valid Word (.docx) document.'
        )

    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as archive:
            names = set(archive.namelist())
            if '[Content_Types].xml' not in names or 'word/document.xml' not in names:
                raise DocumentValidationError(
                    'The uploaded .docx file is missing required Word document structure.'
                )
            total_uncompressed = sum(info.file_size for info in archive.infolist())
            if total_uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise DocumentValidationError(
                    'The uploaded .docx archive expands beyond the allowed safety limit.'
                )
    except DocumentValidationError:
        raise
    except (zipfile.BadZipFile, OSError) as exc:
        raise DocumentValidationError(
            'The uploaded .docx file is corrupted or malformed.'
        ) from exc

    try:
        docx_obj = DocxDocument(io.BytesIO(file_bytes))
        blocks: list[str] = []

        # Walk document body in order so paragraphs and tables keep reading sequence.
        from docx.oxml.ns import qn

        for child in docx_obj.element.body.iterchildren():
            if child.tag == qn('w:p'):
                text = ''.join(node.text or '' for node in child.iter(qn('w:t'))).replace('\x00', '').strip()
                if text:
                    blocks.append(text)
            elif child.tag == qn('w:tbl'):
                table_rows = []
                for tr in child.findall(qn('w:tr')):
                    cells = []
                    for tc in tr.findall(qn('w:tc')):
                        cell_text = ' '.join(
                            (node.text or '').strip()
                            for node in tc.iter(qn('w:t'))
                            if (node.text or '').strip()
                        ).replace('\x00', '')
                        cells.append(cell_text)
                    if any(cells):
                        table_rows.append(' | '.join(cells))
                if table_rows:
                    blocks.append('[Table]\n' + '\n'.join(table_rows))

        extracted_text = '\n\n'.join(blocks).strip()
        if not extracted_text:
            raise DocumentValidationError(
                'The uploaded .docx document contains no extractable text.'
            )

        words = _count_words(extracted_text)
        # Approximate page count cleanly (standard ~350 words/page minimum 1).
        page_count = max(1, (words + 349) // 350)

        return ExtractionResult(
            file_type='docx',
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            sanitized_filename=sanitized_filename,
            file_size=len(file_bytes),
            extracted_text=f'--- Page 1 ---\n{extracted_text}' if page_count == 1 else extracted_text,
            extraction_status='completed',
            extraction_error='',
            page_count=page_count,
            word_count=words,
            extraction_method='docx',
        )
    except DocumentValidationError:
        raise
    except Exception as exc:
        raise DocumentValidationError(
            'Unable to extract text from this .docx file. It may be corrupted.'
        ) from exc


def _extract_txt(file_bytes: bytes, sanitized_filename: str) -> ExtractionResult:
    """Validate UTF-8 encoding and non-empty plain text content."""
    if b'\x00' in file_bytes:
        raise DocumentValidationError(
            'The uploaded .txt file appears to contain binary data rather than plain text.'
        )

    try:
        decoded = file_bytes.decode('utf-8-sig')
    except UnicodeDecodeError as exc:
        raise DocumentValidationError(
            'Invalid text encoding. Plain text (.txt) files must be valid UTF-8.'
        ) from exc

    normalized = decoded.replace('\r\n', '\n').replace('\r', '\n').strip()
    if not normalized:
        raise DocumentValidationError('The uploaded .txt file contains no readable text.')

    words = _count_words(normalized)
    lines = normalized.splitlines()
    page_count = max(1, (len(lines) + 49) // 50)

    return ExtractionResult(
        file_type='txt',
        content_type='text/plain; charset=utf-8',
        sanitized_filename=sanitized_filename,
        file_size=len(file_bytes),
        extracted_text=f'--- Page 1 ---\n{normalized}' if page_count == 1 else normalized,
        extraction_status='completed',
        extraction_error='',
        page_count=page_count,
        word_count=words,
        extraction_method='txt',
    )


def validate_and_extract_document(uploaded_file) -> ExtractionResult:
    """Validate an uploaded Django file object by size, extension, and actual contents, then extract text."""
    if uploaded_file is None:
        raise DocumentValidationError('No file was provided.')

    sanitized_filename = sanitize_filename(uploaded_file.name)
    _, ext = os.path.splitext(sanitized_filename)
    ext = ext.lower()

    if ext == '.doc':
        raise DocumentValidationError(
            'Legacy binary .doc files are not supported. Please convert to .docx or .pdf.'
        )

    if ext not in ALLOWED_EXTENSIONS:
        raise DocumentValidationError(
            'Unsupported file format. Only PDF (.pdf), Word (.docx), and plain text (.txt) files are allowed.'
        )

    file_size = uploaded_file.size
    if file_size is None or file_size <= 0:
        raise DocumentValidationError('The uploaded file is empty (0 bytes).')

    max_size = getattr(settings, 'MAX_DOCUMENT_UPLOAD_SIZE', 15 * 1024 * 1024)
    if file_size > max_size:
        max_mb = max_size / (1024 * 1024)
        raise DocumentValidationError(
            f'File exceeds the maximum allowed upload size of {max_mb:.0f} MB.'
        )

    uploaded_file.seek(0)
    file_bytes = uploaded_file.read()
    uploaded_file.seek(0)

    if not file_bytes:
        raise DocumentValidationError('The uploaded file is empty (0 bytes).')

    if ext == '.pdf':
        return _extract_pdf(file_bytes, sanitized_filename)
    if ext == '.docx':
        return _extract_docx(file_bytes, sanitized_filename)
    return _extract_txt(file_bytes, sanitized_filename)


def split_text_into_pages(extracted_text: str, page_count: int = 1) -> list[dict]:
    """Convert stored extracted_text (with optional ``--- Page N ---`` markers) into structured page dicts."""
    text = (extracted_text or '').strip()
    if not text:
        return []

    matches = list(PAGE_MARKER_PATTERN.finditer(text))
    if not matches:
        return [{'page': 1, 'text': text}]

    pages = []
    for i, match in enumerate(matches):
        page_num = int(match.group(1))
        start = match.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        page_content = text[start:end].strip()
        pages.append({'page': page_num, 'text': page_content})
    return pages
