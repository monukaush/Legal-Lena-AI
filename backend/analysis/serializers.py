"""Serializers for Legal Lena AI Document Analysis API endpoints."""

from rest_framework import serializers

from .models import Analysis


class AnalyzeDocumentRequestSerializer(serializers.Serializer):
    """Validate incoming request body for POST /api/analysis/analyze/."""

    document_id = serializers.IntegerField(min_value=1, required=True)


class AnalysisListSerializer(serializers.ModelSerializer):
    """Lightweight summary serializer for analysis history listings."""

    document_id = serializers.IntegerField(read_only=True)
    document_title = serializers.CharField(source='document.title', read_only=True)
    document_file_type = serializers.CharField(source='document.file_type', read_only=True)
    risk_level_label = serializers.CharField(source='get_risk_level_display', read_only=True)
    status_label = serializers.CharField(source='get_analysis_status_display', read_only=True)
    clause_counts = serializers.SerializerMethodField()

    class Meta:
        model = Analysis
        fields = [
            'id',
            'user',
            'document_id',
            'document_title',
            'document_file_type',
            'document_type',
            'is_legal_contract',
            'summary',
            'risk_score',
            'risk_level',
            'risk_level_label',
            'analysis_status',
            'status_label',
            'clause_counts',
            'ai_provider',
            'ai_model',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_clause_counts(self, obj: Analysis) -> dict[str, int]:
        return {
            'identified': len(obj.identified_clauses) if isinstance(obj.identified_clauses, list) else 0,
            'risky': len(obj.risky_clauses) if isinstance(obj.risky_clauses, list) else 0,
            'missing': len(obj.missing_clauses) if isinstance(obj.missing_clauses, list) else 0,
            'suggestions': len(obj.suggestions) if isinstance(obj.suggestions, list) else 0,
        }


class AnalysisDetailSerializer(AnalysisListSerializer):
    """Full structured analysis result including clauses, risks, breakdown, and disclaimer."""

    class Meta(AnalysisListSerializer.Meta):
        fields = [
            'id',
            'user',
            'document',
            'document_id',
            'document_title',
            'document_file_type',
            'document_type',
            'is_legal_contract',
            'non_legal_reason',
            'summary',
            'risk_score',
            'risk_level',
            'risk_level_label',
            'risk_breakdown',
            'identified_clauses',
            'risky_clauses',
            'missing_clauses',
            'suggestions',
            'analysis_status',
            'status_label',
            'error_message',
            'ai_provider',
            'ai_model',
            'disclaimer',
            'clause_counts',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields
