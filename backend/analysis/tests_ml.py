"""Automated tests for Phase 9 ML-Based Legal Intelligence.

Uses temporary CSV datasets and artifacts created strictly inside TemporaryDirectory
for unit/API testing. Never writes fabricated models into production artifacts/.
"""

from __future__ import annotations

import csv
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tokens import get_tokens_for_user
from documents.models import Document

from .ml_engine import (
    UNCERTAIN_LABEL,
    classify_clauses,
    classify_document_text,
    clear_model_cache,
    get_all_models_info,
    predict_preliminary_risk,
)
from .ml_engine.training.train_clause_classifier import train_clause_classifier_from_dataset
from .ml_engine.training.train_document_classifier import train_document_classifier_from_dataset
from .ml_engine.training.train_risk_classifier import train_risk_classifier_from_dataset
from .models import Analysis
from .tests import SAMPLE_CONTRACT_AI_RESPONSE, SAMPLE_NDA_TEXT

User = get_user_model()
TEST_PASSWORD = 'StrongLegal!Pass2026'


def _write_csv(path: Path, rows: list[tuple[str, str]]) -> Path:
    with path.open('w', encoding='utf-8', newline='') as fh:
        writer = csv.writer(fh)
        writer.writerow(['text', 'label'])
        writer.writerows(rows)
    return path


def _train_temp_test_models(artifacts_dir: Path, data_dir: Path) -> None:
    """Train minimal test-only scikit-learn artifacts strictly in a temp directory."""
    doc_rows = [
        ('Tenant pays monthly rent and refundable security deposit to Landlord for residential premises maintenance.', 'Rental Agreement'),
        ('Lease term of eleven months with monthly rent payment, landlord access, and security deposit refund.', 'Rental Agreement'),
        ('Residential tenancy agreement specifying monthly lease rent, electricity charges, and deposit.', 'Rental Agreement'),
        ('Leased apartment agreement between landlord and tenant with rent escalation clause and notice.', 'Rental Agreement'),
        ('Employer hires Employee for full-time software engineering role with annual salary, bonus, and leave.', 'Employment Agreement'),
        ('Offer of employment detailing base compensation, probation period, provident fund, and termination notice.', 'Employment Agreement'),
        ('Employee agrees to perform assigned duties for monthly salary, benefits, and intellectual property assignment.', 'Employment Agreement'),
        ('Employment contract specifying working hours, annual leave, confidentiality, and resignation notice.', 'Employment Agreement'),
        ('Receiving Party shall keep Confidential Information strictly secret and not disclose proprietary trade secrets.', 'Non-Disclosure Agreement (NDA)'),
        ('Mutual non-disclosure agreement protecting confidential business information shared for evaluation.', 'Non-Disclosure Agreement (NDA)'),
        ('Disclosing Party shares confidential technical specifications subject to non-disclosure obligations.', 'Non-Disclosure Agreement (NDA)'),
        ('Confidentiality and non-disclosure undertaking for five years prohibiting unauthorized disclosure.', 'Non-Disclosure Agreement (NDA)'),
    ]
    doc_csv = _write_csv(data_dir / 'docs.csv', doc_rows)
    train_document_classifier_from_dataset(
        dataset_path=doc_csv,
        source='test-only-synthetic-fixture',
        license_name='internal-unit-test',
        artifacts_dir=artifacts_dir,
        test_size=0.25,
        production_validated=False,
    )

    clause_rows = [
        ('The Receiving Party shall keep all Confidential Information strictly confidential for five years.', 'Confidentiality'),
        ('Neither party shall disclose proprietary trade secrets or confidential data to third parties.', 'Confidentiality'),
        ('Confidential information shared under this NDA shall be used solely for evaluation purposes.', 'Confidentiality'),
        ('All non-public technical specifications remain strictly confidential and protected.', 'Confidentiality'),
        ('Either party may terminate this Agreement upon thirty days prior written notice.', 'Termination'),
        ('This contract may be terminated immediately for material breach if uncured within 15 days.', 'Termination'),
        ('Termination of this lease requires two months written notice from either landlord or tenant.', 'Termination'),
        ('Upon termination all licenses cease immediately and access must be revoked.', 'Termination'),
        ('Tenant shall pay a refundable security deposit equal to three months rent prior to move-in.', 'Security Deposit'),
        ('The security deposit of INR 150000 shall be refunded within 30 days of vacating the premises.', 'Security Deposit'),
        ('Landlord may deduct unpaid utility bills or damages from the refundable security deposit.', 'Security Deposit'),
        ('An interest-free security deposit must be deposited upon execution of this rental agreement.', 'Security Deposit'),
    ]
    clause_csv = _write_csv(data_dir / 'clauses.csv', clause_rows)
    train_clause_classifier_from_dataset(
        dataset_path=clause_csv,
        source='test-only-synthetic-fixture',
        license_name='internal-unit-test',
        artifacts_dir=artifacts_dir,
        test_size=0.25,
        production_validated=False,
    )

    risk_rows = [
        ('Monthly salary shall be paid by the first business day via bank transfer with statutory TDS.', 'Low Risk'),
        ('Both parties may inspect the premises with 24 hours advance written notice during business hours.', 'Low Risk'),
        ('Standard mutual confidentiality applies equally to both parties with customary public exclusions.', 'Low Risk'),
        ('Refundable deposit returned in full within 30 days upon peaceful handover of apartment keys.', 'Low Risk'),
        ('Party may amend service fees once annually with 60 days prior written notice to customer.', 'Medium Risk'),
        ('Exclusive jurisdiction lies in the courts of Mumbai with standard 30-day arbitration notice.', 'Medium Risk'),
        ('Late payment accrues interest at 1.5 percent per month after a ten-day grace period.', 'Medium Risk'),
        ('Auto-renewal applies unless cancelled at least 45 days before the end of the term.', 'Medium Risk'),
        ('Indemnify and hold harmless for unlimited direct, indirect, punitive, and consequential damages.', 'High Risk'),
        ('Permanent worldwide non-compete restricting employment in any competing business without compensation.', 'High Risk'),
        ('Unilateral right to terminate immediately without cause or refund while retaining all penalties.', 'High Risk'),
        ('Waives all rights to seek legal remedy, dispute billing, or claim refunds for any defect.', 'High Risk'),
    ]
    risk_csv = _write_csv(data_dir / 'risks.csv', risk_rows)
    train_risk_classifier_from_dataset(
        dataset_path=risk_csv,
        source='test-only-synthetic-fixture',
        license_name='internal-unit-test',
        artifacts_dir=artifacts_dir,
        test_size=0.25,
        production_validated=False,
    )


