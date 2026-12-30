"""Service layer for building immutable report snapshots and generating ReportLab PDFs."""

from __future__ import annotations

import logging
import re

from django.core.files.base import ContentFile
from django.utils import timezone

from analysis.models import Analysis
from analysis.prompts import LEGAL_DISCLAIMER
from comparison.models import ContractComparison
from comparison.prompts import COMPARISON_LEGAL_DISCLAIMER

from .models import LegalReport
from .pdf_builder import render_report_pdf

logger = logging.getLogger('reports')


class ReportValidationError(Exception):
    """Raised when report generation input or source record state is invalid."""

    def __init__(self, message: str, field: str = 'detail', http_status: int = 400):
        super().__init__(message)
        self.message = message
        self.field = field
        self.http_status = http_status


def _format_dt(dt) -> str:
    if not dt:
        return 'Not available'
    return timezone.localtime(dt).strftime('%d %b %Y, %I:%M %p')


def _safe_pdf_filename(title: str) -> str:
    slug = re.sub(r'[^A-Za-z0-9._\-]+', '_', (title or 'legal_report').strip()).strip('_')
    slug = slug[:120] or 'legal_report'
    return f'{slug}.pdf'


def build_document_audit_data(analysis: Analysis, report_title: str) -> dict:
    """Snapshot real saved Analysis data into an immutable report_data dict (never modifies Analysis)."""
    document = analysis.document
    doc_name = document.original_filename or document.title
    now_label = _format_dt(timezone.now())

    return {
        'report_meta': {
            'report_type': LegalReport.ReportType.DOCUMENT_AUDIT,
            'report_title': report_title,
            'analysis_id': analysis.pk,
            'analysis_date': _format_dt(analysis.created_at),
            'generated_at': now_label,
            'ai_model': analysis.ai_model or '',
            'ai_provider': analysis.ai_provider or 'google_gemini',
        },
        'document': {
            'id': document.pk,
            'name': doc_name,
            'title': document.title,
            'file_type': document.file_type,
            'document_type': analysis.document_type or 'Legal Document',
            'page_count': document.page_count,
            'word_count': document.word_count,
        },
        'is_legal_contract': analysis.is_legal_contract,
        'non_legal_reason': analysis.non_legal_reason or '',
        'risk_overview': {
            'risk_score': analysis.risk_score,
            'risk_level': analysis.risk_level,
            'risk_breakdown': analysis.risk_breakdown or {},
        },
        'summary': analysis.summary or 'No executive summary recorded.',
        'identified_clauses': list(analysis.identified_clauses or []),
        'risky_clauses': list(analysis.risky_clauses or []),
        'missing_clauses': list(analysis.missing_clauses or []),
        'suggestions': list(analysis.suggestions or []),
        'disclaimer': analysis.disclaimer or LEGAL_DISCLAIMER,
    }


def build_comparison_report_data(comparison: ContractComparison, report_title: str) -> dict:
    """Snapshot real saved ContractComparison data into an immutable report_data dict."""
    result = comparison.comparison_result if isinstance(comparison.comparison_result, dict) else {}
    now_label = _format_dt(timezone.now())
    doc_a_name = comparison.document_a.original_filename or comparison.document_a.title
    doc_b_name = comparison.document_b.original_filename or comparison.document_b.title

    return {
        'report_meta': {
            'report_type': LegalReport.ReportType.CONTRACT_COMPARISON,
            'report_title': report_title,
            'comparison_id': comparison.pk,
            'comparison_date': _format_dt(comparison.created_at),
            'generated_at': now_label,
            'ai_model': comparison.ai_model or '',
        },
        'document_a': result.get('document_a_meta') or {
            'id': comparison.document_a_id,
            'name': doc_a_name,
            'title': comparison.document_a.title,
        },
        'document_b': result.get('document_b_meta') or {
            'id': comparison.document_b_id,
            'name': doc_b_name,
            'title': comparison.document_b.title,
        },
        'summary': comparison.summary or 'No comparison summary recorded.',
        'counts': result.get('counts') or {},
        'risk_summary': result.get('risk_summary') or {},
        'differences': list(result.get('differences') or []),
        'added_clauses': list(result.get('added_clauses') or []),
        'removed_clauses': list(result.get('removed_clauses') or []),
        'modified_clauses': list(result.get('modified_clauses') or []),
        'financial_differences': list(result.get('financial_differences') or []),
        'risk_changes': list(result.get('risk_changes') or []),
        'unchanged_clauses': list(result.get('unchanged_clauses') or []),
        'disclaimer': result.get('disclaimer') or COMPARISON_LEGAL_DISCLAIMER,
    }


