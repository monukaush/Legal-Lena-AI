"""Request serializers for Phase 9 ML-Based Legal Intelligence API endpoints."""

from rest_framework import serializers


class MLDocumentClassifyRequestSerializer(serializers.Serializer):
    """Validate input for POST /api/analysis/ml/classify-document/."""

    document_id = serializers.IntegerField(min_value=1, required=True)


class MLClauseClassifyRequestSerializer(serializers.Serializer):
    """Validate input for POST /api/analysis/ml/classify-clauses/."""

    document_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    clauses = serializers.ListField(
        child=serializers.CharField(allow_blank=False, max_length=10000),
        min_length=1,
        max_length=200,
        required=False,
    )

    def validate(self, attrs):
        if not attrs.get('document_id') and not attrs.get('clauses'):
            raise serializers.ValidationError(
                'Provide either "document_id" or a non-empty "clauses" list.'
            )
        return attrs


class MLRiskPredictRequestSerializer(serializers.Serializer):
    """Validate input for POST /api/analysis/ml/predict-risk/."""

    document_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    text = serializers.CharField(allow_blank=False, max_length=120000, required=False)

    def validate(self, attrs):
        if not attrs.get('document_id') and not (attrs.get('text') or '').strip():
            raise serializers.ValidationError(
                'Provide either "document_id" or non-empty "text".'
            )
        return attrs
