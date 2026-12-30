"""Endpoint-scoped rate limiters for sensitive authentication actions."""

from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class RegisterThrottle(AnonRateThrottle):
    scope = 'auth_register'


class LoginThrottle(AnonRateThrottle):
    scope = 'auth_login'


class TokenRefreshThrottle(AnonRateThrottle):
    scope = 'auth_token_refresh'


class PasswordResetThrottle(AnonRateThrottle):
    scope = 'auth_password_reset'


class EmailVerificationThrottle(AnonRateThrottle):
    scope = 'auth_email_verification'


class ChangePasswordThrottle(UserRateThrottle):
    scope = 'auth_change_password'
