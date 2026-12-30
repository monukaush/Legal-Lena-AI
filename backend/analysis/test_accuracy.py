"""Phase 10 AI Accuracy tests for Legal Lena AI analysis pipeline.

Tests labelled legal agreements, unsupported/uncertain/non-legal documents,
clause deduplication, indirect missing-clause suppression, evidence verification,
numeric/negation mismatch rejection, truncation safety, scanned PDFs, and
explainable risk scoring.
"""

from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings

from documents.models import Document

from .models import Analysis
from .services import (
    _evidence_match_detail,
    _evidence_matches_text,
    _is_missing_clause_already_present,
    _normalize_document_classification,
    _normalize_for_match,
    calculate_risk_score,
    sanitize_and_verify_analysis_payload,
    validate_document_for_analysis,
)

RENTAL_TEXT = (
    '--- Page 1 ---\n'
    'RESIDENTIAL RENTAL AGREEMENT\n'
    'The Tenant shall pay monthly rent of Rs. 18,000 on or before the 5th day of each month. '
    'The Tenant shall pay a refundable advance of Rs. 36,000 prior to taking possession. '
    'The Landlord shall carry out major structural repairs and upkeep.\n\n'
    '--- Page 2 ---\n'
    'TERMINATION AND DISPUTES\n'
    'Either party may exit and cancel this agreement by giving 30 days prior written notice. '
    'Any dispute between the parties shall be resolved by arbitration in Pune, India. '
    'If the Tenant delays payment, a late fee of Rs. 500 per day shall apply without cap.'
)

EMPLOYMENT_TEXT = (
    '--- Page 1 ---\n'
    'EMPLOYMENT AGREEMENT\n'
    'The Company agrees to pay the Employee a monthly salary of Rs. 85,000. '
    'The Employee is entitled to 24 days of paid annual leave per calendar year. '
    'All inventions created during employment are work made for hire and belong to the Company.\n\n'
    '--- Page 2 ---\n'
    'The Employee shall keep all proprietary information strictly confidential during and after '
    'employment. The Company may terminate this agreement immediately without notice or severance '
    'for any reason whatsoever.'
)

SERVICE_TEXT = (
    '--- Page 1 ---\n'
    'MASTER SERVICES AGREEMENT\n'
    'Provider shall perform the software engineering services described in the Statement of Work. '
    'All undisputed invoices are payable net thirty days from receipt. '
    'In no event shall either party aggregate liability exceed the fees paid in the preceding 12 months.'
)

UNSUPPORTED_POA_TEXT = (
    '--- Page 1 ---\n'
    'GENERAL POWER OF ATTORNEY\n'
    'I hereby appoint Jane Doe as my true and lawful attorney-in-fact to execute deeds, '
    'manage bank accounts, and represent me before governmental authorities in all property matters.'
)


def _make_doc_context(text: str, page_count: int = 2, was_truncated: bool = False, extra_quality=None):
    """Build a doc_context dict using validate_document_for_analysis on an unsaved Document."""
    doc = Document(
        title='Test Doc',
        file_type='pdf',
        extracted_text=text,
        extraction_status=Document.ExtractionStatus.COMPLETED,
        page_count=page_count,
        extraction_method='pypdf',
        extraction_metadata=extra_quality or {},
    )
    ctx = validate_document_for_analysis(doc)
    if was_truncated:
        ctx['was_truncated'] = True
    return ctx


