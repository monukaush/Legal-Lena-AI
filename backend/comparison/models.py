"""Database models for the Legal Lena AI Contract Comparison module."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q


class ContractComparison(models.Model):
    """Stores a persistent AI-assisted comparison between two user-owned documents."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        COMPLETED = 'completed', 'Completed'
        FAILED = 'failed', 'Failed'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='contract_comparisons',
    )
    document_a = models.ForeignKey(
        'documents.Document',
        on_delete=models.CASCADE,
        related_name='comparisons_as_document_a',
    )
    document_b = models.ForeignKey(
        'documents.Document',
        on_delete=models.CASCADE,
        related_name='comparisons_as_document_b',
    )
    comparison_title = models.CharField(max_length=255)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    comparison_result = models.JSONField(default=dict, blank=True)
    summary = models.TextField(blank=True, default='')
    error_message = models.TextField(blank=True, default='')
    ai_model = models.CharField(max_length=120, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Contract Comparison'
        verbose_name_plural = 'Contract Comparisons'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at'], name='comp_user_created_idx'),
            models.Index(fields=['user', 'status'], name='comp_user_status_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~Q(document_a=F('document_b')),
                name='comparison_document_a_ne_document_b',
            ),
        ]

    def clean(self):
        super().clean()
        if self.document_a_id and self.document_b_id and self.document_a_id == self.document_b_id:
            raise ValidationError('Cannot compare a document with itself.')

    def __str__(self) -> str:
        return f'{self.comparison_title} (user={self.user_id}, status={self.status})'
