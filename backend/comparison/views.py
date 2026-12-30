"""API views for the Legal Lena AI Contract Comparison module."""

import logging

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response
from analysis.services import AIProviderError
from documents.models import Document

from .models import ContractComparison
from .permissions import IsComparisonOwner
from .serializers import (
    ContractComparisonDetailSerializer,
    ContractComparisonListSerializer,
    CreateComparisonSerializer,
)
from .services import ComparisonValidationError, run_contract_comparison
from .throttles import ContractComparisonThrottle

logger = logging.getLogger('comparison')


class ComparisonListCreateView(APIView):
    """List the authenticated user's comparison history or create a new contract comparison."""

    permission_classes = [IsAuthenticated]

    def get_throttles(self):
        if self.request.method == 'POST':
            return [ContractComparisonThrottle()]
        return super().get_throttles()

    def get(self, request):
        queryset = (
            ContractComparison.objects.filter(user=request.user)
            .select_related('document_a', 'document_b')
            .order_by('-created_at')
        )
        serializer = ContractComparisonListSerializer(queryset, many=True)
        return success_response(
            message='Comparisons retrieved successfully.',
            data=serializer.data,
            http_status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = CreateComparisonSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        doc_a_id = serializer.validated_data['document_a_id']
        doc_b_id = serializer.validated_data['document_b_id']
        title = serializer.validated_data.get('comparison_title', '')

        document_a = get_object_or_404(Document, pk=doc_a_id)
        document_b = get_object_or_404(Document, pk=doc_b_id)

        if document_a.user_id != request.user.id:
            return error_response(
                message="You do not have permission to compare another user's document.",
                errors={'document_a_id': ["You do not have permission to access another user's document."]},
                http_status=status.HTTP_403_FORBIDDEN,
            )
        if document_b.user_id != request.user.id:
            return error_response(
                message="You do not have permission to compare another user's document.",
                errors={'document_b_id': ["You do not have permission to access another user's document."]},
                http_status=status.HTTP_403_FORBIDDEN,
            )

        try:
            comparison = run_contract_comparison(
                request.user,
                document_a,
                document_b,
                comparison_title=title,
            )
        except ComparisonValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=exc.http_status,
            )
        except AIProviderError as exc:
            return error_response(
                message=exc.message,
                errors={'detail': [exc.message], 'code': [exc.code]},
                http_status=exc.http_status,
            )

        return success_response(
            message='Contract comparison completed successfully.',
            data=ContractComparisonDetailSerializer(comparison).data,
            http_status=status.HTTP_201_CREATED,
        )


class ComparisonDetailView(APIView):
    """Retrieve or delete a specific ContractComparison record (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsComparisonOwner]

    def _get_comparison(self, request, pk: int) -> ContractComparison:
        comparison = get_object_or_404(
            ContractComparison.objects.select_related('document_a', 'document_b'),
            pk=pk,
        )
        self.check_object_permissions(request, comparison)
        return comparison

    def get(self, request, pk: int):
        comparison = self._get_comparison(request, pk)
        return success_response(
            message='Comparison retrieved successfully.',
            data=ContractComparisonDetailSerializer(comparison).data,
            http_status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        comparison = self._get_comparison(request, pk)
        comp_id = comparison.pk
        comparison.delete()
        logger.info('Comparison deleted comparison_id=%s user_id=%s', comp_id, request.user.pk)
        return success_response(
            message='Comparison deleted successfully.',
            data={'id': comp_id},
            http_status=status.HTTP_200_OK,
        )
