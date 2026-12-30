"""Serializers for Legal Lena AI Documents API endpoints."""

import os

from rest_framework import serializers

from .models import Document


class DocumentListSerializer(serializers.ModelSerializer):
    """Lightweight metadata serializer for document history lists (excludes full extracted_text)."""

    has_extracted_text = serializers.BooleanField(read_only=True)

    class Meta:
        model = Document
        fields = [
            'id',
            'title',
            'original_filename',
            'file_type',
            'content_type',
            'file_size',
            'extraction_status',
            'extraction_method',
            'ocr_confidence',
            'ocr_pages_count',
            'extraction_error',
            'page_count',
            'word_count',
            'has_extracted_text',
            'uploaded_at',
            'updated_at',
        ]
        read_only_fields = fields


class DocumentDetailSerializer(DocumentListSerializer):
    """Detailed document metadata (still excludes potentially massive raw extracted_text)."""

    class Meta(DocumentListSerializer.Meta):
        fields = DocumentListSerializer.Meta.fields


class DocumentUploadSerializer(serializers.Serializer):
    """Accept multipart file uploads with an optional custom title."""

    file = serializers.FileField(required=True)
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')

    def validate_title(self, value: str) -> str:
        return (value or '').strip()

    @staticmethod
    def derive_title(title: str, sanitized_filename: str) -> str:
        if title:
            return title[:255]
        stem, _ = os.path.splitext(sanitized_filename)
        return (stem.replace('_', ' ').strip() or sanitized_filename)[:255]
