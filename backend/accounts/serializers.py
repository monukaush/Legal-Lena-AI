"""Serializers for Legal Lena AI Accounts API endpoints."""

from urllib.parse import urlparse

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .models import UserProfile, phone_number_validator
from .tokens import decode_uid, password_reset_token_generator

User = get_user_model()
username_validator = UnicodeUsernameValidator()


def _validate_strong_password(password: str, user=None) -> str:
    """Validate password strength using Django's configured AUTH_PASSWORD_VALIDATORS."""
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return password


def _validate_http_url_domain(value: str, expected_domain: str | None = None, label: str = 'URL') -> str:
    """Ensure URL is empty or a valid http/https URL (optionally matching a domain)."""
    cleaned = (value or '').strip()
    if not cleaned:
        return ''

    parsed = urlparse(cleaned)
    if parsed.scheme not in ('http', 'https') or not parsed.netloc:
        raise serializers.ValidationError(f'Enter a valid {label} starting with http:// or https://.')

    if expected_domain:
        hostname = (parsed.hostname or '').lower()
        if hostname != expected_domain and not hostname.endswith(f'.{expected_domain}'):
            raise serializers.ValidationError(f'{label} must point to {expected_domain}.')

    return cleaned


class BasicUserSerializer(serializers.ModelSerializer):
    """Lightweight public user representation returned after login/registration."""

    email_verified = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'email_verified',
            'date_joined',
        ]
        read_only_fields = fields

    def get_email_verified(self, obj) -> bool:
        try:
            return obj.profile.email_verified
        except UserProfile.DoesNotExist:
            return False


class RegisterSerializer(serializers.Serializer):
    """Validate and register a new user account."""

    username = serializers.CharField(max_length=150, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    confirm_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        try:
            username_validator(cleaned)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))

        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError('This username is already taken.')
        return cleaned

    def validate_email(self, value: str) -> str:
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError('This email is already registered.')
        return cleaned

    def validate(self, attrs):
        password = attrs.get('password', '')
        confirm_password = attrs.get('confirm_password', '')

        if password != confirm_password:
            raise serializers.ValidationError({'confirm_password': ['Passwords do not match.']})

        temp_user = User(
            username=attrs.get('username', ''),
            email=attrs.get('email', ''),
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
        )
        try:
            validate_password(password, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})

        return attrs

    def create(self, validated_data):
        validated_data.pop('confirm_password')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
            first_name=validated_data.get('first_name', '').strip(),
            last_name=validated_data.get('last_name', '').strip(),
        )
        # Signal creates UserProfile via get_or_create; guarantee existence defensively.
        UserProfile.objects.get_or_create(user=user)
        return user


class LoginSerializer(serializers.Serializer):
    """Authenticate a user via email (case-insensitive) and password."""

    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate(self, attrs):
        email = attrs.get('email', '').strip().lower()
        password = attrs.get('password', '')

        if not email or not password:
            raise serializers.ValidationError('Both email and password are required.')

        user = User.objects.filter(email__iexact=email).order_by('id').first()
        if user is None:
            # Mitigate timing-based email enumeration.
            User().set_password(password)
            raise AuthenticationFailed('Invalid email or password.', code='invalid_credentials')

        if not user.check_password(password):
            raise AuthenticationFailed('Invalid email or password.', code='invalid_credentials')

        # Only reveal inactive state after password verification succeeds.
        if not user.is_active:
            raise PermissionDenied(
                'Your account is inactive. Please contact support.',
                code='account_inactive',
            )

        request = self.context.get('request')
        authenticated_user = authenticate(request=request, email=email, password=password)
        if authenticated_user is None:
            raise AuthenticationFailed('Invalid email or password.', code='invalid_credentials')

        update_last_login(None, authenticated_user)
        attrs['user'] = authenticated_user
        return attrs


class VersionedTokenRefreshSerializer(TokenRefreshSerializer):
    """Refresh JWT tokens while enforcing token_version revocation checks."""

    def validate(self, attrs):
        try:
            incoming_refresh = RefreshToken(attrs['refresh'])
        except TokenError as exc:
            raise InvalidToken(exc.args[0]) from exc

        user_id = incoming_refresh.get('user_id')
        token_version = incoming_refresh.get('token_version')
        user = User.objects.select_related('profile').filter(pk=user_id).first()

        if user is None or not user.is_active:
            raise AuthenticationFailed('User account is invalid or inactive.', code='user_inactive')

        profile, _ = UserProfile.objects.get_or_create(user=user)
        if token_version is not None and token_version != profile.token_version:
            raise AuthenticationFailed(
                'Refresh token is no longer valid. Please log in again.',
                code='token_revoked',
            )

        data = super().validate(attrs)

        # Ensure rotated tokens retain the current token_version claim.
        if 'access' in data:
            data['token_version_checked'] = True  # popped by view before response
        return data


class LogoutSerializer(serializers.Serializer):
    """Validate a refresh token belonging to the authenticated user for blacklisting."""

    refresh = serializers.CharField(required=True, allow_blank=False)

    def validate(self, attrs):
        raw_refresh = attrs['refresh'].strip()
        request = self.context.get('request')

        try:
            token = RefreshToken(raw_refresh)
        except TokenError as exc:
            raise serializers.ValidationError({'refresh': ['Invalid or expired refresh token.']}) from exc

        token_user_id = token.get('user_id')
        if request and request.user and str(token_user_id) != str(request.user.pk):
            raise PermissionDenied('You can only log out using your own refresh token.')

        attrs['token'] = token
        return attrs


