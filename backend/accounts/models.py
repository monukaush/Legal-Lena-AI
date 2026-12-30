"""Database models for the Legal Lena AI Accounts module."""

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


phone_number_validator = RegexValidator(
    regex=r'^\+?[0-9\s\-()]{7,20}$',
    message='Enter a valid phone number (7–20 characters; digits, spaces, hyphens, parentheses, optional leading +).',
)


class UserProfile(models.Model):
    """Extended profile data linked one-to-one with Django's built-in User."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    phone_number = models.CharField(
        max_length=20,
        blank=True,
        default='',
        validators=[phone_number_validator],
    )
    location = models.CharField(max_length=150, blank=True, default='')
    preferred_role = models.CharField(max_length=150, blank=True, default='')
    experience = models.TextField(blank=True, default='', max_length=2000)
    skills = models.TextField(blank=True, default='', max_length=2000)
    github_url = models.URLField(max_length=300, blank=True, default='')
    linkedin_url = models.URLField(max_length=300, blank=True, default='')
    portfolio_url = models.URLField(max_length=300, blank=True, default='')
    email_verified = models.BooleanField(default=False, db_index=True)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    token_version = models.PositiveIntegerField(
        default=1,
        help_text='Incremented on password change/reset to immediately invalidate existing JWT access tokens.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(
                condition=Q(token_version__gte=1),
                name='accounts_userprofile_token_version_gte_1',
            ),
        ]

    def __str__(self) -> str:
        return f'Profile({self.user.username})'

    def mark_email_verified(self) -> None:
        """Mark the user's email address as verified."""
        self.email_verified = True
        self.email_verified_at = timezone.now()
        self.save(update_fields=['email_verified', 'email_verified_at', 'updated_at'])

    def bump_token_version(self) -> int:
        """Increment token_version atomically to invalidate previously issued JWTs."""
        UserProfile.objects.filter(pk=self.pk).update(
            token_version=models.F('token_version') + 1,
            updated_at=timezone.now(),
        )
        self.refresh_from_db(fields=['token_version', 'updated_at'])
        return self.token_version


class EmailVerificationToken(models.Model):
    """Single-use, expiring email verification token (stores only SHA-256 hash)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='email_verification_tokens',
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Email Verification Token'
        verbose_name_plural = 'Email Verification Tokens'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['user', 'used_at', 'expires_at'], name='acct_emailtok_usr_valid_idx'),
        ]

    def __str__(self) -> str:
        status = 'used' if self.is_used else ('expired' if self.is_expired else 'active')
        return f'EmailVerificationToken(user={self.user.username}, status={status})'

    @property
    def is_used(self) -> bool:
        return self.used_at is not None

    @property
    def is_expired(self) -> bool:
        return timezone.now() >= self.expires_at

    @property
    def is_valid(self) -> bool:
        return not self.is_used and not self.is_expired
