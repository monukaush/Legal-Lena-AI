"""API views for the Legal Lena AI Document Analysis module."""

import logging

from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response
from documents.models import Document

from .models import Analysis
from .permissions import IsAnalysisOwner
from .serializers import (
    AnalysisDetailSerializer,
    AnalysisListSerializer,
    AnalyzeDocumentRequestSerializer,
)
from .services import (
    AIProviderError,
    AnalysisValidationError,
    run_document_analysis,
)
from .throttles import DocumentAnalysisThrottle

logger = logging.getLogger('analysis')

ALLOWED_ORDERINGS = {
    'created_at': F('created_at').asc(),
    '-created_at': F('created_at').desc(),
    'risk_score': F('risk_score').asc(nulls_last=True),
    '-risk_score': F('risk_score').desc(nulls_last=True),
}


class AnalysisPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class AnalyzeDocumentView(APIView):
    """Run AI-assisted preliminary legal screening on an uploaded Document owned by the caller."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [DocumentAnalysisThrottle]

    def post(self, request):
        serializer = AnalyzeDocumentRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        document_id = serializer.validated_data['document_id']
        document = get_object_or_404(Document, pk=document_id)

        # Enforce strict owner check BEFORE inspecting extraction status or text.
        if document.user_id != request.user.id:
            return error_response(
                message="You do not have permission to analyze another user's document.",
                errors={'document_id': ["You do not have permission to analyze another user's document."]},
                http_status=status.HTTP_403_FORBIDDEN,
            )

        try:
            analysis = run_document_analysis(request.user, document)
        except AnalysisValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=exc.http_status,
            )
        except AIProviderError as exc:
            errors_payload = {'detail': [exc.message], 'code': [exc.code]}
            if exc.analysis_id is not None:
                errors_payload['analysis_id'] = [exc.analysis_id]
            return error_response(
                message=exc.message,
                errors=errors_payload,
                http_status=exc.http_status,
            )

        message = (
            'Preliminary legal document analysis completed successfully.'
            if analysis.analysis_status == Analysis.AnalysisStatus.COMPLETED
            else (
                'Document screened: this file does not appear to be a legal contract. '
                'No contract risk findings were generated.'
            )
        )
        return success_response(
            message=message,
            data=AnalysisDetailSerializer(analysis).data,
            http_status=status.HTTP_201_CREATED,
        )


class AnalysisListView(APIView):
    """List the authenticated user's analyses with pagination, search, filtering, and sorting."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = (
            Analysis.objects.filter(user=request.user)
            .select_related('document')
        )

        document_id = (request.query_params.get('document_id') or '').strip()
        if document_id.isdigit():
            queryset = queryset.filter(document_id=int(document_id))

        analysis_status = (request.query_params.get('analysis_status') or '').strip().lower()
        valid_statuses = {choice for choice, _ in Analysis.AnalysisStatus.choices}
        if analysis_status in valid_statuses:
            queryset = queryset.filter(analysis_status=analysis_status)

        risk_level = (request.query_params.get('risk_level') or '').strip().lower()
        valid_risk_levels = {choice for choice, _ in Analysis.RiskLevel.choices}
        if risk_level in valid_risk_levels:
            queryset = queryset.filter(risk_level=risk_level)

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(document__title__icontains=search)
                | Q(document_type__icontains=search)
                | Q(summary__icontains=search)
            )

        ordering_param = (request.query_params.get('ordering') or '-created_at').strip()
        queryset = queryset.order_by(ALLOWED_ORDERINGS.get(ordering_param, F('created_at').desc()))

        paginator = AnalysisPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = AnalysisListSerializer(page, many=True)

        return success_response(
            message='Analyses retrieved successfully.',
            data={
                'count': paginator.page.paginator.count,
                'page': paginator.page.number,
                'page_size': paginator.get_page_size(request),
                'total_pages': paginator.page.paginator.num_pages,
                'next': paginator.get_next_link(),
                'previous': paginator.get_previous_link(),
                'results': serializer.data,
            },
            http_status=status.HTTP_200_OK,
        )


class AnalysisDetailView(APIView):
    """Retrieve or delete a specific Analysis record (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsAnalysisOwner]

    def _get_analysis(self, request, pk: int) -> Analysis:
        analysis = get_object_or_404(
            Analysis.objects.select_related('document'),
            pk=pk,
        )
        self.check_object_permissions(request, analysis)
        return analysis

    def get(self, request, pk: int):
        analysis = self._get_analysis(request, pk)
        return success_response(
            message='Analysis retrieved successfully.',
            data=AnalysisDetailSerializer(analysis).data,
            http_status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        analysis = self._get_analysis(request, pk)
        analysis_id = analysis.pk
        analysis.delete()
        logger.info('Analysis deleted analysis_id=%s user_id=%s', analysis_id, request.user.pk)
        return success_response(
            message='Analysis deleted successfully.',
            data={'id': analysis_id},
            http_status=status.HTTP_200_OK,
        )
