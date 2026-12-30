"""API views for the Legal Lena AI Documents Management module."""

import logging

from django.db.models import Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response

from .models import Document
from .permissions import IsDocumentOwner
from .serializers import (
    DocumentDetailSerializer,
    DocumentListSerializer,
    DocumentUploadSerializer,
)
from .services import (
    DocumentValidationError,
    split_text_into_pages,
    validate_and_extract_document,
)
from .throttles import DocumentUploadThrottle

logger = logging.getLogger('documents')

ALLOWED_ORDERINGS = {
    'uploaded_at': 'uploaded_at',
    '-uploaded_at': '-uploaded_at',
    'title': 'title',
    '-title': '-title',
    'file_size': 'file_size',
    '-file_size': '-file_size',
}


class DocumentPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class DocumentUploadView(APIView):
    """Upload a PDF, DOCX, or TXT legal document, validate contents, and extract text."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [DocumentUploadThrottle]

    def post(self, request):
        serializer = DocumentUploadSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        uploaded_file = serializer.validated_data['file']
        raw_title = serializer.validated_data.get('title', '')

        try:
            result = validate_and_extract_document(uploaded_file)
        except DocumentValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        title = DocumentUploadSerializer.derive_title(raw_title, result.sanitized_filename)
        uploaded_file.seek(0)

        document = Document.objects.create(
            user=request.user,
            title=title,
            original_filename=result.sanitized_filename,
            file=uploaded_file,
            file_type=result.file_type,
            content_type=result.content_type,
            file_size=result.file_size,
            extracted_text=result.extracted_text,
            extraction_status=result.extraction_status,
            extraction_method=result.extraction_method,
            ocr_confidence=result.ocr_confidence,
            ocr_pages_count=result.ocr_pages_count,
            extraction_metadata=result.extraction_metadata,
            extraction_error=result.extraction_error,
            page_count=result.page_count,
            word_count=result.word_count,
        )

        logger.info(
            'Document uploaded document_id=%s user_id=%s type=%s status=%s',
            document.pk,
            request.user.pk,
            document.file_type,
            document.extraction_status,
        )

        message_map = {
            Document.ExtractionStatus.COMPLETED: 'Document uploaded and text extracted successfully.',
            Document.ExtractionStatus.OCR_REQUIRED: (
                'Document uploaded. Scanned PDF detected — OCR is required for text extraction.'
            ),
            Document.ExtractionStatus.FAILED: (
                'Document uploaded, but text extraction failed. See extraction_error for details.'
            ),
        }

        return success_response(
            message=message_map.get(document.extraction_status, 'Document uploaded successfully.'),
            data=DocumentDetailSerializer(document).data,
            http_status=status.HTTP_201_CREATED,
        )


class DocumentListView(APIView):
    """List authenticated user's documents with pagination, search, filtering, and sorting."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = Document.objects.filter(user=request.user).defer('extracted_text')

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search) | Q(original_filename__icontains=search)
            )

        file_type = (request.query_params.get('file_type') or '').strip().lower()
        if file_type in {Document.FileType.PDF, Document.FileType.DOCX, Document.FileType.TXT}:
            queryset = queryset.filter(file_type=file_type)

        extraction_status = (request.query_params.get('extraction_status') or '').strip().lower()
        valid_statuses = {choice for choice, _ in Document.ExtractionStatus.choices}
        if extraction_status in valid_statuses:
            queryset = queryset.filter(extraction_status=extraction_status)

        ordering_param = (request.query_params.get('ordering') or '-uploaded_at').strip()
        queryset = queryset.order_by(ALLOWED_ORDERINGS.get(ordering_param, '-uploaded_at'))

        paginator = DocumentPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = DocumentListSerializer(page, many=True)

        return success_response(
            message='Documents retrieved successfully',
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


class DocumentDetailView(APIView):
    """Retrieve metadata for or delete a specific document (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsDocumentOwner]

    def _get_document(self, request, pk: int) -> Document:
        document = get_object_or_404(Document.objects.defer('extracted_text'), pk=pk)
        self.check_object_permissions(request, document)
        return document

    def get(self, request, pk: int):
        document = self._get_document(request, pk)
        return success_response(
            message='Document retrieved successfully',
            data=DocumentDetailSerializer(document).data,
            http_status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        document = self._get_document(request, pk)
        doc_id = document.pk
        document.delete()
        logger.info('Document deleted document_id=%s user_id=%s', doc_id, request.user.pk)
        return success_response(
            message='Document deleted successfully.',
            data={'id': doc_id},
            http_status=status.HTTP_200_OK,
        )


class DocumentDownloadView(APIView):
    """Download the original uploaded file (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsDocumentOwner]

    def get(self, request, pk: int):
        document = get_object_or_404(Document.objects.defer('extracted_text'), pk=pk)
        self.check_object_permissions(request, document)

        if not document.file or not document.file.name:
            return error_response(
                message='The stored file for this document is missing.',
                http_status=status.HTTP_404_NOT_FOUND,
            )

        storage = document.file.storage
        if not storage.exists(document.file.name):
            return error_response(
                message='The stored file could not be found on the server.',
                http_status=status.HTTP_404_NOT_FOUND,
            )

        file_handle = storage.open(document.file.name, 'rb')
        response = FileResponse(
            file_handle,
            as_attachment=True,
            filename=document.original_filename,
            content_type=document.content_type or 'application/octet-stream',
        )
        response['X-Content-Type-Options'] = 'nosniff'
        return response


class DocumentTextView(APIView):
    """Retrieve extracted text with page boundaries for a specific document (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsDocumentOwner]

    def get(self, request, pk: int):
        document = get_object_or_404(Document, pk=pk)
        self.check_object_permissions(request, document)

        pages = (
            split_text_into_pages(document.extracted_text, document.page_count)
            if document.extraction_status == Document.ExtractionStatus.COMPLETED
            else []
        )

        message = 'Extracted text retrieved successfully.'
        if document.extraction_status == Document.ExtractionStatus.OCR_REQUIRED:
            message = 'OCR is required to extract text from this scanned PDF.'
        elif document.extraction_status == Document.ExtractionStatus.FAILED:
            message = 'Text extraction failed for this document.'

        return success_response(
            message=message,
            data={
                'id': document.pk,
                'title': document.title,
                'file_type': document.file_type,
                'extraction_status': document.extraction_status,
                'extraction_method': document.extraction_method,
                'ocr_confidence': document.ocr_confidence,
                'ocr_pages_count': document.ocr_pages_count,
                'extraction_metadata': document.extraction_metadata,
                'extraction_error': document.extraction_error,
                'has_extracted_text': document.has_extracted_text,
                'page_count': document.page_count,
                'word_count': document.word_count,
                'extracted_text': document.extracted_text,
                'pages': pages,
            },
            http_status=status.HTTP_200_OK,
        )
