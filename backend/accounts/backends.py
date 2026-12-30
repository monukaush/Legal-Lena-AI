"""Custom authentication backend enabling case-insensitive email login."""

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend

User = get_user_model()


class EmailBackend(ModelBackend):
    """Authenticate a user by email address (case-insensitive) and password.

    Registered alongside Django's default ``ModelBackend`` so username-based
    authentication (e.g., Django Admin) continues to work unchanged.
    """

    def authenticate(self, request, username=None, password=None, email=None, **kwargs):
        lookup_email = (email or '').strip()
        if not lookup_email and username and '@' in username:
            lookup_email = username.strip()

        if not lookup_email or password is None:
            return None

        user = User.objects.filter(email__iexact=lookup_email).order_by('id').first()
        if user is None:
            # Run the default password hasher once to mitigate timing attacks.
            User().set_password(password)
            return None

        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
