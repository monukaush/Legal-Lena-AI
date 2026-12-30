"""Database models for the Legal Lena AI RAG Chatbot module."""

from django.conf import settings
from django.db import models


class Conversation(models.Model):
    """A persistent chat session scoped to an authenticated user and a single document."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='chat_conversations',
    )
    document = models.ForeignKey(
        'documents.Document',
        on_delete=models.CASCADE,
        related_name='chat_conversations',
    )
    title = models.CharField(max_length=255, default='New Conversation')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        verbose_name = 'Conversation'
        verbose_name_plural = 'Conversations'
        ordering = ['-updated_at']
        indexes = [
            models.Index(fields=['user', '-updated_at'], name='chat_conv_user_updated_idx'),
            models.Index(fields=['user', 'document'], name='chat_conv_user_doc_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.title} (user={self.user_id}, doc={self.document_id})'


class ChatMessage(models.Model):
    """A single user or assistant message belonging to a Conversation."""

    class Role(models.TextChoices):
        USER = 'user', 'User'
        ASSISTANT = 'assistant', 'Assistant'

    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    role = models.CharField(max_length=20, choices=Role.choices, db_index=True)
    content = models.TextField()
    sources = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = 'Chat Message'
        verbose_name_plural = 'Chat Messages'
        ordering = ['created_at', 'id']
        indexes = [
            models.Index(fields=['conversation', 'created_at'], name='chat_msg_conv_created_idx'),
        ]

    def __str__(self) -> str:
        return f'{self.role} (conv={self.conversation_id}, id={self.pk})'


class DocumentChunk(models.Model):
    """Extracted document chunk with preserved page number and Gemini semantic embedding.

    Note on vector storage:
    When PostgreSQL ``pgvector`` is not installed in the database environment,
    embeddings are stored as numeric float arrays in PostgreSQL ``JSONField`` and
    ranked via cosine similarity using NumPy.
    """

    document = models.ForeignKey(
        'documents.Document',
        on_delete=models.CASCADE,
        related_name='chunks',
    )
    chunk_text = models.TextField()
    page_number = models.PositiveIntegerField(null=True, blank=True, db_index=True)
    chunk_index = models.PositiveIntegerField()
    embedding = models.JSONField(default=list, blank=True)
    embedding_model = models.CharField(max_length=120, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Document Chunk'
        verbose_name_plural = 'Document Chunks'
        ordering = ['document_id', 'chunk_index']
        indexes = [
            models.Index(fields=['document', 'chunk_index'], name='chat_chunk_doc_idx'),
            models.Index(fields=['document', 'page_number'], name='chat_chunk_doc_page_idx'),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['document', 'chunk_index'],
                name='chatbot_documentchunk_doc_index_uniq',
            ),
        ]

    def __str__(self) -> str:
        page_label = f'p.{self.page_number}' if self.page_number is not None else 'p.?'
        return f'Doc {self.document_id} Chunk #{self.chunk_index} ({page_label})'
