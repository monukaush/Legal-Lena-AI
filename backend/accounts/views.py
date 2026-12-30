"""API views for the Legal Lena AI Accounts module."""

import logging

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenRefreshView

from .models import UserProfile
from .permissions import IsProfileOwner
from .serializers import (
    BasicUserSerializer,
    ChangePasswordSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    ResetPasswordSerializer,
    UserProfileSerializer,
    UserProfileUpdateSerializer,
    VerifyEmailSerializer,
    VersionedTokenRefreshSerializer,
)
from .throttles import (
    ChangePasswordThrottle,
    EmailVerificationThrottle,
    LoginThrottle,
    PasswordResetThrottle,
    RegisterThrottle,
    TokenRefreshThrottle,
)
from .tokens import (
    create_email_verification_token,
    encode_uid,
    get_tokens_for_user,
    invalidate_user_sessions,
    password_reset_token_generator,
    verify_email_token,
)
from .utils import (
    error_response,
    send_password_reset_email,
    send_verification_email,
    success_response,
)

User = get_user_model()
logger = logging.getLogger('accounts')


class RegisterView(APIView):
    """Register a new user account and send an email verification link."""

    permission_classes = [AllowAny]
    throttle_classes = [RegisterThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.save()

        # Issue and dispatch an email verification token without blocking registration on mail failure.
        email_dispatched = True
        try:
            uid = encode_uid(user)
            raw_token = create_email_verification_token(user)
            send_verification_email(user, uid, raw_token)
        except Exception:  # pragma: no cover - defensive runtime guard
            email_dispatched = False
            logger.exception('Failed to send initial verification email for user_id=%s', user.pk)

        data = BasicUserSerializer(user).data
        message = (
            'Account created successfully. Please check your email to verify your account.'
            if email_dispatched
            else 'Account created successfully. Verification email could not be sent right now; please resend later.'
        )
        return success_response(
            message=message,
            data=data,
            http_status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate a user by email and password and issue JWT tokens."""

    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']
        tokens = get_tokens_for_user(user)
        user_data = BasicUserSerializer(user).data

        logger.info('User logged in user_id=%s', user.pk)
        return success_response(
            message='Login successful',
            data={
                'tokens': tokens,
                'user': user_data,
            },
            http_status=status.HTTP_200_OK,
        )


class CustomTokenRefreshView(TokenRefreshView):
    """Refresh an access token (with rotation and token_version enforcement)."""

    permission_classes = [AllowAny]
    throttle_classes = [TokenRefreshThrottle]
    serializer_class = VersionedTokenRefreshSerializer

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = dict(serializer.validated_data)
        data.pop('token_version_checked', None)

        return success_response(
            message='Token refreshed successfully',
            data=data,
            http_status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """Logout by blacklisting the authenticated user's refresh token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        token = serializer.validated_data['token']
        try:
            token.blacklist()
        except AttributeError:  # pragma: no cover - token_blacklist must be installed
            return error_response(
                message='Token blacklisting is not configured on the server.',
                http_status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        except TokenError:
            return error_response(
                message='Refresh token is invalid or has already been blacklisted.',
                errors={'refresh': ['Token is invalid or already blacklisted.']},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        logger.info('User logged out user_id=%s', request.user.pk)
        return success_response(
            message='Logged out successfully',
            http_status=status.HTTP_200_OK,
        )


class ProfileView(APIView):
    """Retrieve the authenticated user's own profile."""

    permission_classes = [IsAuthenticated, IsProfileOwner]

    def get(self, request):
        profile, _ = UserProfile.objects.select_related('user').get_or_create(user=request.user)
        self.check_object_permissions(request, profile)
        return success_response(
            message='Profile retrieved successfully',
            data=UserProfileSerializer(profile).data,
            http_status=status.HTTP_200_OK,
        )


class ProfileUpdateView(APIView):
    """Update the authenticated user's own profile (PUT or PATCH)."""

    permission_classes = [IsAuthenticated, IsProfileOwner]

    def _update_profile(self, request, partial: bool):
        profile, _ = UserProfile.objects.select_related('user').get_or_create(user=request.user)
        self.check_object_permissions(request, profile)

        serializer = UserProfileUpdateSerializer(profile, data=request.data, partial=partial)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        updated_profile = serializer.save()
        return success_response(
            message='Profile updated successfully',
            data=UserProfileSerializer(updated_profile).data,
            http_status=status.HTTP_200_OK,
        )

    def put(self, request):
        return self._update_profile(request, partial=False)

    def patch(self, request):
        return self._update_profile(request, partial=True)


class ProfileDetailView(APIView):
    """Retrieve or update a profile by user_id (strictly owner-only; 403 for others)."""

    permission_classes = [IsAuthenticated, IsProfileOwner]

    def _get_profile(self, request, user_id: int) -> UserProfile:
        target_user = get_object_or_404(User, pk=user_id)
        profile, _ = UserProfile.objects.select_related('user').get_or_create(user=target_user)
        self.check_object_permissions(request, profile)
        return profile

    def get(self, request, user_id: int):
        profile = self._get_profile(request, user_id)
        return success_response(
            message='Profile retrieved successfully',
            data=UserProfileSerializer(profile).data,
            http_status=status.HTTP_200_OK,
        )

    def put(self, request, user_id: int):
        profile = self._get_profile(request, user_id)
        serializer = UserProfileUpdateSerializer(profile, data=request.data, partial=False)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )
        updated_profile = serializer.save()
        return success_response(
            message='Profile updated successfully',
            data=UserProfileSerializer(updated_profile).data,
            http_status=status.HTTP_200_OK,
        )

    def patch(self, request, user_id: int):
        profile = self._get_profile(request, user_id)
        serializer = UserProfileUpdateSerializer(profile, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )
        updated_profile = serializer.save()
        return success_response(
            message='Profile updated successfully',
            data=UserProfileSerializer(updated_profile).data,
            http_status=status.HTTP_200_OK,
        )


class ChangePasswordView(APIView):
    """Change the authenticated user's password and invalidate all existing tokens."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [ChangePasswordThrottle]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])

        invalidate_user_sessions(user)
        logger.info('Password changed and sessions invalidated for user_id=%s', user.pk)

        return success_response(
            message='Password changed successfully. Please log in again with your new password.',
            http_status=status.HTTP_200_OK,
        )


class ForgotPasswordView(APIView):
    """Initiate a password reset without revealing whether the email exists."""

    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data['email']
        user = User.objects.filter(email__iexact=email, is_active=True).order_by('id').first()

        if user is not None:
            uid = encode_uid(user)
            token = password_reset_token_generator.make_token(user)
            try:
                send_password_reset_email(user, uid, token)
            except Exception:  # pragma: no cover - defensive runtime guard
                logger.exception('Failed to dispatch password reset email for user_id=%s', user.pk)

        return success_response(
            message='If an account with that email exists, a password reset link has been sent.',
            http_status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    """Reset a user's password using a valid UID and Django reset token."""

    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data['user']
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])

        invalidate_user_sessions(user)
        logger.info('Password reset completed for user_id=%s', user.pk)

        return success_response(
            message='Password has been reset successfully. You can now log in with your new password.',
            http_status=status.HTTP_200_OK,
        )


class VerifyEmailView(APIView):
    """Verify a user's email address with a single-use expiring token."""

    permission_classes = [AllowAny]
    throttle_classes = [EmailVerificationThrottle]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        uid = serializer.validated_data.get('uid', '').strip() or None
        raw_token = serializer.validated_data['token'].strip()

        user, error_message = verify_email_token(raw_token=raw_token, uidb64=uid)
        if error_message:
            return error_response(
                message=error_message,
                errors={'token': [error_message]},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        logger.info('Email verified for user_id=%s', user.pk)
        return success_response(
            message='Email verified successfully.',
            data={'email': user.email, 'email_verified': True},
            http_status=status.HTTP_200_OK,
        )


class ResendVerificationView(APIView):
    """Resend an email verification link without leaking account existence."""

    permission_classes = [AllowAny]
    throttle_classes = [EmailVerificationThrottle]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                errors=serializer.errors,
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data.get('email')
        if not email and request.user and request.user.is_authenticated:
            email = (request.user.email or '').strip().lower()

        if not email:
            return error_response(
                message='Validation failed',
                errors={'email': ['Email address is required.']},
                http_status=status.HTTP_400_BAD_REQUEST,
            )

        user = (
            User.objects.select_related('profile')
            .filter(email__iexact=email, is_active=True)
            .order_by('id')
            .first()
        )

        if user is not None:
            profile, _ = UserProfile.objects.get_or_create(user=user)
            if not profile.email_verified:
                uid = encode_uid(user)
                raw_token = create_email_verification_token(user)
                try:
                    send_verification_email(user, uid, raw_token)
                except Exception:  # pragma: no cover - defensive runtime guard
                    logger.exception('Failed to resend verification email for user_id=%s', user.pk)

        return success_response(
            message='If an unverified account with that email exists, a new verification email has been sent.',
            http_status=status.HTTP_200_OK,
        )
