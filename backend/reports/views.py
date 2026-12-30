"""API views for the Legal Lena AI Professional Legal Audit Reports module."""

import logging
import re

from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response
from analysis.models import Analysis
from comparison.models import ContractComparison

from .models import LegalReport
from .permissions import IsReportOwner
from .serializers import (
    GenerateReportSerializer,
    LegalReportDetailSerializer,
    LegalReportListSerializer,
)
from .services import (
    ReportValidationError,
    generate_comparison_report,
    generate_document_audit_report,
)

logger = logging.getLogger('reports')


class ReportListCreateView(APIView):
    """List the authenticated user's legal reports or generate a new PDF report."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = (
            LegalReport.objects.filter(user=request.user)
            .select_related('document', 'analysis', 'comparison')
            .order_by('-created_at')
        )
        report_type = (request.query_params.get('report_type') or '').strip().lower()
        valid_types = {choice for choice, _ in LegalReport.ReportType.choices}
        if report_type in valid_types:
            queryset = queryset.filter(report_type=report_type)

        serializer = LegalReportListSerializer(queryset, many=True)
        return success_response(
            message='Reports retrieved successfully.',
            data=serializer.data,
            http_status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = GenerateReportSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        report_type = serializer.validated_data['report_type']
        report_title = serializer.validated_data.get('report_title', '')
        force_regenerate = serializer.validated_data.get('force_regenerate', False)

        try:
            if report_type == LegalReport.ReportType.DOCUMENT_AUDIT:
                analysis = get_object_or_404(
                    Analysis.objects.select_related('document'),
                    pk=serializer.validated_data['analysis_id'],
                )
                if analysis.user_id != request.user.id or analysis.document.user_id != request.user.id:
                    return error_response(
                        message="You do not have permission to generate a report for another user's analysis.",
                        errors={'analysis_id': ["You do not have permission to access another user's analysis."]},
                        http_status=status.HTTP_403_FORBIDDEN,
                    )
                report, created = generate_document_audit_report(
                    request.user,
                    analysis,
                    report_title=report_title,
                    force_regenerate=force_regenerate,
                )
            else:
                comparison = get_object_or_404(
                    ContractComparison.objects.select_related('document_a', 'document_b'),
                    pk=serializer.validated_data['comparison_id'],
                )
                if comparison.user_id != request.user.id:
                    return error_response(
                        message="You do not have permission to generate a report for another user's comparison.",
                        errors={'comparison_id': ["You do not have permission to access another user's comparison."]},
                        http_status=status.HTTP_403_FORBIDDEN,
                    )
                report, created = generate_comparison_report(
                    request.user,
                    comparison,
                    report_title=report_title,
                    force_regenerate=force_regenerate,
                )
        except ReportValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=exc.http_status,
            )

        return success_response(
            message=(
                'Legal audit report generated successfully.'
                if created
                else 'Existing completed report retrieved.'
            ),
            data=LegalReportDetailSerializer(report).data,
            http_status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ReportDetailView(APIView):
    """Retrieve or delete a single LegalReport (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsReportOwner]

    def _get_report(self, request, pk: int) -> LegalReport:
        report = get_object_or_404(
            LegalReport.objects.select_related('document', 'analysis', 'comparison'),
            pk=pk,
        )
        self.check_object_permissions(request, report)
        return report

    def get(self, request, pk: int):
        report = self._get_report(request, pk)
        return success_response(
            message='Report retrieved successfully.',
            data=LegalReportDetailSerializer(report).data,
            http_status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        report = self._get_report(request, pk)
        report_id = report.pk
        report.delete()
        logger.info('Report deleted report_id=%s user_id=%s', report_id, request.user.pk)
        return success_response(
            message='Report deleted successfully.',
            data={'id': report_id},
            http_status=status.HTTP_200_OK,
        )


class ReportDownloadView(APIView):
    """Securely download the generated PDF binary for an owned LegalReport."""

    permission_classes = [IsAuthenticated, IsReportOwner]

    def get(self, request, pk: int):
        report = get_object_or_404(LegalReport, pk=pk)
        self.check_object_permissions(request, report)

        if report.report_status != LegalReport.ReportStatus.COMPLETED or not report.pdf_file:
            return error_response(
                message='The PDF file for this report is not available.',
                http_status=status.HTTP_404_NOT_FOUND,
            )

        safe_name = re.sub(r'[^A-Za-z0-9._\-]+', '_', report.report_title).strip('_')[:120] or 'legal_report'
        if not safe_name.lower().endswith('.pdf'):
            safe_name += '.pdf'

        try:
            file_handle = report.pdf_file.open('rb')
        except FileNotFoundError:
            return error_response(
                message='The stored PDF report file could not be found on the server.',
                http_status=status.HTTP_404_NOT_FOUND,
            )

        response = FileResponse(
            file_handle,
            content_type='application/pdf',
            as_attachment=True,
            filename=safe_name,
        )
        return response
