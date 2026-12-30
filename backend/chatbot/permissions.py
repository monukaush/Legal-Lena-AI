"""Ownership permissions for the Legal Lena AI Chatbot module."""

from rest_framework.permissions import BasePermission


class IsConversationOwner(BasePermission):
    """Allow access only to the authenticated user who owns the Conversation."""

    message = "You do not have permission to access another user's conversation."

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and obj.user_id == request.user.id
        )
