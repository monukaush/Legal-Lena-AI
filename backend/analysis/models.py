"""Database models for the Legal Lena AI Document Analysis module."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from .prompts import LEGAL_DISCLAIMER


class Analysis(models.Model):
    """Stores AI-assisted preliminary legal document screening results."""

    class RiskLevel(models.TextChoices):
        LOW = 'low', 'Low Risk'
        MEDIUM = 'medium', 'Medium Risk'
        HIGH = 'high', 'High Risk'
        NOT_APPLICABLE = 'not_applicable', 'Not Applicable'

    class AnalysisStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        COMPLETED = 'completed', 'Completed'
        NOT_APPLICABLE = 'not_applicable', 'Not Applicable (Non-Legal Document)'
        FAILED = 'failed', 'Failed'

    class MLStatus(models.TextChoices):
        COMPLETED = 'completed', 'Completed'
        PARTIAL = 'partial', 'Partial'
        MODEL_UNAVAILABLE = 'model_unavailable', 'Model Unavailable'
        SKIPPED = 'skipped', 'Skipped'
        FAILED = 'failed', 'Failed'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='analyses',
    )
    document = models.ForeignKey(
        'documents.Document',
        on_delete=models.CASCADE,
        related_name='analyses',
    )
    document_type = models.CharField(max_length=120, blank=True, default='')
    is_legal_contract = models.BooleanField(default=False, db_index=True)
    non_legal_reason = models.TextField(blank=True, default='')
    summary = models.TextField(blank=True, default='')
    risk_score = models.PositiveSmallIntegerField(null=True, blank=True)
    risk_level = models.CharField(
        max_length=20,
        choices=RiskLevel.choices,
        default=RiskLevel.NOT_APPLICABLE,
        db_index=True,
    )
    risk_breakdown = models.JSONField(default=dict, blank=True)
    identified_clauses = models.JSONField(default=list, blank=True)
    risky_clauses = models.JSONField(default=list, blank=True)
    missing_clauses = models.JSONField(default=list, blank=True)
    suggestions = models.JSONField(default=list, blank=True)
    analysis_status = models.CharField(
        max_length=25,
        choices=AnalysisStatus.choices,
        default=AnalysisStatus.PENDING,
        db_index=True,
    )
    error_message = models.TextField(blank=True, default='')
    ai_provider = models.CharField(max_length=50, blank=True, default='google_gemini')
    ai_model = models.CharField(max_length=100, blank=True, default='')
    # Phase 9 ML-based screening outputs (kept strictly separate from Gemini findings)
    ml_status = models.CharField(
        max_length=25,
        choices=MLStatus.choices,
        default=MLStatus.SKIPPED,
        db_index=True,
    )
    ml_document_classification = models.JSONField(default=dict, blank=True)
    ml_clause_classifications = models.JSONField(default=list, blank=True)
    ml_risk_prediction = models.JSONField(default=dict, blank=True)
    ml_model_metadata = models.JSONField(default=dict, blank=True)
    disclaimer = models.TextField(default=LEGAL_DISCLAIMER)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Analysis'
        verbose_name_plural = 'Analyses'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', '-created_at'], name='analysis_user_created_idx'),
            models.Index(fields=['user', 'document', '-created_at'], name='analysis_user_doc_idx'),
            models.Index(fields=['user', 'analysis_status'], name='analysis_user_status_idx'),
            models.Index(fields=['user', 'risk_level'], name='analysis_user_risk_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(risk_score__isnull=True)
                | (Q(risk_score__gte=0) & Q(risk_score__lte=100)),
                name='analysis_risk_score_range_0_100',
            ),
        ]

    def __str__(self) -> str:
        score_label = f'{self.risk_score}/100' if self.risk_score is not None else 'N/A'
        return (
            f'Analysis #{self.pk} for Document #{self.document_id} '
            f'({self.analysis_status}, risk={score_label})'
        )
