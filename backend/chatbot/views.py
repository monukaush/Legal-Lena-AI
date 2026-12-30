"""API views for the Legal Lena AI RAG Chatbot module."""

import logging

from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from accounts.utils import error_response, success_response
from analysis.services import AIProviderError
from documents.models import Document

from .models import Conversation
from .permissions import IsConversationOwner
from .serializers import (
    ChatMessageSerializer,
    ConversationDetailSerializer,
    ConversationListSerializer,
    CreateConversationSerializer,
    SendMessageSerializer,
)
from .services import (
    ChatbotValidationError,
    run_rag_chat_turn,
    validate_document_for_chat,
)
from .throttles import ChatbotMessageThrottle

logger = logging.getLogger('chatbot')


class ConversationListCreateView(APIView):
    """List the authenticated user's conversations or create a new one for an owned document."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = (
            Conversation.objects.filter(user=request.user)
            .select_related('document')
            .annotate(message_count=Count('messages'))
            .order_by('-updated_at')
        )

        document_id = (request.query_params.get('document_id') or '').strip()
        if document_id.isdigit():
            queryset = queryset.filter(document_id=int(document_id))

        serializer = ConversationListSerializer(queryset, many=True)
        return success_response(
            message='Conversations retrieved successfully.',
            data=serializer.data,
            http_status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = CreateConversationSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        document_id = serializer.validated_data['document_id']
        document = get_object_or_404(Document, pk=document_id)

        if document.user_id != request.user.id:
            return error_response(
                message="You do not have permission to start a conversation for another user's document.",
                errors={'document_id': ["You do not have permission to access another user's document."]},
                http_status=status.HTTP_403_FORBIDDEN,
            )

        try:
            validate_document_for_chat(document)
        except ChatbotValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=exc.http_status,
            )

        raw_title = (serializer.validated_data.get('title') or '').strip()
        title = raw_title or 'New Conversation'

        conversation = Conversation.objects.create(
            user=request.user,
            document=document,
            title=title,
        )
        conversation = (
            Conversation.objects.select_related('document')
            .prefetch_related('messages')
            .get(pk=conversation.pk)
        )
        logger.info(
            'Conversation created conversation_id=%s document_id=%s user_id=%s',
            conversation.pk,
            document.pk,
            request.user.pk,
        )
        return success_response(
            message='Conversation created successfully.',
            data=ConversationDetailSerializer(conversation).data,
            http_status=status.HTTP_201_CREATED,
        )


class ConversationDetailView(APIView):
    """Retrieve or delete a single Conversation (strictly owner-only)."""

    permission_classes = [IsAuthenticated, IsConversationOwner]

    def _get_conversation(self, request, pk: int) -> Conversation:
        conversation = get_object_or_404(
            Conversation.objects.select_related('document').prefetch_related('messages'),
            pk=pk,
        )
        self.check_object_permissions(request, conversation)
        return conversation

    def get(self, request, pk: int):
        conversation = self._get_conversation(request, pk)
        return success_response(
            message='Conversation retrieved successfully.',
            data=ConversationDetailSerializer(conversation).data,
            http_status=status.HTTP_200_OK,
        )

    def delete(self, request, pk: int):
        conversation = self._get_conversation(request, pk)
        conv_id = conversation.pk
        conversation.delete()
        logger.info('Conversation deleted conversation_id=%s user_id=%s', conv_id, request.user.pk)
        return success_response(
            message='Conversation deleted successfully.',
            data={'id': conv_id},
            http_status=status.HTTP_200_OK,
        )


class ConversationMessagesView(APIView):
    """Send a user question inside a Conversation and receive a grounded RAG AI answer."""

    permission_classes = [IsAuthenticated, IsConversationOwner]
    throttle_classes = [ChatbotMessageThrottle]

    def post(self, request, pk: int):
        conversation = get_object_or_404(
            Conversation.objects.select_related('document'),
            pk=pk,
        )
        self.check_object_permissions(request, conversation)

        serializer = SendMessageSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        question = serializer.validated_data['message']

        try:
            result = run_rag_chat_turn(conversation, question)
        except ChatbotValidationError as exc:
            return error_response(
                message=exc.message,
                errors={exc.field: [exc.message]},
                http_status=exc.http_status,
            )
        except AIProviderError as exc:
            return error_response(
                message=exc.message,
                errors={'detail': [exc.message], 'code': [exc.code]},
                http_status=exc.http_status,
            )

        return success_response(
            message='Response generated successfully.',
            data={
                'conversation_id': result['conversation_id'],
                'conversation_title': result['conversation_title'],
                'answer': result['answer'],
                'sources': result['sources'],
                'sufficient_evidence': result['sufficient_evidence'],
                'retrieval_mode': result['retrieval_mode'],
                'disclaimer': result['disclaimer'],
                'user_message': ChatMessageSerializer(result['user_message']).data,
                'assistant_message': ChatMessageSerializer(result['assistant_message']).data,
            },
            http_status=status.HTTP_201_CREATED,
        )
