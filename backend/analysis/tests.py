"""Comprehensive automated tests for the Legal Lena AI Document Analysis module."""

import io
import json
import shutil
import tempfile
import urllib.error
from unittest.mock import MagicMock, patch

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tokens import get_tokens_for_user
from documents.models import Document

from .models import Analysis
from .services import (
    AIProviderError,
    calculate_risk_score,
    call_gemini_api,
)

User = get_user_model()
TEST_PASSWORD = 'StrongLegal!Pass2026'

SAMPLE_NDA_TEXT = (
    '--- Page 1 ---\n'
    'MUTUAL NON-DISCLOSURE AGREEMENT\n'
    'This Agreement is made between Acme Technologies Private Limited ("Disclosing Party") '
    'and Beta Solutions LLP ("Receiving Party") for evaluating a software services partnership. '
    'The Receiving Party shall keep all Confidential Information strictly confidential for a '
    'period of five years from the Effective Date and shall not disclose it to any third party '
    'without prior written consent.\n\n'
    '--- Page 2 ---\n'
    'LIABILITY AND TERMINATION\n'
    'The Receiving Party agrees to indemnify and hold harmless the Disclosing Party for unlimited '
    'direct and consequential damages arising out of any alleged breach of this Agreement. '
    'Either party may terminate this Agreement upon thirty days written notice. Any dispute shall '
    'be resolved exclusively by the courts of Bengaluru, India.'
)

SAMPLE_CONTRACT_AI_RESPONSE = {
    'is_legal_contract': True,
    'document_type': 'Non-Disclosure Agreement',
    'non_legal_reason': '',
    'summary': (
        'A mutual non-disclosure agreement between Acme Technologies Private Limited and '
        'Beta Solutions LLP governing confidential information shared during a software '
        'partnership evaluation, with a five-year confidentiality period.'
    ),
    'identified_clauses': [
        {
            'title': 'Confidentiality Obligation',
            'category': 'Confidentiality',
            'summary': 'Requires keeping confidential information secret for five years.',
            'evidence': (
                'The Receiving Party shall keep all Confidential Information strictly '
                'confidential for a period of five years from the Effective Date'
            ),
            'page_reference': 1,
            'section_reference': 'Confidentiality',
            'importance': 'high',
        },
        {
            'title': 'Termination Notice',
            'category': 'Termination',
            'summary': 'Allows termination on thirty days written notice.',
            'evidence': 'Either party may terminate this Agreement upon thirty days written notice.',
            'page_reference': 2,
            'section_reference': 'Liability and Termination',
            'importance': 'medium',
        },
    ],
    'risky_clauses': [
        {
            'title': 'Uncapped Indemnification Exposure',
            'category': 'Indemnification',
            'severity': 'high',
            'risk_type': 'one_sided_term',
            'explanation': (
                'The indemnification wording exposes the Receiving Party to unlimited direct '
                'and consequential damages, which is a potential financial risk worth reviewing.'
            ),
            'evidence': (
                'indemnify and hold harmless the Disclosing Party for unlimited direct and '
                'consequential damages'
            ),
            'page_reference': 2,
            'section_reference': 'Liability and Termination',
            'potential_impact': 'Potential exposure to uncapped monetary claims.',
            'suggested_action': 'Consider discussing a liability cap and mutual indemnity terms.',
        },
        {
            'title': 'Broad Alleged Breach Trigger',
            'category': 'Indemnification',
            'severity': 'medium',
            'risk_type': 'ambiguity',
            'explanation': 'Indemnity appears triggered by any "alleged breach" rather than confirmed breach.',
            'evidence': 'arising out of any alleged breach of this Agreement',
            'page_reference': 2,
            'section_reference': 'Liability and Termination',
            'potential_impact': 'May trigger defense or payout obligations before fault is established.',
            'suggested_action': 'Clarify that obligations apply to finally determined breaches.',
        },
    ],
    'missing_clauses': [
        {
            'clause_name': 'Exclusions from Confidential Information',
            'importance': 'high',
            'reason': 'No carve-out is stated for publicly available or independently developed information.',
            'recommendation': 'Consider adding standard confidentiality exclusions.',
            'basis': 'Common NDA drafting practice',
        },
    ],
    'suggestions': [
        {
            'title': 'Review Indemnity Scope and Cap',
            'priority': 'high',
            'category': 'Risk Mitigation',
            'recommendation': 'Ask legal counsel to evaluate capping indemnification liability.',
            'related_clause': 'Uncapped Indemnification Exposure',
            'rationale': 'Limits disproportionate financial exposure from consequential damages.',
        },
    ],
}