class DocumentClassificationAccuracyTests(SimpleTestCase):
    """Verify canonical classification across labelled, aliased, unsupported, and uncertain docs."""

    def test_supported_exact_labels(self):
        cases = [
            ('Rental Agreement', 'Rental Agreement'),
            ('Lease Agreement', 'Lease Agreement'),
            ('Non-Disclosure Agreement', 'Non-Disclosure Agreement'),
            ('Employment Agreement', 'Employment Agreement'),
            ('Service Agreement', 'Service Agreement'),
            ('Sale Agreement', 'Sale Agreement'),
            ('Loan Agreement', 'Loan Agreement'),
            ('Partnership Agreement', 'Partnership Agreement'),
        ]
        for raw, expected in cases:
            with self.subTest(raw=raw):
                result = _normalize_document_classification(raw, is_legal=True)
                self.assertEqual(result['document_type'], expected)
                self.assertEqual(result['classification_status'], 'supported')

    def test_common_aliases_map_to_canonical_supported_types(self):
        cases = [
            ('Mutual NDA', 'Non-Disclosure Agreement'),
            ('Tenancy Agreement', 'Rental Agreement'),
            ('Master Services Agreement', 'Service Agreement'),
            ('MSA', 'Service Agreement'),
            ('Independent Contractor Agreement', 'Service Agreement'),
            ('Offer Letter', 'Employment Agreement'),
            ('Sale Deed', 'Sale Agreement'),
            ('Partnership Deed', 'Partnership Agreement'),
            ('Personal Loan Agreement', 'Loan Agreement'),
            ('Commercial Lease', 'Lease Agreement'),
        ]
        for raw, expected in cases:
            with self.subTest(raw=raw):
                result = _normalize_document_classification(raw, is_legal=True)
                self.assertEqual(result['document_type'], expected)
                self.assertEqual(result['classification_status'], 'supported')

    def test_unsupported_legal_documents_are_not_forced_into_supported_categories(self):
        for raw in ('Power of Attorney', 'Shareholder Agreement', 'Settlement Agreement', 'Gift Deed', 'Terms of Service'):
            with self.subTest(raw=raw):
                result = _normalize_document_classification(raw, is_legal=True)
                self.assertEqual(result['document_type'], 'Unsupported Legal Document')
                self.assertEqual(result['classification_status'], 'unsupported')
                self.assertEqual(result['detected_subtype'], raw)

    def test_uncertain_and_vague_labels_normalized_to_uncertain(self):
        for raw in ('', 'Uncertain', 'unknown', 'Legal Contract', 'Agreement', 'Document', 'Other'):
            with self.subTest(raw=raw):
                result = _normalize_document_classification(raw, is_legal=True)
                self.assertEqual(result['document_type'], 'Uncertain')
                self.assertEqual(result['classification_status'], 'uncertain')

    def test_non_legal_document_status(self):
        result = _normalize_document_classification('Plain Invoice', is_legal=False)
        self.assertEqual(result['document_type'], 'Plain Invoice')
        self.assertEqual(result['classification_status'], 'non_legal')

    def test_unsupported_agreement_payload_records_confidence_note(self):
        ctx = _make_doc_context(UNSUPPORTED_POA_TEXT, page_count=1)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Power of Attorney',
            'non_legal_reason': '',
            'summary': 'A general power of attorney appointing Jane Doe as attorney-in-fact.',
            'identified_clauses': [],
            'risky_clauses': [],
            'missing_clauses': [],
            'suggestions': [],
        }
        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        self.assertEqual(verified['document_type'], 'Unsupported Legal Document')
        self.assertEqual(verified['risk_breakdown']['classification']['classification_status'], 'unsupported')
        self.assertEqual(verified['risk_breakdown']['classification']['detected_subtype'], 'Power of Attorney')
        self.assertIn('confidence_note', verified['risk_breakdown'])


