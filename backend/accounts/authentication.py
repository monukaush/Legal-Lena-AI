"""Custom JWT authentication that enforces token_version revocation."""

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken


class VersionedJWTAuthentication(JWTAuthentication):
    """Extend SimpleJWT to reject access tokens invalidated by password changes/resets."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)

        token_version = validated_token.get('token_version')
        if token_version is not None:
            try:
                profile = user.profile
            except AttributeError:
                return user
            except Exception as exc:  # pragma: no cover - defensive fallback
                raise InvalidToken('Token could not be validated against user profile.') from exc

            if profile.token_version != token_version:
                raise AuthenticationFailed(
                    'Token is no longer valid. Please log in again.',
                    code='token_revoked',
                )

        return user
