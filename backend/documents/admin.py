"""Django Admin registration for the Legal Lena AI Documents module."""

from django.contrib import admin

from .models import Document


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = (
        'title',
        'user',
        'file_type',
        'file_size',
        'extraction_status',
        'page_count',
        'word_count',
        'uploaded_at',
    )
    list_filter = ('file_type', 'extraction_status', 'uploaded_at')
    search_fields = ('title', 'original_filename', 'user__username', 'user__email')
    readonly_fields = (
        'file_size',
        'file_type',
        'content_type',
        'page_count',
        'word_count',
        'uploaded_at',
        'updated_at',
    )
    ordering = ('-uploaded_at',)
