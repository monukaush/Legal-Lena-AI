"""Comprehensive automated tests for the Legal Lena AI Documents Management module."""

import io
import os
import shutil
import tempfile
import zipfile

import pymupdf
from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from docx import Document as DocxDocument
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.tokens import get_tokens_for_user

from .models import Document

User = get_user_model()

TEST_PASSWORD = 'StrongLegal!Pass2026'


def build_pdf_bytes(pages_text: list[str], encrypt_password: str | None = None) -> bytes:
    """Create a real in-memory PDF document using PyMuPDF."""
    doc = pymupdf.open()
    for text in pages_text:
        page = doc.new_page()
        if text:
            page.insert_text((72, 72), text)
    if encrypt_password:
        buf = doc.tobytes(
            encryption=pymupdf.PDF_ENCRYPT_AES_256,
            owner_pw=encrypt_password,
            user_pw=encrypt_password,
        )
    else:
        buf = doc.tobytes()
    doc.close()
    return buf


def build_docx_bytes(paragraphs: list[str], table_rows: list[list[str]] | None = None) -> bytes:
    """Create a real in-memory DOCX document using python-docx."""
    doc = DocxDocument()
    for para in paragraphs:
        doc.add_paragraph(para)
    if table_rows:
        table = doc.add_table(rows=len(table_rows), cols=len(table_rows[0]))
        for r_idx, row in enumerate(table_rows):
            for c_idx, cell_text in enumerate(row):
                table.cell(r_idx, c_idx).text = cell_text
    bio = io.BytesIO()
    doc.save(bio)
    return bio.getvalue()


