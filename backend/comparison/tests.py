"""Tests for the Legal Lena AI Contract Comparison module."""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from documents.models import Document

from .models import ContractComparison

User = get_user_model()


class ContractComparisonAPITests(TestCase):
    def setUp(self):
        cache.clear()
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
            extracted_text=(
                '--- Page 1 ---\n'
                'The Tenant shall pay a refundable security deposit of INR 36,000 before move-in.\n\n'
                '--- Page 2 ---\n'
                'Either party may terminate this agreement by giving 30 days prior written notice.'
            ),
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=2,
            word_count=28,
        )

        self.doc_b = Document.objects.create(
            user=self.user_a,
            title='Rental Agreement v2',
            original_filename='Rental_v2.pdf',
            file=ContentFile(b'%PDF-1.4 v2', name='v2.pdf'),
            file_type='pdf',
            content_type='application/pdf',
            file_size=300,
            extracted_text=(
                '--- Page 1 ---\n'
                'The Tenant shall pay a refundable security deposit of INR 50,000 before move-in.\n\n'
                '--- Page 2 ---\n'
                'Either party may terminate this agreement by giving 30 days prior written notice.\n\n'
                'A late payment penalty of 2% per month shall apply after the 5th day of the month.'
            ),
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=2,
            word_count=46,
        )

        self.doc_other_user = Document.objects.create(
            user=self.user_b,
            title='Bob Contract',
            original_filename='Bob_Contract.pdf',
            file=ContentFile(b'%PDF-1.4 bob', name='bob.pdf'),
            file_type='pdf',
            content_type='application/pdf',
            file_size=128,
            extracted_text='--- Page 1 ---\nBob confidential agreement text that is long enough to validate.',
            extraction_status=Document.ExtractionStatus.COMPLETED,
            page_count=1,
            word_count=12,
        )

    def _auth_as(self, user):
        self.client.force_authenticate(user=user)

    def test_unauthorized_requests_rejected(self):
        self.assertEqual(
            self.client.get('/api/comparison/').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.post('/api/comparison/', {'document_a_id': self.doc_a.id, 'document_b_id': self.doc_b.id}, format='json').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_cannot_compare_document_with_itself(self):
        self._auth_as(self.user_a)
        res = self.client.post(
            '/api/comparison/',
            {'document_a_id': self.doc_a.id, 'document_b_id': self.doc_a.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(ContractComparison.objects.count(), 0)

    def test_cannot_compare_other_users_document(self):
        self._auth_as(self.user_a)
        res = self.client.post(
            '/api/comparison/',
            {'document_a_id': self.doc_a.id, 'document_b_id': self.doc_other_user.id},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    @patch('comparison.services.call_gemini_api')
    def test_create_list_detail_and_delete_comparison(self, mock_gemini):
        mock_gemini.return_value = (
            {
                'summary': 'Document B increases the security deposit and adds a late payment penalty.',
                'differences': [
                    {
                        'diff_id': 'mod-0-0',
                        'change_type': 'modified',
                        'category': 'Security Deposit',
                        'title': 'Security Deposit Increased',
                        'risk_level': 'medium',
                        'risk_direction': 'increased',
                        'is_financial_change': True,
                        'affected_party': 'Tenant',
                        'explanation': 'The security deposit increased from INR 36,000 to INR 50,000.',
                        'potential_impact': 'Higher upfront cash requirement for the tenant.',
                        'suggestion': 'Confirm the revised deposit amount and refund timeline.',
                        'doc_a_excerpt': 'The Tenant shall pay a refundable security deposit of INR 36,000 before move-in.',
                        'doc_b_excerpt': 'The Tenant shall pay a refundable security deposit of INR 50,000 before move-in.',
                    },
                    {
                        'diff_id': 'fake-id-999',
                        'change_type': 'added',
                        'category': 'Fabricated',
                        'title': 'Must be filtered out',
                        'risk_level': 'critical',
                        'risk_direction': 'increased',
                        'is_financial_change': False,
                        'affected_party': 'None',
                        'explanation': 'Should never appear.',
                        'potential_impact': 'None.',
                        'suggestion': 'None.',
                        'doc_a_excerpt': '',
                        'doc_b_excerpt': 'Fake quote',
                    },
                ],
            },
            'gemini-3.5-flash-lite',
        )

        self._auth_as(self.user_a)
        create_res = self.client.post(
            '/api/comparison/',
            {
                'document_a_id': self.doc_a.id,
                'document_b_id': self.doc_b.id,
                'comparison_title': 'Rental v1 vs v2',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        data = create_res.data['data']
        comp_id = data['id']
        result = data['comparison_result']

        # Verified counts: 1 unchanged, 1 modified, 1 added
        self.assertEqual(result['counts']['unchanged'], 1)
        self.assertEqual(result['counts']['modified'], 1)
        self.assertEqual(result['counts']['added'], 1)
        self.assertEqual(result['counts']['removed'], 0)

        # Fake diff_id must be filtered out
        ids = [d['id'] for d in result['differences']]
        self.assertNotIn('fake-id-999', ids)

        # Verify page numbers preserved accurately
        mod_diff = next(d for d in result['differences'] if d['id'] == 'mod-0-0')
        self.assertEqual(mod_diff['document_a']['page_number'], 1)
        self.assertEqual(mod_diff['document_b']['page_number'], 1)
        self.assertIn('36,000', mod_diff['document_a']['excerpt'])
        self.assertIn('50,000', mod_diff['document_b']['excerpt'])
        self.assertTrue(mod_diff['is_financial_change'])

        # List history
        list_res = self.client.get('/api/comparison/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data['data']), 1)

        # Ownership check by user_b
        self._auth_as(self.user_b)
        self.assertEqual(
            self.client.get(f'/api/comparison/{comp_id}/').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f'/api/comparison/{comp_id}/').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Owner retrieve & delete
        self._auth_as(self.user_a)
        detail_res = self.client.get(f'/api/comparison/{comp_id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['data']['comparison_title'], 'Rental v1 vs v2')

        del_res = self.client.delete(f'/api/comparison/{comp_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertFalse(ContractComparison.objects.filter(id=comp_id).exists())
