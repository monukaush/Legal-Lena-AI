"""Serializers for the Legal Lena AI Reports module."""

from rest_framework import serializers

from .models import LegalReport


class GenerateReportSerializer(serializers.Serializer):
    report_type = serializers.ChoiceField(choices=LegalReport.ReportType.choices)
    analysis_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    comparison_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    report_title = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    force_regenerate = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        rtype = attrs['report_type']
        if rtype == LegalReport.ReportType.DOCUMENT_AUDIT and not attrs.get('analysis_id'):
            raise serializers.ValidationError({
                'analysis_id': ['analysis_id is required for a document_audit report.']
            })
        if rtype == LegalReport.ReportType.CONTRACT_COMPARISON and not attrs.get('comparison_id'):
            raise serializers.ValidationError({
                'comparison_id': ['comparison_id is required for a contract_comparison report.']
            })
        return attrs


class LegalReportListSerializer(serializers.ModelSerializer):
    document_name = serializers.SerializerMethodField()
    risk_score = serializers.SerializerMethodField()
    risk_level = serializers.SerializerMethodField()
    total_changes = serializers.SerializerMethodField()

    class Meta:
        model = LegalReport
        fields = [
            'id',
            'report_title',
            'report_type',
            'report_status',
            'document_id',
            'analysis_id',
            'comparison_id',
            'document_name',
            'risk_score',
            'risk_level',
            'total_changes',
            'file_size',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_document_name(self, obj) -> str:
        data = obj.report_data if isinstance(obj.report_data, dict) else {}
        if obj.report_type == LegalReport.ReportType.DOCUMENT_AUDIT:
            return (data.get('document') or {}).get('name') or (
                obj.document.original_filename if obj.document else 'Document'
            )
        doc_a = (data.get('document_a') or {}).get('name') or 'Document A'
        doc_b = (data.get('document_b') or {}).get('name') or 'Document B'
        return f'{doc_a} vs {doc_b}'

    def get_risk_score(self, obj):
        data = obj.report_data if isinstance(obj.report_data, dict) else {}
        return (data.get('risk_overview') or {}).get('risk_score')

    def get_risk_level(self, obj):
        data = obj.report_data if isinstance(obj.report_data, dict) else {}
        if obj.report_type == LegalReport.ReportType.DOCUMENT_AUDIT:
            return (data.get('risk_overview') or {}).get('risk_level')
        return None

    def get_total_changes(self, obj):
        data = obj.report_data if isinstance(obj.report_data, dict) else {}
        if obj.report_type == LegalReport.ReportType.CONTRACT_COMPARISON:
            return (data.get('counts') or {}).get('total_changes', 0)
        return None


class LegalReportDetailSerializer(LegalReportListSerializer):
    class Meta(LegalReportListSerializer.Meta):
        fields = LegalReportListSerializer.Meta.fields + ['report_data', 'error_message']
        read_only_fields = fields
