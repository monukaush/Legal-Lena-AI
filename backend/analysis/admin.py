"""Django Admin registration for the Legal Lena AI Document Analysis module."""

from django.contrib import admin

from .models import Analysis


@admin.register(Analysis)
class AnalysisAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'document',
        'user',
        'document_type',
        'is_legal_contract',
        'risk_score',
        'risk_level',
        'analysis_status',
        'ai_model',
        'created_at',
    )
    list_filter = ('analysis_status', 'risk_level', 'is_legal_contract', 'ai_provider', 'created_at')
    search_fields = ('document__title', 'document_type', 'user__username', 'user__email', 'summary')
    readonly_fields = (
        'created_at',
        'updated_at',
        'ai_provider',
        'ai_model',
        'disclaimer',
    )
    ordering = ('-created_at',)
