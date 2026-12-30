"""Rate limiting throttles for the Legal Lena AI Chatbot module."""

from rest_framework.throttling import UserRateThrottle


class ChatbotMessageThrottle(UserRateThrottle):
    """Limit how frequently an authenticated user can send RAG chat messages."""

    scope = 'chatbot_message'
