"""Tests for Phase 8: Hybrid PDF Extraction & Tesseract OCR Service."""

from unittest.mock import patch

import pymupdf
from django.test import TestCase
from PIL import Image

from .ocr_service import PageOCRResult, preprocess_image_for_ocr
from .services import _extract_pdf


def _make_pdf_bytes(page_texts: list[str]) -> bytes:
    """Create a real in-memory PDF with given text per page (empty string = scanned-like blank page)."""
    doc = pymupdf.open()
    for txt in page_texts:
        page = doc.new_page()
        if txt:
            page.insert_text((72, 72), txt)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class HybridPDFAndOCRTests(TestCase):
    def test_text_based_pdf_uses_pymupdf_and_skips_ocr(self):
        pdf_bytes = _make_pdf_bytes([
            'This agreement is made between Party A and Party B regarding lease terms.',
            'The monthly rent shall be INR 18,000 payable on the fifth day of each month.',
        ])
        with patch('documents.services.is_tesseract_available', return_value=True), \
                patch('documents.services.ocr_pdf_page') as mock_ocr:
            result = _extract_pdf(pdf_bytes, 'normal_lease.pdf')

        mock_ocr.assert_not_called()
        self.assertEqual(result.extraction_status, 'completed')
        self.assertEqual(result.extraction_method, 'pymupdf')
        self.assertEqual(result.ocr_pages_count, 0)
        self.assertIsNone(result.ocr_confidence)
        self.assertIn('--- Page 1 ---', result.extracted_text)
        self.assertIn('--- Page 2 ---', result.extracted_text)

    def test_scanned_pdf_uses_ocr_when_tesseract_available(self):
        pdf_bytes = _make_pdf_bytes(['', ''])
        fake_results = [
            PageOCRResult(
                page_number=1,
                text='Scanned lease agreement page one with refundable security deposit INR 36,000.',
                confidence=91.5,
                word_count=11,
            ),
            PageOCRResult(
                page_number=2,
                text='Termination requires thirty days prior written notice from either party.',
                confidence=88.5,
                word_count=10,
            ),
        ]
        with patch('documents.services.is_tesseract_available', return_value=True), \
                patch('documents.services.ocr_pdf_page', side_effect=fake_results) as mock_ocr:
            result = _extract_pdf(pdf_bytes, 'scanned_lease.pdf')

        self.assertEqual(mock_ocr.call_count, 2)
        self.assertEqual(result.extraction_status, 'completed')
        self.assertEqual(result.extraction_method, 'ocr')
        self.assertEqual(result.ocr_pages_count, 2)
        self.assertEqual(result.ocr_confidence, 90.0)
        self.assertIn('--- Page 1 ---', result.extracted_text)
        self.assertIn('36,000', result.extracted_text)
        self.assertIn('--- Page 2 ---', result.extracted_text)
        self.assertIn('thirty days', result.extracted_text)

    def test_mixed_pdf_uses_hybrid_extraction(self):
        pdf_bytes = _make_pdf_bytes([
            'Selectable digital text page one containing rental agreement terms and clauses.',
            '',  # scanned page
        ])
        fake_ocr_p2 = PageOCRResult(
            page_number=2,
            text='OCR extracted scanned signature and termination notice clause on page two.',
            confidence=87.0,
            word_count=11,
        )
        with patch('documents.services.is_tesseract_available', return_value=True), \
                patch('documents.services.ocr_pdf_page', return_value=fake_ocr_p2) as mock_ocr:
            result = _extract_pdf(pdf_bytes, 'mixed_lease.pdf')

        # Only page 2 should have triggered OCR!
        self.assertEqual(mock_ocr.call_count, 1)
        self.assertEqual(result.extraction_status, 'completed')
        self.assertEqual(result.extraction_method, 'hybrid')
        self.assertEqual(result.ocr_pages_count, 1)
        self.assertEqual(result.ocr_confidence, 87.0)
        self.assertEqual(result.extraction_metadata['pymupdf_pages'], 1)
        self.assertEqual(result.extraction_metadata['ocr_pages'], 1)
        self.assertIn('--- Page 1 ---', result.extracted_text)
        self.assertIn('Selectable digital text', result.extracted_text)
        self.assertIn('--- Page 2 ---', result.extracted_text)
        self.assertIn('OCR extracted scanned', result.extracted_text)

    def test_scanned_pdf_graceful_fallback_when_tesseract_missing(self):
        pdf_bytes = _make_pdf_bytes([''])
        with patch('documents.services.is_tesseract_available', return_value=False):
            result = _extract_pdf(pdf_bytes, 'scan_no_tesseract.pdf')

        self.assertEqual(result.extraction_status, 'ocr_required')
        self.assertEqual(result.ocr_pages_count, 0)
        self.assertIn('TESSERACT_CMD', result.extraction_error)
        self.assertFalse(result.extraction_metadata['tesseract_available'])

    def test_preprocess_image_converts_grayscale_and_upscales_small_scan(self):
        small_rgb = Image.new('RGB', (700, 900), color=(240, 240, 240))
        processed = preprocess_image_for_ocr(small_rgb)
        self.assertEqual(processed.mode, 'L')
        self.assertGreaterEqual(processed.size[0], 1400)