class ClauseAndRiskVerificationTests(SimpleTestCase):
    """Verify deduplication, page repair, evidence grounding, and numeric/negation checks."""

    def test_exact_match_and_numeric_mismatch_rejected(self):
        norm_text = _normalize_for_match(
            'The tenant shall pay a refundable security deposit of Rs. 36,000 prior to move-in.'
        )
        matched, match_type = _evidence_match_detail(
            'refundable security deposit of Rs. 36,000 prior to move-in',
            norm_text,
        )
        self.assertTrue(matched)
        self.assertEqual(match_type, 'exact_normalized')

        # Altered monetary amount must NOT pass fuzzy verification
        self.assertFalse(
            _evidence_matches_text(
                'The tenant shall pay a refundable security deposit of Rs. 50,000 prior to move-in.',
                norm_text,
            )
        )

    def test_negation_flip_is_rejected(self):
        norm_text = _normalize_for_match(
            'The Receiving Party may disclose Confidential Information to authorized advisors.'
        )
        self.assertFalse(
            _evidence_matches_text(
                'The Receiving Party may not disclose Confidential Information to authorized advisors.',
                norm_text,
            )
        )

    def test_duplicate_identified_and_risky_clauses_are_merged(self):
        ctx = _make_doc_context(RENTAL_TEXT, page_count=2)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Tenancy Agreement',
            'non_legal_reason': '',
            'summary': 'Residential rental agreement covering rent, deposit, termination, and late fees.',
            'identified_clauses': [
                {
                    'title': 'Monthly Rent',
                    'category': 'Payment',
                    'summary': 'Monthly rent is Rs. 18,000.',
                    'evidence': 'The Tenant shall pay monthly rent of Rs. 18,000 on or before the 5th day of each month.',
                    'page_reference': 2,  # Wrong page; should be repaired to 1
                    'section_reference': '',
                    'importance': 'high',
                },
                {
                    'title': 'Rent Payment Obligation',
                    'category': 'Payment',
                    'summary': 'Tenant must pay monthly rent of Rs. 18,000 on or before the 5th day of every month.',
                    'evidence': 'The Tenant shall pay monthly rent of Rs. 18,000 on or before the 5th day of each month.',
                    'page_reference': 1,
                    'section_reference': '',
                    'importance': 'high',
                },
            ],
            'risky_clauses': [
                {
                    'title': 'Uncapped Late Fee',
                    'category': 'Penalties',
                    'severity': 'high',
                    'risk_type': 'one_sided_term',
                    'explanation': 'Daily late fee applies without a stated cap.',
                    'evidence': 'If the Tenant delays payment, a late fee of Rs. 500 per day shall apply without cap.',
                    'page_reference': 1,  # Wrong page; should be repaired to 2
                    'section_reference': '',
                    'potential_impact': 'Uncapped financial penalty.',
                    'suggested_action': 'Discuss adding a maximum late-fee cap.',
                },
                {
                    'title': 'Unlimited Delay Penalty',
                    'category': 'Penalties',
                    'severity': 'high',
                    'risk_type': 'potential_risk',
                    'explanation': 'Duplicate entry quoting the same penalty sentence.',
                    'evidence': 'If the Tenant delays payment, a late fee of Rs. 500 per day shall apply without cap.',
                    'page_reference': 2,
                    'section_reference': '',
                    'potential_impact': 'Duplicate.',
                    'suggested_action': 'Duplicate.',
                },
                {
                    'title': 'Fabricated Risk Clause',
                    'category': 'General',
                    'severity': 'high',
                    'risk_type': 'potential_risk',
                    'explanation': 'Should be dropped because quote does not exist.',
                    'evidence': 'This sentence is totally hallucinated and absent from the PDF.',
                    'page_reference': 1,
                    'section_reference': '',
                    'potential_impact': 'None.',
                    'suggested_action': 'Drop.',
                },
            ],
            'missing_clauses': [],
            'suggestions': [],
        }

        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        self.assertEqual(verified['document_type'], 'Rental Agreement')
        self.assertEqual(len(verified['identified_clauses']), 1)
        self.assertEqual(verified['identified_clauses'][0]['page_reference'], 1)
        self.assertTrue(verified['identified_clauses'][0]['page_verified'])
        # Richer summary kept
        self.assertIn('every month', verified['identified_clauses'][0]['summary'])

        self.assertEqual(len(verified['risky_clauses']), 1)
        self.assertEqual(verified['risky_clauses'][0]['page_reference'], 2)
        self.assertTrue(verified['risky_clauses'][0]['page_verified'])
        self.assertFalse(verified['risky_clauses'][0]['is_confirmed_violation'])
        vs = verified['risk_breakdown']['verification_summary']
        self.assertEqual(vs['duplicate_clauses_dropped'], 1)
        self.assertEqual(vs['duplicate_risks_dropped'], 1)
        self.assertEqual(vs['unverified_risks_dropped'], 1)


