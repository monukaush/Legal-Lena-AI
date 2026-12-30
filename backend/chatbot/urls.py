"""URL routes for the Legal Lena AI RAG Chatbot module."""

from django.urls import path

from .views import (
    ConversationDetailView,
    ConversationListCreateView,
    ConversationMessagesView,
)

app_name = 'chatbot'

urlpatterns = [
    path('conversations/', ConversationListCreateView.as_view(), name='conversation-list-create'),
    path('conversations/<int:pk>/', ConversationDetailView.as_view(), name='conversation-detail'),
    path(
        'conversations/<int:pk>/messages/',
        ConversationMessagesView.as_view(),
        name='conversation-messages',
    ),
]
