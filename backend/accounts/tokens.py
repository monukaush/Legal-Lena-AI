"""Token generation, verification, and revocation utilities."""

import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .models import EmailVerificationToken, UserProfile


def get_tokens_for_user(user) -> dict:
    """Mint a SimpleJWT refresh/access token pair stamped with the user's token_version."""
    profile, _ = UserProfile.objects.get_or_create(user=user)
    refresh = RefreshToken.for_user(user)
    refresh['token_version'] = profile.token_version
    refresh.access_token['token_version'] = profile.token_version
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


def blacklist_all_user_tokens(user) -> int:
    """Blacklist every outstanding SimpleJWT refresh token for the given user.

    Returns the number of newly blacklisted tokens.
    """
    outstanding_tokens = OutstandingToken.objects.filter(user=user)
    blacklisted_count = 0
    for token in outstanding_tokens:
        _, created = BlacklistedToken.objects.get_or_create(token=token)
        if created:
            blacklisted_count += 1
    return blacklisted_count


def invalidate_user_sessions(user) -> None:
    """Invalidate all existing JWT access and refresh tokens for a user."""
    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.bump_token_version()
    blacklist_all_user_tokens(user)


def encode_uid(user) -> str:
    """Encode a user's primary key as URL-safe base64."""
    return urlsafe_base64_encode(force_bytes(user.pk))


def decode_uid(uidb64: str):
    """Decode a URL-safe base64 UID back to a primary key string, or None if invalid."""
    try:
        return force_str(urlsafe_base64_decode(uidb64))
    except (TypeError, ValueError, OverflowError):
        return None


class AccountPasswordResetTokenGenerator(PasswordResetTokenGenerator):
    """Django password reset token generator bound to password, email, and token_version."""

    def _make_hash_value(self, user, timestamp):
        email = (user.email or '').lower()
        try:
            token_version = user.profile.token_version
        except UserProfile.DoesNotExist:
            token_version = 1
        base = super()._make_hash_value(user, timestamp)
        return f'{base}:{email}:{user.is_active}:{token_version}'


password_reset_token_generator = AccountPasswordResetTokenGenerator()


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of a raw verification token."""
    return hashlib.sha256(raw_token.encode('utf-8')).hexdigest()


def create_email_verification_token(user) -> str:
    """Create a fresh single-use email verification token and return the raw token string.

    Any prior unused tokens for the user are invalidated immediately.
    """
    timeout_seconds = getattr(settings, 'EMAIL_VERIFICATION_TIMEOUT', 60 * 60 * 24)
    now = timezone.now()
    expires_at = now + timedelta(seconds=timeout_seconds)

    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)

    with transaction.atomic():
        EmailVerificationToken.objects.filter(
            user=user,
            used_at__isnull=True,
        ).update(used_at=now)

        EmailVerificationToken.objects.create(
            user=user,
            token_hash=token_hash,
            expires_at=expires_at,
        )

    return raw_token


def verify_email_token(raw_token: str, uidb64: str | None = None):
    """Validate and consume an email verification token atomically.

    Returns ``(user, error_message)``. When valid, ``user`` is returned and
    ``error_message`` is ``None``.
    """
    token_hash = hash_token(raw_token)

    with transaction.atomic():
        token_obj = (
            EmailVerificationToken.objects.select_for_update()
            .filter(token_hash=token_hash)
            .first()
        )

        if token_obj is None:
            return None, 'Invalid verification token.'

        if uidb64 is not None:
            decoded_uid = decode_uid(uidb64)
            if not decoded_uid or str(token_obj.user_id) != str(decoded_uid):
                return None, 'Invalid verification token.'

        if token_obj.is_used:
            return None, 'This verification token has already been used or superseded.'

        if token_obj.is_expired:
            return None, 'This verification token has expired. Please request a new one.'

        now = timezone.now()
        token_obj.used_at = now
        token_obj.save(update_fields=['used_at'])

        # Invalidate any other outstanding unused tokens for this user.
        EmailVerificationToken.objects.filter(
            user=token_obj.user,
            used_at__isnull=True,
        ).exclude(pk=token_obj.pk).update(used_at=now)

        profile, _ = UserProfile.objects.get_or_create(user=token_obj.user)
        profile.mark_email_verified()

        return token_obj.user, None