class MissingClauseIndirectCoverageTests(SimpleTestCase):
    """Verify indirect coverage suppresses false positives while retaining genuinely missing clauses."""

    def test_rental_indirect_coverage_suppresses_false_positives(self):
        norm = _normalize_for_match(RENTAL_TEXT)
        self.assertTrue(_is_missing_clause_already_present('Security Deposit', [], norm))
        self.assertTrue(_is_missing_clause_already_present('Maintenance', [], norm))
        self.assertTrue(_is_missing_clause_already_present('Termination', [], norm))
        self.assertTrue(_is_missing_clause_already_present('Notice Period', [], norm))
        self.assertTrue(_is_missing_clause_already_present('Dispute Resolution', [], norm))
        # Genuinely absent from RENTAL_TEXT:
        self.assertFalse(_is_missing_clause_already_present('Property Access', [], norm))
        self.assertFalse(_is_missing_clause_already_present('Lock-in Period', [], norm))

    def test_employment_and_service_indirect_coverage(self):
        emp_norm = _normalize_for_match(EMPLOYMENT_TEXT)
        self.assertTrue(_is_missing_clause_already_present('Compensation', [], emp_norm))
        self.assertTrue(_is_missing_clause_already_present('Leave and Benefits', [], emp_norm))
        self.assertTrue(_is_missing_clause_already_present('Intellectual Property', [], emp_norm))
        self.assertTrue(_is_missing_clause_already_present('Confidentiality', [], emp_norm))

        svc_norm = _normalize_for_match(SERVICE_TEXT)
        self.assertTrue(_is_missing_clause_already_present('Scope of Services', [], svc_norm))
        self.assertTrue(_is_missing_clause_already_present('Payment Terms', [], svc_norm))
        self.assertTrue(_is_missing_clause_already_present('Limitation of Liability', [], svc_norm))

    def test_nda_exclusions_not_falsely_suppressed_by_word_confidential(self):
        nda_norm = _normalize_for_match(
            'The Receiving Party shall keep all Confidential Information strictly confidential '
            'for a period of five years.'
        )
        self.assertFalse(
            _is_missing_clause_already_present('Exclusions from Confidential Information', [], nda_norm)
        )
        self.assertTrue(_is_missing_clause_already_present('Confidentiality Duration', [], nda_norm))


class TruncationAndScannedOCRTests(SimpleTestCase):
    """Verify safe handling of truncated documents and low-confidence OCR metadata."""

    @override_settings(MAX_ANALYSIS_INPUT_CHARS=220)
    def test_truncated_document_excludes_tail_from_evidence_verification(self):
        long_text = (
            '--- Page 1 ---\n'
            'MASTER SERVICES AGREEMENT\n'
            'Provider agrees to deliver software engineering services as specified in the attached '
            'statement of work with net thirty days payment terms.\n\n'
            '--- Page 2 ---\n'
            'TAIL SECRET CLAUSE\n'
            'In the event of breach the tail penalty clause applies strictly with Rs. 999999 damages.'
        )
        doc = Document(
            title='Long MSA',
            file_type='pdf',
            extracted_text=long_text,
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=2,
        )
        ctx = validate_document_for_analysis(doc)
        self.assertTrue(ctx['was_truncated'])
        self.assertTrue(ctx['truncation_info']['was_truncated'])
        self.assertIn('only the first', ctx['truncation_info']['warning'].lower())

        # Tail text MUST NOT be accepted as verified because it was never sent to Gemini
        tail_payload = {
            'is_legal_contract': True,
            'document_type': 'Service Agreement',
            'non_legal_reason': '',
            'summary': 'Excerpt review of a master services agreement.',
            'identified_clauses': [],
            'risky_clauses': [
                {
                    'title': 'Tail Penalty',
                    'category': 'Liability',
                    'severity': 'high',
                    'risk_type': 'potential_risk',
                    'explanation': 'Claims penalty from truncated tail.',
                    'evidence': 'tail penalty clause applies strictly with Rs. 999999 damages',
                    'page_reference': 2,
                    'section_reference': '',
                    'potential_impact': 'High.',
                    'suggested_action': 'Review.',
                }
            ],
            'missing_clauses': [
                {
                    'clause_name': 'Dispute Resolution',
                    'importance': 'medium',
                    'reason': 'Not seen in excerpt.',
                    'recommendation': 'Check full contract.',
                    'basis': 'Service Agreement checklist',
                }
            ],
            'suggestions': [],
        }
        verified = sanitize_and_verify_analysis_payload(tail_payload, ctx)
        self.assertEqual(len(verified['risky_clauses']), 0)
        self.assertEqual(verified['risk_breakdown']['verification_summary']['unverified_risks_dropped'], 1)
        self.assertIn('analyzed excerpt only', verified['missing_clauses'][0]['basis'])
        self.assertIn('truncated excerpt', verified['risk_breakdown']['confidence_note'])

    def test_low_confidence_ocr_surfaces_confidence_note(self):
        ctx = _make_doc_context(
            RENTAL_TEXT,
            page_count=2,
            extra_quality={
                'manual_verification_required': True,
                'low_confidence_pages': [2],
                'quality_warning': 'Page 2 had blurry scan OCR.',
            },
        )
        payload = {
            'is_legal_contract': True,
            'document_type': 'Rental Agreement',
            'non_legal_reason': '',
            'summary': 'Scanned rental agreement.',
            'identified_clauses': [],
            'risky_clauses': [],
            'missing_clauses': [],
            'suggestions': [],
        }
        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        self.assertIn('low-confidence OCR', verified['risk_breakdown']['confidence_note'])