def generate_document_audit_report(
    user,
    analysis: Analysis,
    *,
    report_title: str = '',
    force_regenerate: bool = False,
) -> tuple[LegalReport, bool]:
    """Generate (or reuse existing) Document Audit Report PDF from a completed Analysis.

    Returns ``(report, created)``.
    """
    if analysis.analysis_status not in (
        Analysis.AnalysisStatus.COMPLETED,
        Analysis.AnalysisStatus.NOT_APPLICABLE,
    ):
        raise ReportValidationError(
            f'Cannot generate a report from an analysis with status "{analysis.analysis_status}".',
            field='analysis_id',
        )

    if not force_regenerate:
        existing = (
            LegalReport.objects.filter(
                user=user,
                analysis=analysis,
                report_type=LegalReport.ReportType.DOCUMENT_AUDIT,
                report_status=LegalReport.ReportStatus.COMPLETED,
            )
            .order_by('-created_at')
            .first()
        )
        if existing and existing.pdf_file:
            return existing, False

    doc_name = analysis.document.original_filename or analysis.document.title
    base_name = re.sub(r'\.[^/.]+$', '', doc_name)
    title = (report_title or '').strip() or f'{base_name} Audit Report'
    title = title[:255]

    report_data = build_document_audit_data(analysis, title)
    report = LegalReport.objects.create(
        user=user,
        document=analysis.document,
        analysis=analysis,
        report_title=title,
        report_type=LegalReport.ReportType.DOCUMENT_AUDIT,
        report_status=LegalReport.ReportStatus.GENERATING,
        report_data=report_data,
    )

    try:
        pdf_bytes = render_report_pdf(LegalReport.ReportType.DOCUMENT_AUDIT, report_data)
        report.pdf_file.save(_safe_pdf_filename(title), ContentFile(pdf_bytes), save=False)
        report.file_size = len(pdf_bytes)
        report.report_status = LegalReport.ReportStatus.COMPLETED
        report.error_message = ''
        report.save()
        logger.info('Generated document audit report_id=%s analysis_id=%s size=%s', report.pk, analysis.pk, len(pdf_bytes))
        return report, True
    except Exception as exc:
        report.report_status = LegalReport.ReportStatus.FAILED
        report.error_message = 'Failed to generate PDF report.'
        report.save(update_fields=['report_status', 'error_message', 'updated_at'])
        logger.exception('Document audit PDF generation failed report_id=%s', report.pk)
        raise ReportValidationError('Failed to render the PDF audit report.', http_status=500) from exc


def generate_comparison_report(
    user,
    comparison: ContractComparison,
    *,
    report_title: str = '',
    force_regenerate: bool = False,
) -> tuple[LegalReport, bool]:
    """Generate (or reuse existing) Contract Comparison Report PDF from a completed comparison.

    Returns ``(report, created)``.
    """
    if comparison.status != ContractComparison.Status.COMPLETED:
        raise ReportValidationError(
            f'Cannot generate a report from a comparison with status "{comparison.status}".',
            field='comparison_id',
        )

    if not force_regenerate:
        existing = (
            LegalReport.objects.filter(
                user=user,
                comparison=comparison,
                report_type=LegalReport.ReportType.CONTRACT_COMPARISON,
                report_status=LegalReport.ReportStatus.COMPLETED,
            )
            .order_by('-created_at')
            .first()
        )
        if existing and existing.pdf_file:
            return existing, False

    title = (report_title or '').strip() or f'{comparison.comparison_title} Report'
    title = title[:255]

    report_data = build_comparison_report_data(comparison, title)
    report = LegalReport.objects.create(
        user=user,
        document=comparison.document_a,
        comparison=comparison,
        report_title=title,
        report_type=LegalReport.ReportType.CONTRACT_COMPARISON,
        report_status=LegalReport.ReportStatus.GENERATING,
        report_data=report_data,
    )

    try:
        pdf_bytes = render_report_pdf(LegalReport.ReportType.CONTRACT_COMPARISON, report_data)
        report.pdf_file.save(_safe_pdf_filename(title), ContentFile(pdf_bytes), save=False)
        report.file_size = len(pdf_bytes)
        report.report_status = LegalReport.ReportStatus.COMPLETED
        report.error_message = ''
        report.save()
        logger.info('Generated comparison report_id=%s comparison_id=%s size=%s', report.pk, comparison.pk, len(pdf_bytes))
        return report, True
    except Exception as exc:
        report.report_status = LegalReport.ReportStatus.FAILED
        report.error_message = 'Failed to generate PDF report.'
        report.save(update_fields=['report_status', 'error_message', 'updated_at'])
        logger.exception('Comparison PDF generation failed report_id=%s', report.pk)
        raise ReportValidationError('Failed to render the comparison PDF report.', http_status=500) from exc
