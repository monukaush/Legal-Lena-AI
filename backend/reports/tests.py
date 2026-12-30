"""Tests for the Legal Lena AI Professional Legal Audit Reports module."""

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from analysis.models import Analysis
from comparison.models import ContractComparison
from documents.models import Document

from .models import LegalReport

User = get_user_model()


class LegalReportsAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user_a = User.objects.create_user(
            username='alice',
            email='alice@example.com',
            password='StrongPassword!123',
        )
        self.user_b = User.objects.create_user(
            username='bob',
            email='bob@example.com',
            password='StrongPassword!123',
        )

        self.doc_a = Document.objects.create(
            user=self.user_a,
            title='Rental Agreement v1',
            original_filename='Rental_v1.pdf',
            file=ContentFile(b'%PDF-1.4 v1', name='v1.pdf'),
            file_type='pdf',
            content_type='application/pdf',
            file_size=256,
            extracted_text='--- Page 1 ---\nSecurity deposit of INR 36,000.',
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=1,
            word_count=6,
        )
        self.doc_b = Document.objects.create(
            user=self.user_a,
            title='Rental Agreement v2',
            original_filename='Rental_v2.pdf',
            file=ContentFile(b'%PDF-1.4 v2', name='v2.pdf'),
            file_type='pdf',
            content_type='application/pdf',
            file_size=300,
            extracted_text='--- Page 1 ---\nSecurity deposit of INR 50,000.',
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=1,
            word_count=6,
        )

        self.analysis = Analysis.objects.create(
            user=self.user_a,
            document=self.doc_a,
            document_type='Rental Agreement',
            is_legal_contract=True,
            summary='Residential lease with refundable deposit & 30-day notice.',
            risk_score=38,
            risk_level=Analysis.RiskLevel.MEDIUM,
            analysis_status=Analysis.AnalysisStatus.COMPLETED,
            identified_clauses=[{
                'title': 'Security Deposit',
                'category': 'Financial',
                'summary': 'Refundable deposit required before move-in.',
                'evidence': 'Security deposit of INR 36,000.',
                'page_reference': 1,
            }],
            risky_clauses=[{
                'title': 'Broad Repair Obligation',
                'category': 'Maintenance',
                'severity': 'medium',
                'explanation': 'Tenant bears maintenance costs & minor repairs.',
                'evidence': 'Security deposit of INR 36,000.',
                'page_reference': 1,
                'potential_impact': 'Higher maintenance expense.',
                'suggested_action': 'Clarify structural repair responsibility.',
            }],
            missing_clauses=[{
                'clause_name': 'Force Majeure',
                'importance': 'low',
                'reason': 'Not found in agreement.',
                'recommendation': 'Consider adding a standard force majeure clause.',
            }],
            suggestions=[{
                'title': 'Specify refund timeline',
                'priority': 'medium',
                'category': 'Financial',
                'recommendation': 'Add a 30-day refund timeline after move-out.',
            }],
        )

        self.comparison = ContractComparison.objects.create(
            user=self.user_a,
            document_a=self.doc_a,
            document_b=self.doc_b,
            comparison_title='Rental v1 vs v2',
            status=ContractComparison.Status.COMPLETED,
            summary='Security deposit increased from INR 36,000 to INR 50,000.',
            comparison_result={
                'counts': {
                    'total_changes': 1,
                    'added': 0,
                    'removed': 0,
                    'modified': 1,
                    'unchanged': 0,
                    'financial_changes': 1,
                },
                'risk_summary': {'critical': 0, 'high': 0, 'medium': 1, 'low': 0, 'informational': 0},
                'document_a_meta': {'id': self.doc_a.id, 'name': 'Rental_v1.pdf'},
                'document_b_meta': {'id': self.doc_b.id, 'name': 'Rental_v2.pdf'},
                'differences': [{
                    'id': 'mod-0-0',
                    'change_type': 'modified',
                    'category': 'Security Deposit',
                    'title': 'Security Deposit Increased',
                    'risk_level': 'medium',
                    'risk_direction': 'increased',
                    'is_financial_change': True,
                    'affected_party': 'Tenant',
                    'explanation': 'Deposit raised by INR 14,000.',
                    'potential_impact': 'Higher upfront cost.',
                    'suggestion': 'Verify deposit refund terms.',
                    'document_a': {'document_id': self.doc_a.id, 'page_number': 1, 'excerpt': 'INR 36,000.'},
                    'document_b': {'document_id': self.doc_b.id, 'page_number': 1, 'excerpt': 'INR 50,000.'},
                }],
                'financial_differences': [{
                    'title': 'Security Deposit Increased',
                    'explanation': 'Deposit raised by INR 14,000.',
                }],
                'unchanged_clauses': [],
            },
        )

    def _auth_as(self, user):
        self.client.force_authenticate(user=user)

    def test_unauthorized_requests_rejected(self):
        self.assertEqual(self.client.get('/api/reports/').status_code, status.HTTP_401_UNAUTHORIZED)

    def test_generate_deduplicate_download_and_delete_audit_report(self):
        self._auth_as(self.user_a)
        res = self.client.post(
            '/api/reports/',
            {'report_type': 'document_audit', 'analysis_id': self.analysis.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        report_id = res.data['data']['id']
        self.assertEqual(res.data['data']['report_status'], 'completed')
        self.assertGreater(res.data['data']['file_size'], 1000)

        # Duplicate request without force_regenerate should reuse existing report
        dup_res = self.client.post(
            '/api/reports/',
            {'report_type': 'document_audit', 'analysis_id': self.analysis.id},
            format='json',
        )
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dup_res.data['data']['id'], report_id)
        self.assertEqual(LegalReport.objects.count(), 1)

        # Download real PDF binary
        dl_res = self.client.get(f'/api/reports/{report_id}/download/')
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dl_res['Content-Type'], 'application/pdf')
        pdf_bytes = b''.join(dl_res.streaming_content)
        self.assertTrue(pdf_bytes.startswith(b'%PDF-'))

        # Ownership enforcement
        self._auth_as(self.user_b)
        self.assertEqual(self.client.get(f'/api/reports/{report_id}/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(f'/api/reports/{report_id}/download/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.delete(f'/api/reports/{report_id}/').status_code, status.HTTP_403_FORBIDDEN)

        # Delete
        self._auth_as(self.user_a)
        del_res = self.client.delete(f'/api/reports/{report_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertFalse(LegalReport.objects.filter(id=report_id).exists())

    def test_generate_and_download_comparison_report(self):
        self._auth_as(self.user_a)
        res = self.client.post(
            '/api/reports/',
            {'report_type': 'contract_comparison', 'comparison_id': self.comparison.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        report_id = res.data['data']['id']
        self.assertEqual(res.data['data']['report_type'], 'contract_comparison')
        self.assertEqual(res.data['data']['total_changes'], 1)

        dl_res = self.client.get(f'/api/reports/{report_id}/download/')
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        pdf_bytes = b''.join(dl_res.streaming_content)
        self.assertTrue(pdf_bytes.startswith(b'%PDF-'))

    def test_cannot_generate_report_for_other_users_analysis(self):
        self._auth_as(self.user_b)
        res = self.client.post(
            '/api/reports/',
            {'report_type': 'document_audit', 'analysis_id': self.analysis.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
