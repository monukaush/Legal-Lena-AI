"""Django admin registration for the Contract Comparison module."""

from django.contrib import admin

from .models import ContractComparison


@admin.register(ContractComparison)
class ContractComparisonAdmin(admin.ModelAdmin):
    list_display = ('id', 'comparison_title', 'user', 'document_a', 'document_b', 'status', 'created_at')
    list_filter = ('status', 'created_at')
    search_fields = ('comparison_title', 'user__email', 'document_a__title', 'document_b__title')
    raw_id_fields = ('user', 'document_a', 'document_b')