class MLEngineUnitTests(TestCase):
    def setUp(self):
        clear_model_cache()
        self.tmp_dir = Path(tempfile.mkdtemp())
        self.artifacts_dir = self.tmp_dir / 'artifacts'
        self.data_dir = self.tmp_dir / 'data'
        self.artifacts_dir.mkdir(parents=True)
        self.data_dir.mkdir(parents=True)

    def tearDown(self):
        clear_model_cache()
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def test_missing_artifacts_return_model_unavailable_gracefully(self):
        with override_settings(ML_ARTIFACTS_DIR=str(self.artifacts_dir)):
            clear_model_cache()
            doc_res = classify_document_text(SAMPLE_NDA_TEXT)
            self.assertEqual(doc_res['status'], 'model_unavailable')
            self.assertFalse(doc_res['available'])

            clause_res = classify_clauses(['Either party may terminate on 30 days written notice.'])
            self.assertEqual(clause_res['status'], 'model_unavailable')
            self.assertFalse(clause_res['available'])

            risk_res = predict_preliminary_risk('Unlimited indemnity for consequential damages.')
            self.assertEqual(risk_res['status'], 'model_unavailable')
            self.assertFalse(risk_res['available'])

            info = get_all_models_info()
            self.assertFalse(info['any_model_available'])
            self.assertFalse(info['all_models_validated'])

    def test_training_evaluation_and_prediction_with_temp_models(self):
        _train_temp_test_models(self.artifacts_dir, self.data_dir)
        with override_settings(
            ML_ARTIFACTS_DIR=str(self.artifacts_dir),
            ML_DOC_CONFIDENCE_THRESHOLD=0.25,
            ML_CLAUSE_CONFIDENCE_THRESHOLD=0.25,
            ML_RISK_CONFIDENCE_THRESHOLD=0.25,
        ):
            clear_model_cache()

            doc_res = classify_document_text(
                'Mutual Non-Disclosure Agreement protecting confidential information and trade secrets.'
            )
            self.assertEqual(doc_res['status'], 'completed')
            self.assertTrue(doc_res['available'])
            self.assertEqual(doc_res['predicted_category'], 'Non-Disclosure Agreement (NDA)')
            self.assertGreater(doc_res['confidence'], 0.0)
            self.assertFalse(doc_res['production_validated'])
            self.assertEqual(doc_res['validation_status'], 'not_validated')

            original_clause_1 = '  Either party may terminate this Agreement upon thirty days written notice.  '
            original_clause_2 = 'Tenant shall pay a refundable security deposit equal to three months rent.'
            clause_res = classify_clauses([original_clause_1, original_clause_2])
            self.assertEqual(clause_res['status'], 'completed')
            self.assertEqual(clause_res['count'], 2)
            # Original clause text must be preserved verbatim
            self.assertEqual(clause_res['clauses'][0]['original_text'], original_clause_1)
            self.assertEqual(clause_res['clauses'][1]['original_text'], original_clause_2)

            risk_res = predict_preliminary_risk(
                'Indemnify for unlimited direct, indirect, and consequential damages without cap.'
            )
            self.assertEqual(risk_res['status'], 'completed')
            self.assertFalse(risk_res['is_legal_conclusion'])
            self.assertIn('disclaimer', risk_res)

            info = get_all_models_info()
            self.assertTrue(info['any_model_available'])
            self.assertFalse(info['all_models_validated'])
            doc_metrics = info['models']['document_classifier']['metrics']
            self.assertIn('accuracy', doc_metrics)
            self.assertIn('confusion_matrix', doc_metrics)
            self.assertIn('classification_report', doc_metrics)

    def test_low_confidence_returns_uncertain_label(self):
        _train_temp_test_models(self.artifacts_dir, self.data_dir)
        with override_settings(
            ML_ARTIFACTS_DIR=str(self.artifacts_dir),
            ML_DOC_CONFIDENCE_THRESHOLD=0.99,
        ):
            clear_model_cache()
            doc_res = classify_document_text(
                'General document mentioning miscellaneous terms and administrative notes.'
            )
            self.assertEqual(doc_res['status'], 'completed')
            self.assertTrue(doc_res['is_uncertain'])
            self.assertEqual(doc_res['predicted_category'], UNCERTAIN_LABEL)


