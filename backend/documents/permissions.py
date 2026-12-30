"""Ownership permissions for the Documents module."""

from rest_framework.permissions import BasePermission


class IsDocumentOwner(BasePermission):
    """Allow access only to the user who owns the target Document."""

    message = 'You do not have permission to access another user\'s document.'

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj) -> bool:
        return bool(request.user and request.user.is_authenticated and obj.user_id == request.user.id)