def _mock_gemini_http_response(payload_dict: dict, wrap_fences: bool = False):
    """Build a fake urllib HTTP response matching Gemini's generateContent JSON envelope."""
    text_body = json.dumps(payload_dict)
    if wrap_fences:
        text_body = f'```json\n{text_body}\n```'
    envelope = {
        'candidates': [
            {
                'finishReason': 'STOP',
                'content': {
                    'parts': [{'text': text_body}],
                },
            }
        ],
    }
    mock_resp = MagicMock()
    mock_resp.read.return_value = json.dumps(envelope).encode('utf-8')
    mock_resp.__enter__.return_value = mock_resp
    mock_resp.__exit__.return_value = False
    return mock_resp


class RiskScoringUnitTests(TestCase):
    """Verify the explainable deterministic risk scoring formula."""

    def test_zero_findings_returns_low(self):
        score, level, breakdown = calculate_risk_score([], [])
        self.assertEqual(score, 0)
        self.assertEqual(level, Analysis.RiskLevel.LOW)
        self.assertFalse(breakdown['is_illegality_probability'])
        self.assertIn('distinct from confirmed legal violations', breakdown['distinction_note'])

    def test_medium_score_calculation(self):
        risky = [{'severity': 'high'}, {'severity': 'medium'}]  # 18 + 10 = 28
        missing = [{'importance': 'high'}]  # 7
        score, level, breakdown = calculate_risk_score(risky, missing)
        self.assertEqual(score, 35)
        self.assertEqual(level, Analysis.RiskLevel.MEDIUM)
        self.assertEqual(breakdown['components']['risky_clauses']['capped_points'], 28)
        self.assertEqual(breakdown['components']['missing_clauses']['capped_points'], 7)

    def test_high_score_caps_components_at_100(self):
        risky = [{'severity': 'high'}] * 10  # raw 180 -> capped 75
        missing = [{'importance': 'high'}] * 10  # raw 70 -> capped 25
        score, level, breakdown = calculate_risk_score(risky, missing)
        self.assertEqual(score, 100)
        self.assertEqual(level, Analysis.RiskLevel.HIGH)
        self.assertEqual(breakdown['components']['risky_clauses']['raw_points'], 180)
        self.assertEqual(breakdown['components']['risky_clauses']['capped_points'], 75)
        self.assertEqual(breakdown['components']['missing_clauses']['raw_points'], 70)
        self.assertEqual(breakdown['components']['missing_clauses']['capped_points'], 25)


