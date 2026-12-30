"""Phase 10 AI Accuracy tests for the RAG Legal Chatbot pipeline.

Covers Hinglish query expansion, numeric/duration hallucination blocking,
source excerpt verification, low-confidence OCR warnings, and consistent
source object schemas.
"""

from django.test import SimpleTestCase

from documents.models import Document

from .services import (
    _excerpt_exists_in_chunk,
    _expand_query_terms,
    _has_unsupported_numeric_claims,
    _verify_and_build_sources,
)


class ChatbotAccuracyTests(SimpleTestCase):
    """Unit tests verifying grounded retrieval, Hinglish expansion, and source reliability."""

    def test_hinglish_query_expansion_maps_legal_terms(self):
        terms = _expand_query_terms('Kirayedar ko jama wapas kab milega aur jurmana kitna hoga?')
        self.assertIn('tenant', terms)
        self.assertIn('deposit', terms)
        self.assertIn('refund', terms)
        self.assertIn('penalty', terms)
        self.assertIn('amount', terms)

        loan_terms = _expand_query_terms('Karz par vyaj ki avadhi aur bhugtan shartein kya hai?')
        self.assertIn('loan', loan_terms)
        self.assertIn('interest', loan_terms)
        self.assertIn('payment', loan_terms)
        self.assertIn('terms', loan_terms)

    def test_excerpt_verification_blocks_altered_numbers(self):
        chunk_text = 'The tenant shall pay a refundable security deposit of Rs. 36,000 prior to move-in.'
        self.assertTrue(
            _excerpt_exists_in_chunk(
                'refundable security deposit of Rs. 36,000 prior to move-in',
                chunk_text,
            )
        )
        # Wrong amount must fail verification
        self.assertFalse(
            _excerpt_exists_in_chunk(
                'The tenant shall pay a refundable security deposit of Rs. 50,000 prior to move-in.',
                chunk_text,
            )
        )

    def test_unsupported_numeric_and_duration_claims_blocked(self):
        chunks = [
            {
                'chunk_index': 0,
                'page_number': 1,
                'chunk_text': (
                    'Monthly rent is Rs. 18,000 payable on the 5th day. '
                    'Either party may terminate with thirty days prior written notice.'
                ),
            }
        ]
        # Supported currency and English word-equivalent duration ("30 days" <-> "thirty days")
        self.assertFalse(
            _has_unsupported_numeric_claims(
                'Monthly rent is Rs. 18,000 and termination notice is 30 days.',
                chunks,
            )
        )
        # Fabricated currency
        self.assertTrue(
            _has_unsupported_numeric_claims('Monthly rent is Rs. 25,000.', chunks)
        )
        # Fabricated duration (English and Hinglish)
        self.assertTrue(
            _has_unsupported_numeric_claims('You must give 60 days notice.', chunks)
        )
        self.assertTrue(
            _has_unsupported_numeric_claims('Notice period 90 din ka hai.', chunks)
        )
        # Fabricated percentage
        self.assertTrue(
            _has_unsupported_numeric_claims('Rent increases by 10% every year.', chunks)
        )

    def test_verify_sources_schema_consistent_and_includes_ocr_warning(self):
        doc = Document(
            id=42,
            title='Scanned Rental',
            original_filename='Scanned_Rental.pdf',
            extraction_metadata={'low_confidence_pages': [2]},
        )
        retrieved = [
            {
                'chunk_index': 0,
                'page_number': 1,
                'chunk_text': 'Security deposit is Rs. 36,000 refundable upon vacating.',
            },
            {
                'chunk_index': 1,
                'page_number': 2,
                'chunk_text': 'Termination requires 30 days prior written notice.',
            },
        ]
        raw_payload = {
            'sources': [
                {
                    'chunk_index': 0,
                    'excerpt': 'Security deposit is Rs. 99,000 refundable upon vacating.',  # Fabricated number
                },
                {
                    'chunk_index': 99,  # Non-existent chunk index
                    'excerpt': 'Fake excerpt',
                },
            ],
            'used_chunk_indices': [0, 1],
        }
        sources = _verify_and_build_sources(doc, raw_payload, retrieved)
        self.assertEqual(len(sources), 2)

        # Source 0: fabricated excerpt rejected and replaced with clean snippet from chunk
        s0 = sources[0]
        self.assertEqual(s0['page_number'], 1)
        self.assertFalse(s0['excerpt_verified'])
        self.assertIn('36,000', s0['excerpt'])
        self.assertNotIn('ocr_warning', s0)

        # Source 1 (from used_chunk_indices fallback): consistent schema + OCR warning on page 2
        s1 = sources[1]
        self.assertEqual(s1['page_number'], 2)
        self.assertTrue(s1['excerpt_verified'])
        self.assertIn('ocr_warning', s1)
        self.assertIn('low-confidence OCR', s1['ocr_warning'])