class ExplainableRiskScoreTests(SimpleTestCase):
    """Verify deterministic arithmetic summary and cap transparency."""

    def test_capped_components_report_cap_applied_and_arithmetic(self):
        risky = [{'severity': 'high'}] * 5  # 90 -> capped 75
        missing = [{'importance': 'high'}] * 5  # 35 -> capped 25
        score, level, breakdown = calculate_risk_score(risky, missing)
        self.assertEqual(score, 100)
        self.assertEqual(level, Analysis.RiskLevel.HIGH)
        self.assertTrue(breakdown['components']['risky_clauses']['cap_applied'])
        self.assertTrue(breakdown['components']['missing_clauses']['cap_applied'])
        self.assertEqual(
            breakdown['arithmetic_summary'],
            '75 (risky clauses) + 25 (missing clauses) = 100/100',
        )
        self.assertTrue(any('capped at 75/75' in f for f in breakdown['score_factors']))
        self.assertTrue(any('capped at 25/25' in f for f in breakdown['score_factors']))


class LiveScannedRentalRegressionTests(SimpleTestCase):
    """Regression tests for the 2-page scanned rental agreement live-testing issues."""

    SCANNED_RENTAL_TEXT = (
        '--- Page 1 ---\n'
        'RESIDENTIAL RENTAL AGREEMENT\n'
        '1. PARTIES\n'
        'This agreement is between the Landlord, Asha Sharma, and the Tenant, Rahul Verma. '
        'The rented property is Flat 204, Green Park Apartments, New Delhi.\n'
        '2. TERM\n'
        'The tenancy begins on 1 January 2027 and continues for eleven months, unless ended earlier.\n'
        '3. MONTHLY RENT\n'
        'The Tenant shall pay monthly rent of INR 18,000 on or before the fifth day of each calendar month.\n'
        '4. SECURITY DEPOSIT\n'
        'The Tenant shall pay a refundable security deposit of INR 36,000.\n\n'
        '--- Page 2 ---\n'
        '5. MAINTENANCE\n'
        'The Tenant shall keep the premises reasonably clean and promptly report any repair issue to the Landlord.\n'
        '6. NOTICE AND TERMINATION\n'
        'Either party may end the tenancy by giving thirty days written notice.\n'
        '7. LANDLORD ACCESS\n'
        'The Landlord may enter the premises for inspection or repairs after giving reasonable prior notice.\n'
        '8. LATE PAYMENT\n'
        'If rent remains unpaid for more than ten days after its due date, the parties shall discuss a '
        'reasonable resolution in writing.'
    )

    def test_issue1_rental_checklist_includes_dispute_and_utilities_and_respects_indirect_coverage(self):
        from .prompts import MISSING_CLAUSE_GUIDANCE

        self.assertIn('Dispute Resolution', MISSING_CLAUSE_GUIDANCE)
        self.assertIn('Utilities and Charges', MISSING_CLAUSE_GUIDANCE)

        norm = _normalize_for_match(self.SCANNED_RENTAL_TEXT)
        # Genuinely absent from the 2-page scanned rental agreement
        self.assertFalse(_is_missing_clause_already_present('Dispute Resolution', [], norm))
        self.assertFalse(_is_missing_clause_already_present('Utilities and Charges', [], norm))

        # Indirectly covered when electricity/water charges are explicitly present
        norm_with_utilities = _normalize_for_match(
            self.SCANNED_RENTAL_TEXT + '\nTenant shall pay all electricity and water charges directly.'
        )
        self.assertTrue(_is_missing_clause_already_present('Utilities and Charges', [], norm_with_utilities))

        ctx = _make_doc_context(self.SCANNED_RENTAL_TEXT, page_count=2)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Rental Agreement',
            'non_legal_reason': '',
            'summary': 'Two-page residential rental agreement.',
            'identified_clauses': [],
            'risky_clauses': [],
            'missing_clauses': [
                {
                    'clause_name': 'Dispute Resolution',
                    'importance': 'medium',
                    'reason': 'No dispute resolution mechanism is specified.',
                    'recommendation': 'Consider adding a dispute resolution clause.',
                    'basis': 'Rental Agreement checklist',
                },
                {
                    'clause_name': 'Utilities and Charges',
                    'importance': 'medium',
                    'reason': 'Does not state who pays electricity, water, or society charges.',
                    'recommendation': 'Clarify responsibility for utility bills.',
                    'basis': 'Rental Agreement checklist',
                },
            ],
            'suggestions': [],
        }
        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        self.assertEqual(len(verified['missing_clauses']), 2)
        self.assertEqual(verified['risk_score'], 8)

    def test_issue2_maintenance_and_late_payment_not_dropped_when_extracted_with_risky_clause(self):
        ctx = _make_doc_context(self.SCANNED_RENTAL_TEXT, page_count=2)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Rental Agreement',
            'non_legal_reason': '',
            'summary': 'Two-page residential rental agreement.',
            'identified_clauses': [
                {
                    'title': 'Maintenance',
                    'category': 'Maintenance',
                    'summary': 'Tenant keeps premises clean and reports repair issues.',
                    'evidence': (
                        'The Tenant shall keep the premises reasonably clean and promptly '
                        'report any repair issue to the Landlord.'
                    ),
                    'page_reference': 2,
                    'section_reference': '5. MAINTENANCE',
                    'importance': 'medium',
                },
                {
                    'title': 'Late Payment',
                    'category': 'Payment',
                    'summary': 'Parties discuss resolution if rent is unpaid for over ten days.',
                    'evidence': (
                        'If rent remains unpaid for more than ten days after its due date, '
                        'the parties shall discuss a reasonable resolution in writing.'
                    ),
                    'page_reference': 2,
                    'section_reference': '8. LATE PAYMENT',
                    'importance': 'medium',
                },
            ],
            'risky_clauses': [
                {
                    'title': 'Late Payment Ambiguity',
                    'category': 'Payment',
                    'severity': 'low',
                    'risk_type': 'ambiguity',
                    'explanation': 'No specific consequence or late fee is stated beyond discussing a resolution.',
                    'evidence': (
                        'If rent remains unpaid for more than ten days after its due date, '
                        'the parties shall discuss a reasonable resolution in writing.'
                    ),
                    'page_reference': 2,
                    'section_reference': '8. LATE PAYMENT',
                    'potential_impact': 'Uncertain enforcement process for delayed rent.',
                    'suggested_action': 'Clarify grace period and consequences for late payment.',
                },
            ],
            'missing_clauses': [],
            'suggestions': [],
        }
        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        titles = [c['title'] for c in verified['identified_clauses']]
        self.assertEqual(titles, ['Maintenance', 'Late Payment'])
        self.assertEqual(len(verified['risky_clauses']), 1)
        self.assertEqual(verified['risk_breakdown']['verification_summary']['duplicate_clauses_dropped'], 0)
        for clause in verified['identified_clauses']:
            self.assertTrue(clause['evidence_verified'])
            self.assertEqual(clause['page_reference'], 2)
            self.assertTrue(clause['page_verified'])
        # Confirm prompt explicitly instructs listing risky clauses in identified_clauses too
        from .prompts import CLAUSE_EXTRACTION_GUIDANCE
        self.assertIn('MUST ALSO be included in "identified_clauses"', CLAUSE_EXTRACTION_GUIDANCE)

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('analysis.services.urllib.request.urlopen')
    def test_issue3_gemini_request_uses_zero_temperature_for_consistency(self, mock_urlopen):
        import json as _json
        from unittest.mock import MagicMock
        from .services import call_gemini_api

        mock_resp = MagicMock()
        mock_resp.read.return_value = _json.dumps({
            'candidates': [{'finishReason': 'STOP', 'content': {'parts': [{'text': '{"ok": true}'}]}}]
        }).encode('utf-8')
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False
        mock_urlopen.return_value = mock_resp

        call_gemini_api(prompt='test')
        sent_req = mock_urlopen.call_args.args[0]
        sent_body = _json.loads(sent_req.data.decode('utf-8'))
        self.assertEqual(sent_body['generationConfig']['temperature'], 0.0)

    def test_issue3_identical_payloads_yield_identical_scores(self):
        ctx = _make_doc_context(self.SCANNED_RENTAL_TEXT, page_count=2)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Rental Agreement',
            'non_legal_reason': '',
            'summary': 'Two-page residential rental agreement.',
            'identified_clauses': [],
            'risky_clauses': [],
            'missing_clauses': [
                {'clause_name': 'Dispute Resolution', 'importance': 'medium', 'reason': 'Absent.', 'recommendation': 'Add.', 'basis': 'Checklist'},
                {'clause_name': 'Utilities and Charges', 'importance': 'medium', 'reason': 'Absent.', 'recommendation': 'Add.', 'basis': 'Checklist'},
            ],
            'suggestions': [],
        }
        first = sanitize_and_verify_analysis_payload(payload, ctx)
        second = sanitize_and_verify_analysis_payload(payload, ctx)
        self.assertEqual(first['risk_score'], 8)
        self.assertEqual(second['risk_score'], 8)
        self.assertEqual(first['identified_clauses'], second['identified_clauses'])
        self.assertEqual(first['missing_clauses'], second['missing_clauses'])

    def test_optional_lockin_renewal_routed_to_suggestions_not_missing_clauses(self):
        from .prompts import MISSING_CLAUSE_GUIDANCE

        self.assertIn('Optional commercial terms', MISSING_CLAUSE_GUIDANCE)
        ctx = _make_doc_context(self.SCANNED_RENTAL_TEXT, page_count=2)
        payload = {
            'is_legal_contract': True,
            'document_type': 'Rental Agreement',
            'non_legal_reason': '',
            'summary': 'Two-page residential rental agreement with clear term and notice.',
            'identified_clauses': [
                {'title': 'Term', 'category': 'Duration', 'summary': '11 months.', 'evidence': 'The tenancy begins on 1 January 2027 and continues for eleven months, unless ended earlier.', 'page_reference': 1, 'section_reference': '2. TERM', 'importance': 'medium'},
                {'title': 'Notice and Termination', 'category': 'Termination', 'summary': '30 days notice.', 'evidence': 'Either party may end the tenancy by giving thirty days written notice.', 'page_reference': 2, 'section_reference': '6. NOTICE AND TERMINATION', 'importance': 'medium'},
            ],
            'risky_clauses': [],
            'missing_clauses': [
                {
                    'clause_name': 'Lock-in Period / Renewal',
                    'importance': 'low',
                    'reason': 'No explicit lock-in or renewal clause stated.',
                    'recommendation': 'Consider discussing renewal terms before expiry.',
                    'basis': 'Optional rental term',
                },
                {
                    'clause_name': 'Utilities and Charges',
                    'importance': 'medium',
                    'reason': 'Responsibility for utility bills is not stated.',
                    'recommendation': 'Clarify who pays electricity, water, and gas.',
                    'basis': 'Rental Agreement checklist',
                },
            ],
            'suggestions': [
                {
                    'title': 'Review Deposit Return Timeline',
                    'priority': 'low',
                    'category': 'Review',
                    'recommendation': 'Add a specific refund window in days.',
                    'related_clause': 'Security Deposit',
                    'rationale': 'Reduces ambiguity at move-out.',
                }
            ],
        }

        verified = sanitize_and_verify_analysis_payload(payload, ctx)
        # Lock-in Period / Renewal moved out of missing_clauses into suggestions
        missing_names = [m['clause_name'] for m in verified['missing_clauses']]
        self.assertEqual(missing_names, ['Utilities and Charges'])
        # Risk score reflects ONLY the 1 medium core missing clause (4 pts), NOT the optional term (2 pts)
        self.assertEqual(verified['risk_score'], 4)
        self.assertEqual(
            verified['risk_breakdown']['verification_summary']['optional_missing_moved_to_suggestions'],
            1,
        )
        suggestion_titles = [s['title'] for s in verified['suggestions']]
        self.assertIn('Review Deposit Return Timeline', suggestion_titles)
        self.assertIn('Consider Optional Term: Lock-in Period / Renewal', suggestion_titles)

        # When NO core clauses are missing, score stays deterministically at 0
        payload_clean = dict(payload, missing_clauses=[payload['missing_clauses'][0]])
        verified_clean = sanitize_and_verify_analysis_payload(payload_clean, ctx)
        self.assertEqual(verified_clean['missing_clauses'], [])
        self.assertEqual(verified_clean['risk_score'], 0)


