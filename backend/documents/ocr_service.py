"""Tesseract OCR service with gentle Pillow preprocessing for scanned legal documents.

Never hardcodes machine-specific executable paths. Configure the Windows binary path
via the ``TESSERACT_CMD`` environment variable (read from Django settings).
"""

from __future__ import annotations

import io
import logging
import os
import re
import shutil
from dataclasses import dataclass

from django.conf import settings
from PIL import Image, ImageFilter, ImageOps

logger = logging.getLogger('documents')

try:
    import pytesseract
    from pytesseract import Output as TesseractOutput
except ImportError:  # pragma: no cover - handled gracefully if uninstalled
    pytesseract = None
    TesseractOutput = None


DEFAULT_OCR_LANGUAGE = 'eng'
DEFAULT_OCR_RENDER_DPI = 250
DEFAULT_OCR_CONFIG = '--oem 3 --psm 6'
DEFAULT_OCR_FALLBACK_CONFIG = '--oem 3 --psm 3'
DEFAULT_OCR_LOW_CONFIDENCE_THRESHOLD = 70.0
MIN_RECOMMENDED_WIDTH_PX = 1400


@dataclass
class PageOCRResult:
    page_number: int
    text: str
    confidence: float | None
    word_count: int
    method: str = 'ocr'
    error: str = ''
    low_confidence: bool = False
    psm_used: str = ''
    warnings: list[str] | None = None


def get_tesseract_executable() -> str | None:
    """Resolve the Tesseract binary path from settings.TESSERACT_CMD or system PATH."""
    configured = (getattr(settings, 'TESSERACT_CMD', '') or '').strip()
    if configured:
        if os.path.isfile(configured):
            return configured
        found = shutil.which(configured)
        if found:
            return found
        return None
    return shutil.which('tesseract')


def is_tesseract_available() -> bool:
    """Return True only when both pytesseract and the Tesseract binary are usable."""
    if pytesseract is None:
        return False
    executable = get_tesseract_executable()
    if not executable:
        return False
    pytesseract.pytesseract.tesseract_cmd = executable
    return True


def _configure_pytesseract() -> str:
    """Configure pytesseract.tesseract_cmd from environment settings or raise RuntimeError."""
    if pytesseract is None:
        raise RuntimeError(
            'pytesseract is not installed. Install it to enable OCR text extraction.'
        )
    executable = get_tesseract_executable()
    if not executable:
        raise RuntimeError(
            'Tesseract OCR executable is not installed or TESSERACT_CMD is not configured.'
        )
    pytesseract.pytesseract.tesseract_cmd = executable
    return executable


def preprocess_image_for_ocr(image: Image.Image) -> Image.Image:
    """Apply gentle, legal-text-safe Pillow preprocessing to improve OCR accuracy.

    Steps:
    1. Respect EXIF orientation if present.
    2. Convert to grayscale.
    3. Upscale low-resolution scans gently (never downscale).
    4. Mild contrast normalization and light noise filtering.
    """
    img = ImageOps.exif_transpose(image)
    if img.mode != 'L':
        img = img.convert('L')

    # Upscale small/low-DPI images cleanly so fine legal punctuation stays readable.
    width, height = img.size
    if width > 0 and width < MIN_RECOMMENDED_WIDTH_PX:
        scale = min(2.0, MIN_RECOMMENDED_WIDTH_PX / float(width))
        new_size = (int(width * scale), int(height * scale))
        resample = getattr(Image, 'Resampling', Image).BICUBIC
        img = img.resize(new_size, resample=resample)

    # Mild autocontrast (gentle cutoff prevents clipping thin serif characters).
    img = ImageOps.autocontrast(img, cutoff=1)

    # Light median filter to suppress speckle noise without blurring text edges.
    img = img.filter(ImageFilter.MedianFilter(size=3))
    return img


def _count_words(text: str) -> int:
    return len(re.findall(r'\S+', text or ''))


