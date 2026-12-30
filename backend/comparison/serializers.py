"""Serializers for the Legal Lena AI Contract Comparison module."""

from rest_framework import serializers

from .models import ContractComparison


class CreateComparisonSerializer(serializers.Serializer):
    document_a_id = serializers.IntegerField(min_value=1)
    document_b_id = serializers.IntegerField(min_value=1)
    comparison_title = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default='',
    )

    def validate(self, attrs):
        if attrs['document_a_id'] == attrs['document_b_id']:
            raise serializers.ValidationError({
                'document_b_id': ['Cannot compare a document with itself. Please select two different documents.']
            })
        return attrs


class ContractComparisonListSerializer(serializers.ModelSerializer):
    document_a_id = serializers.IntegerField(source='document_a.id', read_only=True)
    document_b_id = serializers.IntegerField(source='document_b.id', read_only=True)
    document_a_name = serializers.SerializerMethodField()
    document_b_name = serializers.SerializerMethodField()
    counts = serializers.SerializerMethodField()

    class Meta:
        model = ContractComparison
        fields = [
            'id',
            'comparison_title',
            'document_a_id',
            'document_a_name',
            'document_b_id',
            'document_b_name',
            'status',
            'summary',
            'counts',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_document_a_name(self, obj) -> str:
        return obj.document_a.original_filename or obj.document_a.title

    def get_document_b_name(self, obj) -> str:
        return obj.document_b.original_filename or obj.document_b.title

    def get_counts(self, obj) -> dict:
        result = obj.comparison_result if isinstance(obj.comparison_result, dict) else {}
        return result.get('counts') or {}


class ContractComparisonDetailSerializer(serializers.ModelSerializer):
    document_a_id = serializers.IntegerField(source='document_a.id', read_only=True)
    document_b_id = serializers.IntegerField(source='document_b.id', read_only=True)
    document_a_name = serializers.SerializerMethodField()
    document_b_name = serializers.SerializerMethodField()

    class Meta:
        model = ContractComparison
        fields = [
            'id',
            'comparison_title',
            'document_a_id',
            'document_a_name',
            'document_b_id',
            'document_b_name',
            'status',
            'summary',
            'comparison_result',
            'error_message',
            'ai_model',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_document_a_name(self, obj) -> str:
        return obj.document_a.original_filename or obj.document_a.title

    def get_document_b_name(self, obj) -> str:
        return obj.document_b.original_filename or obj.document_b.title