@override_settings(
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
    GEMINI_API_KEY='test-gemini-secret-key-do-not-leak',
    GEMINI_MODEL='gemini-2.5-flash',
)
class AnalysisAPITestCase(APITestCase):
    """End-to-end API tests for analysis creation, validation, permissions, and failures."""

    def setUp(self):
        cache.clear()
        self.temp_media = tempfile.mkdtemp(prefix='legal_lena_analysis_test_')
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.user_a = User.objects.create_user(
            username='alice', email='alice@example.com', password=TEST_PASSWORD
        )
        self.user_b = User.objects.create_user(
            username='bob', email='bob@example.com', password=TEST_PASSWORD
        )

        self.analyze_url = reverse('analysis:analysis-analyze')
        self.list_url = reverse('analysis:analysis-list')

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _auth(self, user):
        tokens = get_tokens_for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def _create_document(
        self,
        user=None,
        title='Mutual NDA',
        file_type='pdf',
        extracted_text=SAMPLE_NDA_TEXT,
        extraction_status=Document.ExtractionStatus.COMPLETED,
        page_count=2,
    ) -> Document:
        owner = user or self.user_a
        content = b'%PDF-1.4\n%fake test pdf bytes'
        uploaded = SimpleUploadedFile(f'sample.{file_type}', content, content_type='application/pdf')
        return Document.objects.create(
            user=owner,
            title=title,
            original_filename=f'sample.{file_type}',
            file=uploaded,
            file_type=file_type,
            content_type='application/pdf',
            file_size=len(content),
            extracted_text=extracted_text,
            extraction_status=extraction_status,
            page_count=page_count,
            word_count=len((extracted_text or '').split()),
        )

    def test_admin_registration(self):
        self.assertIn(Analysis, admin.site._registry)

    # ------------------------------------------------------------------
    # Successful Analysis & Grounding Verification Tests
    # ------------------------------------------------------------------
    @patch('analysis.services.urllib.request.urlopen')
    def test_successful_contract_analysis_and_header_auth(self, mock_urlopen):
        doc = self._create_document()
        mock_urlopen.return_value = _mock_gemini_http_response(SAMPLE_CONTRACT_AI_RESPONSE)

        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
        data = res.data['data']

        self.assertEqual(data['document_id'], doc.pk)
        self.assertEqual(data['user'], self.user_a.pk)
        self.assertTrue(data['is_legal_contract'])
        self.assertEqual(data['document_type'], 'Non-Disclosure Agreement')
        self.assertEqual(data['analysis_status'], Analysis.AnalysisStatus.COMPLETED)
        # 1 high risky (18) + 1 medium risky (10) + 1 high missing (7) = 35 -> medium
        self.assertEqual(data['risk_score'], 35)
        self.assertEqual(data['risk_level'], Analysis.RiskLevel.MEDIUM)
        self.assertFalse(data['risk_breakdown']['is_illegality_probability'])
        self.assertEqual(len(data['identified_clauses']), 2)
        self.assertTrue(data['identified_clauses'][0]['evidence_verified'])
        self.assertEqual(data['identified_clauses'][0]['page_reference'], 1)
        self.assertEqual(len(data['risky_clauses']), 2)
        self.assertFalse(data['risky_clauses'][0]['is_confirmed_violation'])
        self.assertTrue(data['risky_clauses'][0]['evidence_verified'])
        self.assertEqual(data['risky_clauses'][0]['page_reference'], 2)
        self.assertEqual(len(data['missing_clauses']), 1)
        self.assertEqual(len(data['suggestions']), 1)
        self.assertIn('not professional legal advice', data['disclaimer'].lower())

        # Ensure API key was sent in header and NEVER in the URL query string.
        sent_request = mock_urlopen.call_args.args[0]
        self.assertNotIn('key=', sent_request.full_url)
        self.assertNotIn('test-gemini-secret-key-do-not-leak', sent_request.full_url)
        self.assertEqual(
            sent_request.get_header('X-goog-api-key'),
            'test-gemini-secret-key-do-not-leak',
        )

    @patch('analysis.services.urllib.request.urlopen')
    def test_markdown_fenced_json_is_parsed(self, mock_urlopen):
        doc = self._create_document()
        mock_urlopen.return_value = _mock_gemini_http_response(
            SAMPLE_CONTRACT_AI_RESPONSE,
            wrap_fences=True,
        )
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['data']['risk_score'], 35)

    @patch('analysis.services.urllib.request.urlopen')
    def test_hallucinated_page_reference_and_quote_are_sanitized(self, mock_urlopen):
        doc = self._create_document()
        payload = json.loads(json.dumps(SAMPLE_CONTRACT_AI_RESPONSE))
        payload['identified_clauses'][0]['page_reference'] = 99  # Does not exist in 2-page PDF
        payload['identified_clauses'][0]['evidence'] = (
            'Completely fabricated sentence that never existed in the uploaded contract text.'
        )
        mock_urlopen.return_value = _mock_gemini_http_response(payload)

        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        clause = res.data['data']['identified_clauses'][0]
        self.assertIsNone(clause['page_reference'])
        self.assertFalse(clause['evidence_verified'])

    @patch('analysis.services.urllib.request.urlopen')
    def test_multipage_docx_without_markers_forces_null_page_reference(self, mock_urlopen):
        text_without_markers = (
            'MASTER SERVICES AGREEMENT\n'
            'This Agreement is executed between Alpha Corp and Beta Ltd to deliver software '
            'engineering services. Payment shall be net thirty days from valid invoice receipt. '
            'Each party agrees to protect confidential information shared during this engagement.'
        )
        doc = self._create_document(
            title='MSA',
            file_type='docx',
            extracted_text=text_without_markers,
            page_count=3,
        )
        mock_urlopen.return_value = _mock_gemini_http_response(SAMPLE_CONTRACT_AI_RESPONSE)

        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        for clause in res.data['data']['identified_clauses']:
            self.assertIsNone(clause['page_reference'])
        for risk in res.data['data']['risky_clauses']:
            self.assertIsNone(risk['page_reference'])

    @patch('analysis.services.urllib.request.urlopen')
    def test_non_legal_document_produces_no_fake_findings(self, mock_urlopen):
        recipe_text = (
            '--- Page 1 ---\n'
            'Classic Tomato Soup Recipe\n'
            'Ingredients: four ripe tomatoes, two tablespoons olive oil, three cloves garlic, '
            'salt, black pepper, vegetable broth, and fresh basil leaves. Simmer gently for '
            'thirty minutes and blend until smooth before serving warm.'
        )
        doc = self._create_document(title='Tomato Soup Recipe', extracted_text=recipe_text, page_count=1)
        # Even if model accidentally returns items, backend MUST clear them when is_legal_contract=False.
        mock_urlopen.return_value = _mock_gemini_http_response({
            'is_legal_contract': False,
            'document_type': 'Recipe',
            'non_legal_reason': 'Document contains cooking instructions rather than contractual terms.',
            'summary': 'This document appears to be a tomato soup recipe. Legal contract screening was skipped.',
            'identified_clauses': [{'title': 'Should Be Dropped', 'category': 'General'}],
            'risky_clauses': [{'title': 'Should Be Dropped', 'explanation': 'Fake risk', 'severity': 'high'}],
            'missing_clauses': [{'clause_name': 'Should Be Dropped', 'importance': 'high'}],
            'suggestions': [{'title': 'Should Be Dropped', 'recommendation': 'None'}],
        })

        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        data = res.data['data']
        self.assertFalse(data['is_legal_contract'])
        self.assertEqual(data['analysis_status'], Analysis.AnalysisStatus.NOT_APPLICABLE)
        self.assertIsNone(data['risk_score'])
        self.assertEqual(data['risk_level'], Analysis.RiskLevel.NOT_APPLICABLE)
        self.assertEqual(data['identified_clauses'], [])
        self.assertEqual(data['risky_clauses'], [])
        self.assertEqual(data['missing_clauses'], [])
        self.assertEqual(data['suggestions'], [])

    # ------------------------------------------------------------------
    # Validation Error Tests (must NOT call Gemini API)
    # ------------------------------------------------------------------
    @patch('analysis.services.urllib.request.urlopen')
    def test_reject_unsupported_document_type(self, mock_urlopen):
        doc = self._create_document(file_type='doc')
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('unsupported document type', res.data['message'].lower())
        mock_urlopen.assert_not_called()

    @patch('analysis.services.urllib.request.urlopen')
    def test_reject_ocr_required_document(self, mock_urlopen):
        doc = self._create_document(
            extracted_text='',
            extraction_status=Document.ExtractionStatus.OCR_REQUIRED,
        )
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('ocr', res.data['message'].lower())
        mock_urlopen.assert_not_called()

    @patch('analysis.services.urllib.request.urlopen')
    def test_reject_failed_extraction_document(self, mock_urlopen):
        doc = self._create_document(
            extracted_text='',
            extraction_status=Document.ExtractionStatus.FAILED,
        )
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('extraction failed', res.data['message'].lower())
        mock_urlopen.assert_not_called()

    @patch('analysis.services.urllib.request.urlopen')
    def test_reject_empty_and_insufficient_text(self, mock_urlopen):
        self._auth(self.user_a)
        empty_doc = self._create_document(extracted_text='   ')
        res_empty = self.client.post(self.analyze_url, {'document_id': empty_doc.pk}, format='json')
        self.assertEqual(res_empty.status_code, status.HTTP_400_BAD_REQUEST)

        short_doc = self._create_document(extracted_text='--- Page 1 ---\nShort contract draft.')
        res_short = self.client.post(self.analyze_url, {'document_id': short_doc.pk}, format='json')
        self.assertEqual(res_short.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('too short', res_short.data['message'].lower())
        mock_urlopen.assert_not_called()

    def test_reject_invalid_and_nonexistent_document_id(self):
        self._auth(self.user_a)
        res_missing = self.client.post(self.analyze_url, {}, format='json')
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)

        res_404 = self.client.post(self.analyze_url, {'document_id': 999999}, format='json')
        self.assertEqual(res_404.status_code, status.HTTP_404_NOT_FOUND)

    # ------------------------------------------------------------------
    # Authentication & Authorization Tests
    # ------------------------------------------------------------------
    def test_unauthenticated_requests_rejected(self):
        doc = self._create_document()
        analysis = Analysis.objects.create(
            user=self.user_a,
            document=doc,
            summary='Test summary',
            analysis_status=Analysis.AnalysisStatus.COMPLETED,
        )
        detail_url = reverse('analysis:analysis-detail', kwargs={'pk': analysis.pk})

        self.assertEqual(
            self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_invalid_and_expired_jwt_rejected(self):
        doc = self._create_document()
        # Invalid malformed token
        self.client.credentials(HTTP_AUTHORIZATION='Bearer not-a-valid-jwt-token')
        self.assertEqual(
            self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        # Expired token (exp in the past)
        from datetime import timedelta
        from rest_framework_simplejwt.tokens import AccessToken
        expired_token = AccessToken.for_user(self.user_a)
        expired_token['token_version'] = self.user_a.profile.token_version
        expired_token.set_exp(lifetime=timedelta(seconds=-10))
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {str(expired_token)}')
        self.assertEqual(
            self.client.get(self.list_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    @patch('analysis.services.urllib.request.urlopen')
    def test_cross_user_access_strictly_blocked(self, mock_urlopen):
        doc_a = self._create_document(user=self.user_a)
        analysis_a = Analysis.objects.create(
            user=self.user_a,
            document=doc_a,
            summary='Alice private analysis',
            analysis_status=Analysis.AnalysisStatus.COMPLETED,
        )
        detail_url = reverse('analysis:analysis-detail', kwargs={'pk': analysis_a.pk})

        self._auth(self.user_b)
        res_analyze = self.client.post(self.analyze_url, {'document_id': doc_a.pk}, format='json')
        self.assertEqual(res_analyze.status_code, status.HTTP_403_FORBIDDEN)
        mock_urlopen.assert_not_called()

        res_get = self.client.get(detail_url)
        self.assertEqual(res_get.status_code, status.HTTP_403_FORBIDDEN)

        res_del = self.client.delete(detail_url)
        self.assertEqual(res_del.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Analysis.objects.filter(pk=analysis_a.pk).exists())

        res_list = self.client.get(self.list_url)
        self.assertEqual(res_list.status_code, status.HTTP_200_OK)
        self.assertEqual(res_list.data['data']['count'], 0)

    def test_list_filter_detail_and_delete_for_owner(self):
        doc_a = self._create_document(user=self.user_a, title='Employment Offer')
        doc_b = self._create_document(user=self.user_b, title='Bob Lease')
        a1 = Analysis.objects.create(
            user=self.user_a,
            document=doc_a,
            document_type='Employment Agreement',
            is_legal_contract=True,
            summary='High risk employment contract screening.',
            risk_score=72,
            risk_level=Analysis.RiskLevel.HIGH,
            analysis_status=Analysis.AnalysisStatus.COMPLETED,
        )
        Analysis.objects.create(
            user=self.user_a,
            document=doc_a,
            document_type='Non-Legal Document',
            is_legal_contract=False,
            summary='Recipe note.',
            risk_score=None,
            risk_level=Analysis.RiskLevel.NOT_APPLICABLE,
            analysis_status=Analysis.AnalysisStatus.NOT_APPLICABLE,
        )
        Analysis.objects.create(
            user=self.user_b,
            document=doc_b,
            document_type='Lease Agreement',
            is_legal_contract=True,
            summary='Bob private lease.',
            risk_score=20,
            risk_level=Analysis.RiskLevel.LOW,
            analysis_status=Analysis.AnalysisStatus.COMPLETED,
        )

        self._auth(self.user_a)
        res_all = self.client.get(self.list_url)
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        self.assertEqual(res_all.data['data']['count'], 2)

        # Sorting by highest risk must place scored contracts BEFORE NULL (non-legal) records.
        res_sorted_risk = self.client.get(f'{self.list_url}?ordering=-risk_score')
        self.assertEqual(res_sorted_risk.status_code, status.HTTP_200_OK)
        self.assertEqual(res_sorted_risk.data['data']['results'][0]['id'], a1.pk)
        self.assertIsNone(res_sorted_risk.data['data']['results'][1]['risk_score'])

        res_filtered = self.client.get(f'{self.list_url}?risk_level=high&search=employment')
        self.assertEqual(res_filtered.status_code, status.HTTP_200_OK)
        self.assertEqual(res_filtered.data['data']['count'], 1)
        self.assertEqual(res_filtered.data['data']['results'][0]['id'], a1.pk)

        detail_url = reverse('analysis:analysis-detail', kwargs={'pk': a1.pk})
        res_detail = self.client.get(detail_url)
        self.assertEqual(res_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(res_detail.data['data']['id'], a1.pk)

        res_del = self.client.delete(detail_url)
        self.assertEqual(res_del.status_code, status.HTTP_200_OK)
        self.assertFalse(Analysis.objects.filter(pk=a1.pk).exists())
        # Underlying Document must remain intact after deleting an Analysis.
        self.assertTrue(Document.objects.filter(pk=doc_a.pk).exists())

    # ------------------------------------------------------------------
    # AI Provider Failure Tests
    # ------------------------------------------------------------------
    @override_settings(GEMINI_API_KEY='')
    def test_missing_api_key_returns_503_and_records_failed_analysis(self):
        doc = self._create_document()
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(res.data['success'])
        self.assertIn('analysis_id', res.data['errors'])
        failed = Analysis.objects.get(pk=res.data['errors']['analysis_id'][0])
        self.assertEqual(failed.analysis_status, Analysis.AnalysisStatus.FAILED)
        self.assertIsNone(failed.risk_score)

    @patch('analysis.services.urllib.request.urlopen')
    def test_gemini_http_auth_error_does_not_leak_key(self, mock_urlopen):
        doc = self._create_document()
        mock_urlopen.side_effect = urllib.error.HTTPError(
            url='https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
            code=403,
            msg='Forbidden',
            hdrs=None,
            fp=io.BytesIO(b'{"error":{"message":"API key invalid"}}'),
        )
        self._auth(self.user_a)
        res = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn('test-gemini-secret-key-do-not-leak', json.dumps(res.data))
        self.assertEqual(Analysis.objects.filter(document=doc).first().analysis_status, Analysis.AnalysisStatus.FAILED)

    @patch('analysis.services.urllib.request.urlopen')
    def test_gemini_rate_limit_timeout_and_invalid_json(self, mock_urlopen):
        doc = self._create_document()
        self._auth(self.user_a)

        # 429 rate limit
        mock_urlopen.side_effect = urllib.error.HTTPError(
            url='https://example.com', code=429, msg='Too Many Requests', hdrs=None, fp=None
        )
        res_429 = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res_429.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # Timeout
        mock_urlopen.side_effect = TimeoutError('timed out')
        res_timeout = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res_timeout.status_code, status.HTTP_504_GATEWAY_TIMEOUT)

        # Malformed JSON from model
        mock_resp = MagicMock()
        mock_resp.read.return_value = json.dumps({
            'candidates': [{'finishReason': 'STOP', 'content': {'parts': [{'text': 'not valid json {'}]}}]
        }).encode('utf-8')
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False
        mock_urlopen.side_effect = None
        mock_urlopen.return_value = mock_resp
        res_bad_json = self.client.post(self.analyze_url, {'document_id': doc.pk}, format='json')
        self.assertEqual(res_bad_json.status_code, status.HTTP_502_BAD_GATEWAY)

    @patch('analysis.services.urllib.request.urlopen')
    def test_gemini_safety_blocked_prompt(self, mock_urlopen):
        mock_resp = MagicMock()
        mock_resp.read.return_value = json.dumps({
            'promptFeedback': {'blockReason': 'SAFETY'},
        }).encode('utf-8')
        mock_resp.__enter__.return_value = mock_resp
        mock_resp.__exit__.return_value = False
        mock_urlopen.return_value = mock_resp

        with self.assertRaises(AIProviderError) as ctx:
            call_gemini_api(prompt='test prompt')
        self.assertEqual(ctx.exception.http_status, 422)
        self.assertEqual(ctx.exception.code, 'content_blocked')
