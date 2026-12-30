"""Serializers for the Legal Lena AI RAG Chatbot module."""

from rest_framework import serializers

from .models import ChatMessage, Conversation


class CreateConversationSerializer(serializers.Serializer):
    document_id = serializers.IntegerField(min_value=1)
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')


class SendMessageSerializer(serializers.Serializer):
    message = serializers.CharField(
        min_length=1,
        max_length=2000,
        trim_whitespace=True,
        error_messages={
            'blank': 'Please enter a question.',
            'required': 'Please enter a question.',
            'max_length': 'Question cannot exceed 2000 characters.',
        },
    )


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ['id', 'conversation', 'role', 'content', 'sources', 'created_at']
        read_only_fields = fields


class ConversationListSerializer(serializers.ModelSerializer):
    document_id = serializers.IntegerField(source='document.id', read_only=True)
    document_name = serializers.SerializerMethodField()
    document_type = serializers.CharField(source='document.file_type', read_only=True)
    message_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Conversation
        fields = [
            'id',
            'document_id',
            'document_name',
            'document_type',
            'title',
            'message_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_document_name(self, obj) -> str:
        return obj.document.original_filename or obj.document.title


class ConversationDetailSerializer(serializers.ModelSerializer):
    document_id = serializers.IntegerField(source='document.id', read_only=True)
    document_name = serializers.SerializerMethodField()
    document_type = serializers.CharField(source='document.file_type', read_only=True)
    page_count = serializers.IntegerField(source='document.page_count', read_only=True)
    extraction_status = serializers.CharField(source='document.extraction_status', read_only=True)
    messages = ChatMessageSerializer(many=True, read_only=True)

    class Meta:
        model = Conversation
        fields = [
            'id',
            'document_id',
            'document_name',
            'document_type',
            'page_count',
            'extraction_status',
            'title',
            'messages',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields

    def get_document_name(self, obj) -> str:
        return obj.document.original_filename or obj.document.title
