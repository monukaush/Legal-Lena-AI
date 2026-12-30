"""Custom permission classes for the Accounts module."""

from rest_framework.permissions import BasePermission


class IsProfileOwner(BasePermission):
    """Allow access only when the authenticated user owns the target UserProfile or User."""

    message = 'You do not have permission to access another user\'s profile.'

    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj) -> bool:
        if not request.user or not request.user.is_authenticated:
            return False

        # Support either UserProfile instances or User instances.
        if hasattr(obj, 'user_id'):
            return obj.user_id == request.user.id
        return obj.pk == request.user.id
