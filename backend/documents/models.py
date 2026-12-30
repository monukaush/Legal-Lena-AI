"""Database models for the Legal Lena AI Documents Management module."""

import os
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q


def document_upload_path(instance, filename: str) -> str:
    """Generate a non-guessable, path-traversal-safe per-user storage path."""
    _, ext = os.path.splitext(filename or '')
    ext = ext.lower()
    if ext not in {'.pdf', '.docx', '.txt'}:
        ext = f'.{instance.file_type}' if instance.file_type else ''
    return f'documents/user_{instance.user_id}/{uuid.uuid4().hex}{ext}'


class Document(models.Model):
    """Legal document uploaded and owned by a user, with extracted text metadata."""

    class FileType(models.TextChoices):
        PDF = 'pdf', 'PDF'
        DOCX = 'docx', 'DOCX'
        TXT = 'txt', 'TXT'

    class ExtractionStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        COMPLETED = 'completed', 'Completed'
        FAILED = 'failed', 'Failed'
        OCR_REQUIRED = 'ocr_required', 'OCR Required'

    class ExtractionMethod(models.TextChoices):
        NONE = '', 'Not Extracted'
        PYMUPDF = 'pymupdf', 'PyMuPDF (Text Layer)'
        OCR = 'ocr', 'Tesseract OCR'
        HYBRID = 'hybrid', 'Hybrid (PyMuPDF + OCR)'
        DOCX = 'docx', 'python-docx'
        TXT = 'txt', 'UTF-8 Plain Text'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='documents',
    )
    title = models.CharField(max_length=255, db_index=True)
    original_filename = models.CharField(max_length=255)
    file = models.FileField(upload_to=document_upload_path, max_length=500)
    file_type = models.CharField(max_length=10, choices=FileType.choices, db_index=True)
    content_type = models.CharField(max_length=120, default='application/octet-stream')
    file_size = models.PositiveBigIntegerField()
    extracted_text = models.TextField(blank=True, default='')
    extraction_status = models.CharField(
        max_length=20,
        choices=ExtractionStatus.choices,
        default=ExtractionStatus.PENDING,
        db_index=True,
    )
    extraction_method = models.CharField(
        max_length=20,
        choices=ExtractionMethod.choices,
        blank=True,
        default='',
        db_index=True,
    )
    ocr_confidence = models.FloatField(null=True, blank=True)
    ocr_pages_count = models.PositiveIntegerField(default=0)
    extraction_metadata = models.JSONField(default=dict, blank=True)
    extraction_error = models.TextField(blank=True, default='')
    page_count = models.PositiveIntegerField(default=0)
    word_count = models.PositiveIntegerField(default=0)
    uploaded_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Document'
        verbose_name_plural = 'Documents'
        ordering = ['-uploaded_at']
        indexes = [
            models.Index(fields=['user', '-uploaded_at'], name='docs_doc_user_uploaded_idx'),
            models.Index(fields=['user', 'file_type'], name='docs_doc_user_type_idx'),
            models.Index(fields=['user', 'extraction_status'], name='docs_doc_user_status_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(file_size__gt=0),
                name='documents_document_file_size_gt_0',
            ),
        ]

    def __str__(self) -> str:
        return f'{self.title} ({self.file_type.upper()}, user={self.user_id})'

    @property
    def has_extracted_text(self) -> bool:
        return self.extraction_status == self.ExtractionStatus.COMPLETED and bool(
            (self.extracted_text or '').strip()
        )
