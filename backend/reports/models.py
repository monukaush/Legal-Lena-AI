"""Database models for the Legal Lena AI Professional Legal Audit Reports module."""

import os
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


def report_upload_path(instance, filename: str) -> str:
    """Generate a non-guessable, path-traversal-safe per-user storage path for report PDFs."""
    _, ext = os.path.splitext(filename or '')
    ext = ext.lower() if ext.lower() == '.pdf' else '.pdf'
    return f'reports/user_{instance.user_id}/{uuid.uuid4().hex}{ext}'


class LegalReport(models.Model):
    """Stores a persistent Legal Audit Report (JSON snapshot + generated PDF file)."""

    class ReportType(models.TextChoices):
        DOCUMENT_AUDIT = 'document_audit', 'Document Audit Report'
        CONTRACT_COMPARISON = 'contract_comparison', 'Contract Comparison Report'

    class ReportStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        GENERATING = 'generating', 'Generating'
        COMPLETED = 'completed', 'Completed'
        FAILED = 'failed', 'Failed'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='legal_reports',
    )
    document = models.ForeignKey(
        'documents.Document',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='legal_reports',
    )
    analysis = models.ForeignKey(
        'analysis.Analysis',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='legal_reports',
    )
    comparison = models.ForeignKey(
        'comparison.ContractComparison',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='legal_reports',
    )
    report_title = models.CharField(max_length=255, db_index=True)
    report_type = models.CharField(
        max_length=30,
        choices=ReportType.choices,
        db_index=True,
    )
    report_status = models.CharField(
        max_length=20,
        choices=ReportStatus.choices,
        default=ReportStatus.PENDING,
        db_index=True,
    )
    report_data = models.JSONField(default=dict, blank=True)
    pdf_file = models.FileField(
        upload_to=report_upload_path,
        max_length=500,
        null=True,
        blank=True,
    )
    file_size = models.PositiveBigIntegerField(default=0)
    error_message = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Legal Report'
        verbose_name_plural = 'Legal Reports'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at'], name='rep_user_created_idx'),
            models.Index(fields=['user', 'report_type'], name='rep_user_type_idx'),
            models.Index(fields=['user', 'report_status'], name='rep_user_status_idx'),
        ]

    def clean(self):
        super().clean()
        if self.report_type == self.ReportType.DOCUMENT_AUDIT and not self.analysis_id:
            raise ValidationError('Document Audit Reports require a source analysis.')
        if self.report_type == self.ReportType.CONTRACT_COMPARISON and not self.comparison_id:
            raise ValidationError('Contract Comparison Reports require a source comparison.')

    def __str__(self) -> str:
        return f'{self.report_title} ({self.report_type}, user={self.user_id}, status={self.report_status})'
