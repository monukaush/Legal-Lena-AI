"""Shared response formatting, exception handling, and email utilities."""

import logging

from django.conf import settings
from django.core.mail import send_mail
from rest_framework import status
from rest_framework.exceptions import Throttled
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger('accounts')


def success_response(
    message: str,
    data=None,
    http_status: int = status.HTTP_200_OK,
) -> Response:
    """Return a consistent JSON success envelope."""
    payload = {
        'success': True,
        'message': message,
    }
    if data is not None:
        payload['data'] = data
    return Response(payload, status=http_status)


def error_response(
    message: str,
    errors=None,
    http_status: int = status.HTTP_400_BAD_REQUEST,
) -> Response:
    """Return a consistent JSON error envelope."""
    payload = {
        'success': False,
        'message': message,
    }
    if errors is not None:
        payload['errors'] = errors
    return Response(payload, status=http_status)


def _extract_error_message(detail) -> str:
    """Extract a readable summary message from DRF exception data."""
    if isinstance(detail, dict):
        if 'detail' in detail:
            return str(detail['detail'])
        return 'Validation failed'
    if isinstance(detail, list) and detail:
        return str(detail[0])
    return str(detail)


def custom_exception_handler(exc, context):
    """Wrap DRF error responses in the standardized Legal Lena AI JSON envelope."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    raw_data = response.data
    if isinstance(raw_data, dict):
        if 'success' in raw_data and 'message' in raw_data:
            return response

        if 'detail' in raw_data and len(raw_data) == 1:
            message = str(raw_data['detail'])
            errors = {'detail': [message]}
        else:
            message = _extract_error_message(raw_data)
            errors = raw_data
    elif isinstance(raw_data, list):
        message = _extract_error_message(raw_data)
        errors = {'non_field_errors': [str(item) for item in raw_data]}
    else:
        message = str(raw_data)
        errors = {'detail': [message]}

    if isinstance(exc, Throttled):
        message = 'Too many requests. Please try again later.'
        errors = {'detail': [f'Request was throttled. Expected available in {int(exc.wait or 0)} seconds.']}

    response.data = {
        'success': False,
        'message': message,
        'errors': errors,
    }
    return response


def build_frontend_url(path: str) -> str:
    """Build a frontend URL from FRONTEND_URL setting."""
    base_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173').rstrip('/')
    return f'{base_url}/{path.lstrip("/")}'


def send_verification_email(user, uid: str, raw_token: str) -> None:
    """Send an account email verification message (console backend in local dev).

    Never logs raw tokens.
    """
    verify_url = build_frontend_url(f'verify-email?uid={uid}&token={raw_token}')
    subject = 'Verify your Legal Lena AI email address'
    display_name = user.first_name or user.username
    message = (
        f'Hello {display_name},\n\n'
        f'Welcome to Legal Lena AI — Smart Legal Document Analyzer.\n\n'
        f'Please verify your email address using the link below:\n'
        f'{verify_url}\n\n'
        f'Alternatively, submit these verification parameters to the API:\n'
        f'UID: {uid}\n'
        f'Token: {raw_token}\n\n'
        f'This verification link will expire in 24 hours.\n'
        f'If you did not create this account, you can safely ignore this email.\n'
    )
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    logger.info('Verification email dispatched for user_id=%s', user.pk)


def send_password_reset_email(user, uid: str, raw_token: str) -> None:
    """Send a password reset message (console backend in local dev).

    Never logs raw tokens.
    """
    reset_url = build_frontend_url(f'reset-password?uid={uid}&token={raw_token}')
    subject = 'Reset your Legal Lena AI password'
    display_name = user.first_name or user.username
    message = (
        f'Hello {display_name},\n\n'
        f'We received a request to reset the password for your Legal Lena AI account.\n\n'
        f'Use the link below to set a new password:\n'
        f'{reset_url}\n\n'
        f'Alternatively, submit these reset parameters to the API:\n'
        f'UID: {uid}\n'
        f'Token: {raw_token}\n\n'
        f'This link will expire in 1 hour.\n'
        f'If you did not request a password reset, please ignore this email.\n'
    )
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    logger.info('Password reset email dispatched for user_id=%s', user.pk)