@override_settings(
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class DocumentsAPITestCase(APITestCase):
    """Test upload, validation, extraction, history, details, download, delete, and security."""

    def setUp(self):
        cache.clear()
        self.temp_media = tempfile.mkdtemp(prefix='legal_lena_test_media_')
        self.media_override = override_settings(MEDIA_ROOT=self.temp_media)
        self.media_override.enable()

        self.user_a = User.objects.create_user(
            username='alice', email='alice@example.com', password=TEST_PASSWORD
        )
        self.user_b = User.objects.create_user(
            username='bob', email='bob@example.com', password=TEST_PASSWORD
        )

        self.upload_url = reverse('documents:document-upload')
        self.list_url = reverse('documents:document-list')

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def _auth(self, user):
        tokens = get_tokens_for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def _upload_sample_txt(self, user=None, name='nda_contract.txt', title='Standard NDA', content=None):
        self._auth(user or self.user_a)
        text = content or (
            'NON-DISCLOSURE AGREEMENT\n'
            'This Agreement is executed under the Indian Contract Act, 1872 between Party A and Party B.'
        )
        upload = SimpleUploadedFile(name, text.encode('utf-8'), content_type='text/plain')
        return self.client.post(
            self.upload_url,
            {'file': upload, 'title': title},
            format='multipart',
        )

    # ------------------------------------------------------------------
    # Upload & Text Extraction Tests
    # ------------------------------------------------------------------
    def test_upload_and_extract_pdf(self):
        self._auth(self.user_a)
        pdf_bytes = build_pdf_bytes([
            'Page one legal terms regarding employment confidentiality and notice periods.',
            'Page two arbitration clause governed by the Arbitration and Conciliation Act 1996.',
        ])
        upload = SimpleUploadedFile(
            '../../evil_path/employment_agreement.pdf',
            pdf_bytes,
            content_type='application/pdf',
        )
        res = self.client.post(
            self.upload_url,
            {'file': upload, 'title': 'Employment Agreement 2026'},
            format='multipart',
        )

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data['success'])
        data = res.data['data']
        self.assertEqual(data['file_type'], 'pdf')
        self.assertEqual(data['extraction_status'], 'completed')
        self.assertEqual(data['page_count'], 2)
        self.assertGreater(data['word_count'], 10)
        self.assertTrue(data['has_extracted_text'])
        # Path traversal stripped from displayed filename
        self.assertEqual(data['original_filename'], 'employment_agreement.pdf')
        self.assertNotIn('..', data['original_filename'])
        # Physical file stored under per-user folder
        doc_obj = Document.objects.get(pk=data['id'])
        self.assertTrue(os.path.exists(doc_obj.file.path))
        self.assertIn(f'user_{self.user_a.pk}', doc_obj.file.name)

        # Text endpoint preserves page boundaries
        text_url = reverse('documents:document-text', kwargs={'pk': doc_obj.pk})
        text_res = self.client.get(text_url)
        self.assertEqual(text_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(text_res.data['data']['pages']), 2)
        self.assertIn('Page one legal terms', text_res.data['data']['pages'][0]['text'])
        self.assertIn('Page two arbitration clause', text_res.data['data']['pages'][1]['text'])

    def test_upload_scanned_pdf_flags_ocr_required(self):
        self._auth(self.user_a)
        pdf_bytes = build_pdf_bytes([''])  # Empty text layer simulates scanned PDF
        upload = SimpleUploadedFile('scanned_lease.pdf', pdf_bytes, content_type='application/pdf')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['data']['extraction_status'], 'ocr_required')
        self.assertFalse(res.data['data']['has_extracted_text'])
        self.assertEqual(res.data['data']['page_count'], 1)
        self.assertIn('ocr', res.data['data']['extraction_error'].lower())

    def test_upload_encrypted_pdf_handled_safely(self):
        self._auth(self.user_a)
        pdf_bytes = build_pdf_bytes(['Confidential text'], encrypt_password='secret')
        upload = SimpleUploadedFile('locked.pdf', pdf_bytes, content_type='application/pdf')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['data']['extraction_status'], 'failed')
        self.assertIn('password', res.data['data']['extraction_error'].lower())

    def test_upload_and_extract_docx_with_table(self):
        self._auth(self.user_a)
        docx_bytes = build_docx_bytes(
            ['Master Service Agreement between Acme India Pvt Ltd and Vendor Corp.'],
            table_rows=[['Clause', 'Cap'], ['Liability', 'INR 10,00,000']],
        )
        upload = SimpleUploadedFile(
            'msa.docx',
            docx_bytes,
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        res = self.client.post(self.upload_url, {'file': upload, 'title': 'Vendor MSA'}, format='multipart')

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        data = res.data['data']
        self.assertEqual(data['file_type'], 'docx')
        self.assertEqual(data['extraction_status'], 'completed')

        text_res = self.client.get(reverse('documents:document-text', kwargs={'pk': data['id']}))
        self.assertEqual(text_res.status_code, status.HTTP_200_OK)
        extracted = text_res.data['data']['extracted_text']
        self.assertIn('Master Service Agreement', extracted)
        self.assertIn('INR 10,00,000', extracted)

    def test_upload_and_extract_txt(self):
        res = self._upload_sample_txt()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        data = res.data['data']
        self.assertEqual(data['file_type'], 'txt')
        self.assertEqual(data['extraction_status'], 'completed')
        self.assertEqual(data['title'], 'Standard NDA')

        text_res = self.client.get(reverse('documents:document-text', kwargs={'pk': data['id']}))
        self.assertIn('Indian Contract Act, 1872', text_res.data['data']['extracted_text'])

    # ------------------------------------------------------------------
    # Validation & Rejection Tests
    # ------------------------------------------------------------------
    def test_reject_unsupported_file_type(self):
        self._auth(self.user_a)
        upload = SimpleUploadedFile('script.exe', b'MZfakebinary', content_type='application/octet-stream')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(res.data['success'])

    def test_reject_empty_file(self):
        self._auth(self.user_a)
        upload = SimpleUploadedFile('empty.txt', b'', content_type='text/plain')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_whitespace_only_txt(self):
        self._auth(self.user_a)
        upload = SimpleUploadedFile('blank.txt', b'   \n\t  ', content_type='text/plain')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_invalid_utf8_txt(self):
        self._auth(self.user_a)
        upload = SimpleUploadedFile('bad_encoding.txt', b'\xff\xfe\xfa\xfb', content_type='text/plain')
        res = self.client.post(self.upload_url, {'file': upload}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_corrupted_pdf_and_spoofed_extension(self):
        self._auth(self.user_a)
        fake_pdf = SimpleUploadedFile('fake.pdf', b'not really a pdf file', content_type='application/pdf')
        res_fake = self.client.post(self.upload_url, {'file': fake_pdf}, format='multipart')
        self.assertEqual(res_fake.status_code, status.HTTP_400_BAD_REQUEST)

        broken_pdf = SimpleUploadedFile('broken.pdf', b'%PDF-1.7\n<<<corrupted>>>', content_type='application/pdf')
        res_broken = self.client.post(self.upload_url, {'file': broken_pdf}, format='multipart')
        self.assertEqual(res_broken.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reject_malformed_docx(self):
        self._auth(self.user_a)
        bio = io.BytesIO()
        with zipfile.ZipFile(bio, 'w') as zf:
            zf.writestr('random.txt', 'not a docx')
        bad_docx = SimpleUploadedFile('bad.docx', bio.getvalue(), content_type='application/octet-stream')
        res = self.client.post(self.upload_url, {'file': bad_docx}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(MAX_DOCUMENT_UPLOAD_SIZE=100)
    def test_reject_oversized_upload(self):
        self._auth(self.user_a)
        big = SimpleUploadedFile('big.txt', b'A' * 250, content_type='text/plain')
        res = self.client.post(self.upload_url, {'file': big}, format='multipart')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('size', res.data['message'].lower())

    # ------------------------------------------------------------------
    # History, Details, Download, Delete & Authorization Tests
    # ------------------------------------------------------------------
    def test_document_history_search_filter_sort_and_pagination(self):
        self._upload_sample_txt(user=self.user_a, name='alpha_nda.txt', title='Alpha NDA')
        self._upload_sample_txt(user=self.user_b, name='bob_secret.txt', title='Bob Secret')
        self._auth(self.user_a)
        pdf_upload = SimpleUploadedFile(
            'beta_lease.pdf',
            build_pdf_bytes(['Commercial lease agreement clause covering lock-in period and rent escalation.']),
            content_type='application/pdf',
        )
        self.client.post(self.upload_url, {'file': pdf_upload, 'title': 'Beta Lease'}, format='multipart')

        # List excludes user_b's document and excludes extracted_text payload
        list_res = self.client.get(self.list_url, {'page_size': 1, 'ordering': '-uploaded_at'})
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['data']['count'], 2)
        self.assertEqual(len(list_res.data['data']['results']), 1)
        self.assertNotIn('extracted_text', list_res.data['data']['results'][0])

        # Filter by file_type
        pdf_only = self.client.get(self.list_url, {'file_type': 'pdf'})
        self.assertEqual(pdf_only.data['data']['count'], 1)
        self.assertEqual(pdf_only.data['data']['results'][0]['title'], 'Beta Lease')

        # Search by title
        search_res = self.client.get(self.list_url, {'search': 'Alpha'})
        self.assertEqual(search_res.data['data']['count'], 1)
        self.assertEqual(search_res.data['data']['results'][0]['title'], 'Alpha NDA')

    def test_document_details_download_and_delete(self):
        upload_res = self._upload_sample_txt()
        doc_id = upload_res.data['data']['id']
        doc_obj = Document.objects.get(pk=doc_id)
        file_path = doc_obj.file.path
        self.assertTrue(os.path.exists(file_path))

        # Details
        detail_url = reverse('documents:document-detail', kwargs={'pk': doc_id})
        detail_res = self.client.get(detail_url)
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['data']['title'], 'Standard NDA')
        self.assertNotIn('extracted_text', detail_res.data['data'])

        # Download
        download_url = reverse('documents:document-download', kwargs={'pk': doc_id})
        dl_res = self.client.get(download_url)
        self.assertEqual(dl_res.status_code, status.HTTP_200_OK)
        self.assertIn('attachment', dl_res['Content-Disposition'])
        self.assertIn('nda_contract.txt', dl_res['Content-Disposition'])
        dl_content = b''.join(dl_res.streaming_content)
        self.assertIn(b'NON-DISCLOSURE AGREEMENT', dl_content)
        # Close underlying file handle on Windows without triggering test DB connection teardown.
        if getattr(dl_res, 'file_to_stream', None):
            dl_res.file_to_stream.close()

        # Delete removes DB record and physical file via post_delete signal (on_commit)
        with self.captureOnCommitCallbacks(execute=True):
            del_res = self.client.delete(detail_url)
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        self.assertFalse(Document.objects.filter(pk=doc_id).exists())
        self.assertFalse(os.path.exists(file_path))

    def test_unauthorized_and_cross_user_access(self):
        upload_res = self._upload_sample_txt(user=self.user_a)
        doc_id = upload_res.data['data']['id']

        detail_url = reverse('documents:document-detail', kwargs={'pk': doc_id})
        download_url = reverse('documents:document-download', kwargs={'pk': doc_id})
        text_url = reverse('documents:document-text', kwargs={'pk': doc_id})

        # Unauthenticated -> 401
        self.client.credentials()
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(download_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(text_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Cross-user (user_b accessing user_a's document) -> 403
        self._auth(self.user_b)
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(download_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(text_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Document.objects.filter(pk=doc_id).exists())

    def test_admin_registered(self):
        self.assertIn(Document, admin.site._registry)