def _run_tesseract_pass(processed: Image.Image, lang: str, config: str) -> tuple[str, float | None, int]:
    """Run one Tesseract OCR pass and return ``(clean_text, avg_confidence, word_count)``."""
    data = pytesseract.image_to_data(
        processed,
        lang=lang,
        config=config,
        output_type=TesseractOutput.DICT,
    )

    words: list[str] = []
    confidences: list[float] = []
    n_items = len(data.get('text', []))
    for i in range(n_items):
        word = str(data['text'][i] or '').strip()
        if not word:
            continue
        words.append(word)
        try:
            conf = float(data['conf'][i])
            if conf >= 0:
                confidences.append(conf)
        except (TypeError, ValueError):
            continue

    raw_text = pytesseract.image_to_string(processed, lang=lang, config=config) or ''
    clean_text = raw_text.replace('\x00', '').strip()
    if not clean_text and words:
        clean_text = ' '.join(words)

    avg_conf = round(sum(confidences) / len(confidences), 2) if confidences else None
    return clean_text, avg_conf, _count_words(clean_text)


def ocr_image(image: Image.Image, page_number: int = 1) -> PageOCRResult:
    """Run Tesseract OCR on a single Pillow image with a gentle retry on low-confidence scans."""
    if not getattr(settings, 'OCR_ENABLED', True):
        return PageOCRResult(
            page_number=page_number,
            text='',
            confidence=None,
            word_count=0,
            error='OCR processing is disabled via OCR_ENABLED setting.',
        )

    try:
        _configure_pytesseract()
    except RuntimeError as exc:
        return PageOCRResult(
            page_number=page_number,
            text='',
            confidence=None,
            word_count=0,
            error=str(exc),
        )

    lang = (getattr(settings, 'OCR_LANGUAGE', '') or DEFAULT_OCR_LANGUAGE).strip()
    config = (getattr(settings, 'OCR_CONFIG', '') or DEFAULT_OCR_CONFIG).strip()
    low_conf_threshold = float(
        getattr(settings, 'OCR_LOW_CONFIDENCE_THRESHOLD', DEFAULT_OCR_LOW_CONFIDENCE_THRESHOLD)
    )

    try:
        processed = preprocess_image_for_ocr(image)
        best_text, best_conf, best_words = _run_tesseract_pass(processed, lang, config)
        psm_used = config
        warnings: list[str] = []

        # Retry with sharpened image + --psm 3 only when the primary pass looks weak or sparse.
        needs_retry = (
            best_conf is not None and best_conf < low_conf_threshold
        ) or best_words < 10
        if needs_retry and config != DEFAULT_OCR_FALLBACK_CONFIG:
            sharpened = processed.filter(ImageFilter.SHARPEN)
            alt_text, alt_conf, alt_words = _run_tesseract_pass(
                sharpened, lang, DEFAULT_OCR_FALLBACK_CONFIG
            )
            if (alt_conf or 0.0) > (best_conf or 0.0) or (
                not best_text and alt_text
            ):
                best_text, best_conf, best_words = alt_text, alt_conf, alt_words
                psm_used = DEFAULT_OCR_FALLBACK_CONFIG

        low_confidence = bool(best_conf is not None and best_conf < low_conf_threshold)
        if low_confidence:
            warnings.append(
                f'Low OCR confidence ({best_conf:.1f}% < {low_conf_threshold:.0f}%) on page {page_number}. '
                'Manual verification against the original scan is recommended.'
            )

        return PageOCRResult(
            page_number=page_number,
            text=best_text,
            confidence=best_conf,
            word_count=best_words,
            method='ocr',
            low_confidence=low_confidence,
            psm_used=psm_used,
            warnings=warnings,
        )
    except Exception as exc:
        logger.warning('OCR failed on page=%s error=%s', page_number, type(exc).__name__)
        return PageOCRResult(
            page_number=page_number,
            text='',
            confidence=None,
            word_count=0,
            error=f'OCR failed on page {page_number}: {type(exc).__name__}.',
        )


def ocr_pdf_page(pdf_page, page_number: int) -> PageOCRResult:
    """Render a single PyMuPDF page to an image at configured DPI and run Tesseract OCR."""
    dpi = int(getattr(settings, 'OCR_RENDER_DPI', DEFAULT_OCR_RENDER_DPI))
    dpi = max(150, min(dpi, 400))
    pixmap = pdf_page.get_pixmap(dpi=dpi, alpha=False)
    image_bytes = pixmap.tobytes('png')
    with Image.open(io.BytesIO(image_bytes)) as img:
        return ocr_image(img, page_number=page_number)
