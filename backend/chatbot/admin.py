"""Django admin configuration for the Legal Lena AI Chatbot module."""

from django.contrib import admin

from .models import ChatMessage, Conversation, DocumentChunk


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'user', 'document', 'created_at', 'updated_at')
    list_filter = ('created_at', 'updated_at')
    search_fields = ('title', 'user__email', 'document__title')
    raw_id_fields = ('user', 'document')


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ('id', 'conversation', 'role', 'short_content', 'created_at')
    list_filter = ('role', 'created_at')
    search_fields = ('content', 'conversation__title')
    raw_id_fields = ('conversation',)

    def short_content(self, obj):
        return (obj.content or '')[:80]

    short_content.short_description = 'Content'


@admin.register(DocumentChunk)
class DocumentChunkAdmin(admin.ModelAdmin):
    list_display = ('id', 'document', 'chunk_index', 'page_number', 'embedding_model', 'created_at')
    list_filter = ('embedding_model', 'created_at')
    search_fields = ('document__title', 'chunk_text')
    raw_id_fields = ('document',)
