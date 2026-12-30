"""Authenticated API views for Phase 9 ML-Based Legal Intelligence."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response
from documents.models import Document

from .ml_engine import (
    classify_clauses,
    classify_document_clauses,
    classify_document_text,
    get_all_models_info,
    predict_preliminary_risk,
)
from .ml_serializers import (
    MLClauseClassifyRequestSerializer,
    MLDocumentClassifyRequestSerializer,
    MLRiskPredictRequestSerializer,
)
from .services import AnalysisValidationError, validate_document_for_analysis
from .throttles import MLClassificationThrottle


def _get_owned_document_text(user, document_id: int) -> tuple[Document | None, str | None, object | None]:
    """Fetch document, enforce strict owner check, and validate extracted text."""
    document = get_object_or_404(Document, pk=document_id)
    if document.user_id != user.id:
        return None, None, error_response(
            message="You do not have permission to access another user's document.",
            errors={'document_id': ["You do not have permission to access another user's document."]},
            http_status=status.HTTP_403_FORBIDDEN,
        )
    try:
        doc_context = validate_document_for_analysis(document)
    except AnalysisValidationError as exc:
        return None, None, error_response(
            message=exc.message,
            errors={exc.field: [exc.message]},
            http_status=exc.http_status,
        )
    return document, doc_context['prepared_text'], None


class MLDocumentClassifyView(APIView):
    """POST /api/analysis/ml/classify-document/ — classify an owned document using TF-IDF ML."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [MLClassificationThrottle]

    def post(self, request):
        serializer = MLDocumentClassifyRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        document, text, err = _get_owned_document_text(
            request.user, serializer.validated_data['document_id']
        )
        if err is not None:
            return err

        try:
            result = classify_document_text(text)
        except ValueError as exc:
            return error_response(
                message=str(exc),
                errors={'document_id': [str(exc)]},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        result['document_id'] = document.pk
        msg = (
            'ML document classification completed.'
            if result.get('status') == 'completed'
            else 'ML document classification model is not yet available.'
        )
        return success_response(message=msg, data=result, http_status=status.HTTP_200_OK)


class MLClauseClassifyView(APIView):
    """POST /api/analysis/ml/classify-clauses/ — classify document clauses or supplied clause strings."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [MLClassificationThrottle]

    def post(self, request):
        serializer = MLClauseClassifyRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        document_id = serializer.validated_data.get('document_id')
        clauses = serializer.validated_data.get('clauses')

        try:
            if clauses:
                result = classify_clauses(clauses)
            else:
                document, text, err = _get_owned_document_text(request.user, document_id)
                if err is not None:
                    return err
                result = classify_document_clauses(text)
                result['document_id'] = document.pk
        except ValueError as exc:
            return error_response(
                message=str(exc),
                errors={'detail': [str(exc)]},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        msg = (
            'ML clause classification completed.'
            if result.get('status') == 'completed'
            else 'ML clause classification model is not yet available.'
        )
        return success_response(message=msg, data=result, http_status=status.HTTP_200_OK)


class MLRiskPredictView(APIView):
    """POST /api/analysis/ml/predict-risk/ — preliminary ML risk screening indicator."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [MLClassificationThrottle]

    def post(self, request):
        serializer = MLRiskPredictRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        document_id = serializer.validated_data.get('document_id')
        raw_text = serializer.validated_data.get('text')
        document = None

        if raw_text:
            target_text = raw_text
        else:
            document, target_text, err = _get_owned_document_text(request.user, document_id)
            if err is not None:
                return err

        try:
            result = predict_preliminary_risk(target_text)
        except ValueError as exc:
            return error_response(
                message=str(exc),
                errors={'detail': [str(exc)]},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        if document is not None:
            result['document_id'] = document.pk

        msg = (
            'Preliminary ML risk screening completed.'
            if result.get('status') == 'completed'
            else 'ML risk screening model is not yet available.'
        )
        return success_response(message=msg, data=result, http_status=status.HTTP_200_OK)


class MLModelsInfoView(APIView):
    """GET /api/analysis/ml/models/ — list model availability, provenance, and evaluation metrics."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        info = get_all_models_info()
        return success_response(
            message='ML model registry information retrieved successfully.',
            data=info,
            http_status=status.HTTP_200_OK,
        )
