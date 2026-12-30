"""Django admin registration for Legal Reports."""

from django.contrib import admin

from .models import LegalReport


@admin.register(LegalReport)
class LegalReportAdmin(admin.ModelAdmin):
    list_display = ('id', 'report_title', 'report_type', 'report_status', 'user', 'file_size', 'created_at')
    list_filter = ('report_type', 'report_status', 'created_at')
    search_fields = ('report_title', 'user__email')
    raw_id_fields = ('user', 'document', 'analysis', 'comparison')