class MLAPIIntegrationTests(APITestCase):
    def setUp(self):
        cache.clear()
        clear_model_cache()
        self.tmp_dir = Path(tempfile.mkdtemp())
        self.media_dir = self.tmp_dir / 'media'
        self.artifacts_dir = self.tmp_dir / 'artifacts'
        self.data_dir = self.tmp_dir / 'data'
        self.media_dir.mkdir(parents=True)
        self.artifacts_dir.mkdir(parents=True)
        self.data_dir.mkdir(parents=True)

        self.user_a = User.objects.create_user(
            username='ml_user_a', email='mla@example.com', password=TEST_PASSWORD
        )
        self.user_b = User.objects.create_user(
            username='ml_user_b', email='mlb@example.com', password=TEST_PASSWORD
        )
        self.tokens_a = get_tokens_for_user(self.user_a)
        self.tokens_b = get_tokens_for_user(self.user_b)

        self.doc_a = Document.objects.create(
            user=self.user_a,
            title='Acme Mutual NDA',
            original_filename='acme_nda.txt',
            file=SimpleUploadedFile('acme_nda.txt', SAMPLE_NDA_TEXT.encode('utf-8'), content_type='text/plain'),
            file_type='txt',
            content_type='text/plain',
            file_size=len(SAMPLE_NDA_TEXT.encode('utf-8')),
            extracted_text=SAMPLE_NDA_TEXT,
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=2,
            word_count=len(SAMPLE_NDA_TEXT.split()),
        )

    def tearDown(self):
        clear_model_cache()
        shutil.rmtree(self.tmp_dir, ignore_errors=True)

    def _auth(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def test_ml_endpoints_require_authentication(self):
        self.client.credentials()
        for name in (
            'analysis:ml-models-info',
            'analysis:ml-classify-document',
            'analysis:ml-classify-clauses',
            'analysis:ml-predict-risk',
        ):
            url = reverse(name)
            resp = self.client.get(url) if name.endswith('models-info') else self.client.post(url, {}, format='json')
            self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_document_ownership_enforced_on_ml_endpoints(self):
        self._auth(self.tokens_b)
        with override_settings(ML_ARTIFACTS_DIR=str(self.artifacts_dir)):
            for name in (
                'analysis:ml-classify-document',
                'analysis:ml-classify-clauses',
                'analysis:ml-predict-risk',
            ):
                resp = self.client.post(reverse(name), {'document_id': self.doc_a.pk}, format='json')
                self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_invalid_inputs_rejected_with_400(self):
        self._auth(self.tokens_a)
        resp1 = self.client.post(reverse('analysis:ml-classify-clauses'), {}, format='json')
        self.assertEqual(resp1.status_code, status.HTTP_400_BAD_REQUEST)

        resp2 = self.client.post(reverse('analysis:ml-predict-risk'), {}, format='json')
        self.assertEqual(resp2.status_code, status.HTTP_400_BAD_REQUEST)

        resp3 = self.client.post(reverse('analysis:ml-classify-document'), {}, format='json')
        self.assertEqual(resp3.status_code, status.HTTP_400_BAD_REQUEST)

    def test_ml_models_info_and_classification_endpoints(self):
        _train_temp_test_models(self.artifacts_dir, self.data_dir)
        self._auth(self.tokens_a)

        with override_settings(
            ML_ARTIFACTS_DIR=str(self.artifacts_dir),
            ML_DOC_CONFIDENCE_THRESHOLD=0.25,
            ML_CLAUSE_CONFIDENCE_THRESHOLD=0.25,
            ML_RISK_CONFIDENCE_THRESHOLD=0.25,
        ):
            clear_model_cache()
            models_resp = self.client.get(reverse('analysis:ml-models-info'))
            self.assertEqual(models_resp.status_code, status.HTTP_200_OK)
            self.assertTrue(models_resp.data['data']['any_model_available'])

            doc_resp = self.client.post(
                reverse('analysis:ml-classify-document'),
                {'document_id': self.doc_a.pk},
                format='json',
            )
            self.assertEqual(doc_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(doc_resp.data['data']['status'], 'completed')

            clause_resp = self.client.post(
                reverse('analysis:ml-classify-clauses'),
                {'document_id': self.doc_a.pk},
                format='json',
            )
            self.assertEqual(clause_resp.status_code, status.HTTP_200_OK)
            self.assertGreater(clause_resp.data['data']['count'], 0)

            risk_resp = self.client.post(
                reverse('analysis:ml-predict-risk'),
                {'document_id': self.doc_a.pk},
                format='json',
            )
            self.assertEqual(risk_resp.status_code, status.HTTP_200_OK)
            self.assertFalse(risk_resp.data['data']['is_legal_conclusion'])

    @patch('analysis.services.call_gemini_api')
    def test_existing_gemini_analysis_compatible_without_ml_artifacts(self, mock_gemini):
        mock_gemini.return_value = (SAMPLE_CONTRACT_AI_RESPONSE, 'gemini-test-model')
        self._auth(self.tokens_a)

        with override_settings(ML_ARTIFACTS_DIR=str(self.artifacts_dir)):
            clear_model_cache()
            resp = self.client.post(
                reverse('analysis:analysis-analyze'),
                {'document_id': self.doc_a.pk},
                format='json',
            )
            self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
            data = resp.data['data']
            self.assertEqual(data['analysis_status'], Analysis.AnalysisStatus.COMPLETED)
            self.assertEqual(data['ai_provider'], 'google_gemini')
            self.assertEqual(data['ml_status'], Analysis.MLStatus.MODEL_UNAVAILABLE)
            self.assertEqual(data['document_type'], 'Non-Disclosure Agreement')