class UserProfileSerializer(serializers.ModelSerializer):
    """Read-only combined representation of User and UserProfile."""

    id = serializers.IntegerField(source='user.id', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    date_joined = serializers.DateTimeField(source='user.date_joined', read_only=True)
    last_login = serializers.DateTimeField(source='user.last_login', read_only=True)

    class Meta:
        model = UserProfile
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'phone_number',
            'location',
            'preferred_role',
            'experience',
            'skills',
            'github_url',
            'linkedin_url',
            'portfolio_url',
            'email_verified',
            'email_verified_at',
            'date_joined',
            'last_login',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields


class SkillsField(serializers.Field):
    """Accept skills as either a comma-separated string or a list of strings."""

    def to_representation(self, value):
        return value or ''

    def to_internal_value(self, data):
        if data is None:
            return ''
        if isinstance(data, list):
            items = []
            for item in data:
                if not isinstance(item, str):
                    raise serializers.ValidationError('Each skill must be a string.')
                cleaned = item.strip()
                if cleaned:
                    items.append(cleaned)
            result = ', '.join(items)
        elif isinstance(data, str):
            result = ', '.join(part.strip() for part in data.split(',') if part.strip())
        else:
            raise serializers.ValidationError('Skills must be a string or a list of strings.')

        if len(result) > 2000:
            raise serializers.ValidationError('Skills cannot exceed 2000 characters.')
        return result


class UserProfileUpdateSerializer(serializers.ModelSerializer):
    """Update serializer allowing users to modify only their own permitted profile fields."""

    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    location = serializers.CharField(max_length=150, required=False, allow_blank=True)
    preferred_role = serializers.CharField(max_length=150, required=False, allow_blank=True)
    experience = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    skills = SkillsField(required=False, allow_null=True)
    github_url = serializers.CharField(max_length=300, required=False, allow_blank=True)
    linkedin_url = serializers.CharField(max_length=300, required=False, allow_blank=True)
    portfolio_url = serializers.CharField(max_length=300, required=False, allow_blank=True)

    class Meta:
        model = UserProfile
        fields = [
            'first_name',
            'last_name',
            'phone_number',
            'location',
            'preferred_role',
            'experience',
            'skills',
            'github_url',
            'linkedin_url',
            'portfolio_url',
        ]

    def validate_phone_number(self, value: str) -> str:
        cleaned = (value or '').strip()
        if not cleaned:
            return ''
        try:
            phone_number_validator(cleaned)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        digits = [ch for ch in cleaned if ch.isdigit()]
        if len(digits) < 7:
            raise serializers.ValidationError('Phone number must contain at least 7 digits.')
        return cleaned

    def validate_github_url(self, value: str) -> str:
        return _validate_http_url_domain(value, expected_domain='github.com', label='GitHub URL')

    def validate_linkedin_url(self, value: str) -> str:
        return _validate_http_url_domain(value, expected_domain='linkedin.com', label='LinkedIn URL')

    def validate_portfolio_url(self, value: str) -> str:
        return _validate_http_url_domain(value, expected_domain=None, label='Portfolio URL')

    def update(self, instance: UserProfile, validated_data):
        user = instance.user
        user_fields_to_update = []

        for field in ('first_name', 'last_name'):
            if field in validated_data:
                setattr(user, field, validated_data.pop(field).strip())
                user_fields_to_update.append(field)

        if user_fields_to_update:
            user.save(update_fields=user_fields_to_update)

        for field, value in validated_data.items():
            if isinstance(value, str):
                value = value.strip()
            setattr(instance, field, value)

        instance.save()
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    """Validate an authenticated user's password change request."""

    old_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    confirm_password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_old_password(self, value: str) -> str:
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value

    def validate(self, attrs):
        old_password = attrs.get('old_password', '')
        new_password = attrs.get('new_password', '')
        confirm_password = attrs.get('confirm_password', '')
        user = self.context['request'].user

        if new_password != confirm_password:
            raise serializers.ValidationError({'confirm_password': ['Passwords do not match.']})

        if old_password and new_password == old_password:
            raise serializers.ValidationError(
                {'new_password': ['New password must be different from your current password.']}
            )

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})

        return attrs


class ForgotPasswordSerializer(serializers.Serializer):
    """Validate an email address for password reset initiation."""

    email = serializers.EmailField(max_length=254)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class ResetPasswordSerializer(serializers.Serializer):
    """Validate UID, reset token, and new password for password reset completion."""

    uid = serializers.CharField(required=True, allow_blank=False)
    token = serializers.CharField(required=True, allow_blank=False)
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    confirm_password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate(self, attrs):
        uid = attrs.get('uid', '').strip()
        token = attrs.get('token', '').strip()
        new_password = attrs.get('new_password', '')
        confirm_password = attrs.get('confirm_password', '')

        if new_password != confirm_password:
            raise serializers.ValidationError({'confirm_password': ['Passwords do not match.']})

        user_id = decode_uid(uid)
        user = User.objects.select_related('profile').filter(pk=user_id, is_active=True).first() if user_id else None

        if user is None or not password_reset_token_generator.check_token(user, token):
            raise serializers.ValidationError({'token': ['Invalid or expired password reset token.']})

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})

        attrs['user'] = user
        return attrs


class VerifyEmailSerializer(serializers.Serializer):
    """Validate an email verification token (and optional UID)."""

    uid = serializers.CharField(required=False, allow_blank=True, default='')
    token = serializers.CharField(required=True, allow_blank=False)


class ResendVerificationSerializer(serializers.Serializer):
    """Validate email input when requesting a new verification link."""

    email = serializers.EmailField(max_length=254, required=False, allow_blank=False)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()
