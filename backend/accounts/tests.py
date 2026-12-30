"""Comprehensive automated tests for the Legal Lena AI Accounts module."""

import re
from datetime import timedelta
from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth import authenticate, get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .models import EmailVerificationToken, UserProfile
from .throttles import LoginThrottle
from .tokens import (
    create_email_verification_token,
    encode_uid,
    get_tokens_for_user,
    hash_token,
    password_reset_token_generator,
)

User = get_user_model()

TEST_STRONG_PASSWORD = 'StrongLegal!Pass2026'
TEST_NEW_PASSWORD = 'NewerSecure!Pass2027'


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'],
)
class AccountsAPITestCase(APITestCase):
    """End-to-end tests covering all Accounts Module features and security rules."""

    def setUp(self):
        cache.clear()
        mail.outbox.clear()

        self.register_url = reverse('accounts:register')
        self.login_url = reverse('accounts:login')
        self.refresh_url = reverse('accounts:token-refresh')
        self.logout_url = reverse('accounts:logout')
        self.profile_url = reverse('accounts:profile')
        self.profile_update_url = reverse('accounts:profile-update')
        self.change_password_url = reverse('accounts:change-password')
        self.forgot_password_url = reverse('accounts:forgot-password')
        self.reset_password_url = reverse('accounts:reset-password')
        self.verify_email_url = reverse('accounts:verify-email')
        self.resend_verification_url = reverse('accounts:resend-verification')

    def _create_user(self, username='alice', email='alice@example.com', password=TEST_STRONG_PASSWORD, **extra):
        return User.objects.create_user(
            username=username,
            email=email,
            password=password,
            **extra,
        )

    def _auth_client(self, user):
        tokens = get_tokens_for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return tokens

    # ------------------------------------------------------------------
    # Feature 1: User Registration
    # ------------------------------------------------------------------
    def test_register_success(self):
        payload = {
            'username': 'monu',
            'email': 'Monu@Example.com',
            'password': TEST_STRONG_PASSWORD,
            'confirm_password': TEST_STRONG_PASSWORD,
            'first_name': 'Monu',
            'last_name': 'Sharma',
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['data']['username'], 'monu')
        self.assertEqual(response.data['data']['email'], 'monu@example.com')
        self.assertNotIn('password', response.data['data'])
        self.assertNotIn('confirm_password', response.data['data'])

        user = User.objects.get(username='monu')
        self.assertTrue(user.check_password(TEST_STRONG_PASSWORD))
        self.assertNotEqual(user.password, TEST_STRONG_PASSWORD)
        self.assertTrue(UserProfile.objects.filter(user=user).exists())
        self.assertEqual(UserProfile.objects.filter(user=user).count(), 1)
        self.assertFalse(user.profile.email_verified)
        # Verification email dispatched
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('monu@example.com', mail.outbox[0].to)

    def test_register_duplicate_username(self):
        self._create_user(username='monu', email='monu1@example.com')
        payload = {
            'username': 'Monu',  # case-insensitive duplicate
            'email': 'monu2@example.com',
            'password': TEST_STRONG_PASSWORD,
            'confirm_password': TEST_STRONG_PASSWORD,
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('username', response.data['errors'])

    def test_register_duplicate_email_case_insensitive(self):
        self._create_user(username='alice', email='alice@example.com')
        payload = {
            'username': 'alice2',
            'email': 'ALICE@EXAMPLE.COM',
            'password': TEST_STRONG_PASSWORD,
            'confirm_password': TEST_STRONG_PASSWORD,
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('email', response.data['errors'])

    def test_register_invalid_email(self):
        payload = {
            'username': 'bob',
            'email': 'not-an-email',
            'password': TEST_STRONG_PASSWORD,
            'confirm_password': TEST_STRONG_PASSWORD,
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('email', response.data['errors'])

    def test_register_weak_password(self):
        payload = {
            'username': 'bob',
            'email': 'bob@example.com',
            'password': 'password',
            'confirm_password': 'password',
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('password', response.data['errors'])

    def test_register_password_mismatch(self):
        payload = {
            'username': 'bob',
            'email': 'bob@example.com',
            'password': TEST_STRONG_PASSWORD,
            'confirm_password': 'DifferentPassword!123',
        }
        response = self.client.post(self.register_url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(response.data['success'])
        self.assertIn('confirm_password', response.data['errors'])

    # ------------------------------------------------------------------
    # Feature 2 & 3: Login, Email Backend, JWT, Refresh, Logout
    # ------------------------------------------------------------------
    def test_login_success_and_default_auth_preserved(self):
        user = self._create_user(username='priya', email='priya@example.com')

        # Default username authentication still works
        self.assertEqual(authenticate(username='priya', password=TEST_STRONG_PASSWORD), user)

        # Case-insensitive email login via API
        response = self.client.post(
            self.login_url,
            {'email': 'PRIYA@Example.com', 'password': TEST_STRONG_PASSWORD},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('access', response.data['data']['tokens'])
        self.assertIn('refresh', response.data['data']['tokens'])
        self.assertEqual(response.data['data']['user']['email'], 'priya@example.com')
        self.assertNotIn('password', response.data['data']['user'])

    def test_login_incorrect_password(self):
        self._create_user(username='priya', email='priya@example.com')
        response = self.client.post(
            self.login_url,
            {'email': 'priya@example.com', 'password': 'WrongPassword!123'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data['success'])

    def test_login_unknown_email(self):
        response = self.client.post(
            self.login_url,
            {'email': 'nobody@example.com', 'password': TEST_STRONG_PASSWORD},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data['success'])

    def test_login_inactive_account(self):
        self._create_user(username='inactive', email='inactive@example.com', is_active=False)
        # With correct password -> explicit inactive message (403)
        response = self.client.post(
            self.login_url,
            {'email': 'inactive@example.com', 'password': TEST_STRONG_PASSWORD},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(response.data['success'])
        self.assertIn('inactive', response.data['message'].lower())

        # With wrong password -> generic invalid credentials (does not leak inactive status)
        bad_pw_response = self.client.post(
            self.login_url,
            {'email': 'inactive@example.com', 'password': 'WrongPassword!123'},
            format='json',
        )
        self.assertEqual(bad_pw_response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_jwt_access_token_authentication(self):
        # Unauthenticated request returns 401
        unauth = self.client.get(self.profile_url)
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(unauth.data['success'])

        user = self._create_user()
        self._auth_client(user)
        auth = self.client.get(self.profile_url)
        self.assertEqual(auth.status_code, status.HTTP_200_OK)
        self.assertTrue(auth.data['success'])

    def test_jwt_token_refresh_and_rotation(self):
        user = self._create_user()
        tokens = get_tokens_for_user(user)
        old_refresh = tokens['refresh']

        response = self.client.post(self.refresh_url, {'refresh': old_refresh}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        self.assertIn('access', response.data['data'])
        self.assertIn('refresh', response.data['data'])

        # Old rotated refresh token must now be blacklisted
        reuse = self.client.post(self.refresh_url, {'refresh': old_refresh}, format='json')
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_jwt_logout_and_blacklist(self):
        user = self._create_user()
        tokens = self._auth_client(user)

        logout_res = self.client.post(self.logout_url, {'refresh': tokens['refresh']}, format='json')
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertTrue(logout_res.data['success'])
        self.assertTrue(BlacklistedToken.objects.exists())

        # Blacklisted token cannot be refreshed
        refresh_res = self.client.post(self.refresh_url, {'refresh': tokens['refresh']}, format='json')
        self.assertEqual(refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_cannot_blacklist_other_users_token(self):
        user_a = self._create_user(username='usera', email='usera@example.com')
        user_b = self._create_user(username='userb', email='userb@example.com')
        tokens_b = get_tokens_for_user(user_b)

        self._auth_client(user_a)
        res = self.client.post(self.logout_url, {'refresh': tokens_b['refresh']}, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(res.data['success'])

    def test_jwt_expired_access_token(self):
        user = self._create_user()
        expired_access = AccessToken.for_user(user)
        expired_access.set_exp(
            from_time=timezone.now() - timedelta(hours=2),
            lifetime=timedelta(minutes=5),
        )
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {expired_access}')
        response = self.client.get(self.profile_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(response.data['success'])

    # ------------------------------------------------------------------
    # Feature 4, 5 & 10: Profile Retrieve, Update & Owner Authorization
    # ------------------------------------------------------------------
    def test_retrieve_own_profile(self):
        user = self._create_user(
            username='advocate',
            email='advocate@example.com',
            first_name='Priya',
            last_name='Deshmukh',
        )
        self._auth_client(user)
        response = self.client.get(self.profile_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data['success'])
        data = response.data['data']
        self.assertEqual(data['username'], 'advocate')
        self.assertEqual(data['email'], 'advocate@example.com')
        self.assertEqual(data['first_name'], 'Priya')
        self.assertEqual(data['last_name'], 'Deshmukh')
        self.assertIn('created_at', data)
        self.assertIn('email_verified', data)
        self.assertNotIn('password', data)
        self.assertNotIn('token_version', data)

    def test_update_own_profile_patch_and_put(self):
        user = self._create_user()
        self._auth_client(user)

        patch_payload = {
            'first_name': 'Alice',
            'last_name': 'Legal',
            'phone_number': '+91 98765 43210',
            'location': 'Mumbai, India',
            'preferred_role': 'Corporate Counsel',
            'experience': '5 years in contract analysis',
            'skills': ['Contract Law', 'Compliance', 'M&A'],
            'github_url': 'https://github.com/alicelegal',
            'linkedin_url': 'https://www.linkedin.com/in/alicelegal',
            'portfolio_url': 'https://alicelegal.example.com',
            # Attempted privilege/identity escalation fields must be ignored
            'email': 'hacked@example.com',
            'email_verified': True,
        }
        patch_res = self.client.patch(self.profile_update_url, patch_payload, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        data = patch_res.data['data']
        self.assertEqual(data['first_name'], 'Alice')
        self.assertEqual(data['last_name'], 'Legal')
        self.assertEqual(data['phone_number'], '+91 98765 43210')
        self.assertEqual(data['location'], 'Mumbai, India')
        self.assertEqual(data['preferred_role'], 'Corporate Counsel')
        self.assertEqual(data['skills'], 'Contract Law, Compliance, M&A')
        self.assertEqual(data['github_url'], 'https://github.com/alicelegal')
        self.assertEqual(data['linkedin_url'], 'https://www.linkedin.com/in/alicelegal')
        self.assertEqual(data['portfolio_url'], 'https://alicelegal.example.com')
        # Immutable fields untouched
        self.assertEqual(data['email'], 'alice@example.com')
        self.assertFalse(data['email_verified'])

        # PUT update
        put_payload = {
            'first_name': 'Alicia',
            'last_name': 'Verma',
            'phone_number': '+91 91234 56789',
            'location': 'Delhi, India',
            'preferred_role': 'Senior Legal Analyst',
            'experience': '6 years',
            'skills': 'IP Law, Arbitration',
            'github_url': '',
            'linkedin_url': '',
            'portfolio_url': '',
        }
        put_res = self.client.put(self.profile_update_url, put_payload, format='json')
        self.assertEqual(put_res.status_code, status.HTTP_200_OK)
        self.assertEqual(put_res.data['data']['first_name'], 'Alicia')
        self.assertEqual(put_res.data['data']['location'], 'Delhi, India')

    def test_update_profile_invalid_urls_and_phone(self):
        user = self._create_user()
        self._auth_client(user)

        res = self.client.patch(
            self.profile_update_url,
            {
                'phone_number': 'abc',
                'github_url': 'https://evil.example.com/user',
                'linkedin_url': 'not-a-url',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('phone_number', res.data['errors'])
        self.assertIn('github_url', res.data['errors'])
        self.assertIn('linkedin_url', res.data['errors'])

    def test_unauthorized_profile_access_returns_403(self):
        user_a = self._create_user(username='usera', email='usera@example.com')
        user_b = self._create_user(username='userb', email='userb@example.com')
        detail_url_b = reverse('accounts:profile-detail', kwargs={'user_id': user_b.pk})

        # Unauthenticated -> 401
        self.assertEqual(self.client.get(detail_url_b).status_code, status.HTTP_401_UNAUTHORIZED)

        # Authenticated as user_a accessing user_b -> 403
        self._auth_client(user_a)
        get_res = self.client.get(detail_url_b)
        self.assertEqual(get_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(get_res.data['success'])

        patch_res = self.client.patch(detail_url_b, {'location': 'Hacked'}, format='json')
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

        # Accessing own detail URL -> 200
        detail_url_a = reverse('accounts:profile-detail', kwargs={'user_id': user_a.pk})
        self.assertEqual(self.client.get(detail_url_a).status_code, status.HTTP_200_OK)

    # ------------------------------------------------------------------
    # Feature 6: Change Password
    # ------------------------------------------------------------------
    def test_change_password_success_invalidates_existing_tokens(self):
        user = self._create_user()
        old_tokens = self._auth_client(user)

        res = self.client.post(
            self.change_password_url,
            {
                'old_password': TEST_STRONG_PASSWORD,
                'new_password': TEST_NEW_PASSWORD,
                'confirm_password': TEST_NEW_PASSWORD,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['success'])

        user.refresh_from_db()
        self.assertTrue(user.check_password(TEST_NEW_PASSWORD))

        # Old access token must be rejected immediately
        old_profile_res = self.client.get(self.profile_url)
        self.assertEqual(old_profile_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Old refresh token must be blacklisted / rejected
        self.client.credentials()
        refresh_res = self.client.post(self.refresh_url, {'refresh': old_tokens['refresh']}, format='json')
        self.assertEqual(refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logging in with the new password works and returns valid tokens
        login_res = self.client.post(
            self.login_url,
            {'email': user.email, 'password': TEST_NEW_PASSWORD},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        new_access = login_res.data['data']['tokens']['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {new_access}')
        self.assertEqual(self.client.get(self.profile_url).status_code, status.HTTP_200_OK)

    def test_change_password_incorrect_old_password(self):
        user = self._create_user()
        self._auth_client(user)

        res = self.client.post(
            self.change_password_url,
            {
                'old_password': 'WrongOldPassword!1',
                'new_password': TEST_NEW_PASSWORD,
                'confirm_password': TEST_NEW_PASSWORD,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('old_password', res.data['errors'])

    # ------------------------------------------------------------------
    # Feature 7 & 8: Forgot Password & Reset Password
    # ------------------------------------------------------------------
    def test_forgot_password_generic_response_no_enumeration(self):
        self._create_user(email='exists@example.com')

        res_existing = self.client.post(self.forgot_password_url, {'email': 'exists@example.com'}, format='json')
        res_unknown = self.client.post(self.forgot_password_url, {'email': 'unknown@example.com'}, format='json')

        self.assertEqual(res_existing.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(res_existing.data['message'], res_unknown.data['message'])
        # Email sent only for existing user
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['exists@example.com'])

    def test_reset_password_success_and_prevents_reuse(self):
        user = self._create_user(email='resetme@example.com')
        old_tokens = get_tokens_for_user(user)

        self.client.post(self.forgot_password_url, {'email': user.email}, format='json')
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        uid_match = re.search(r'UID:\s*(\S+)', body)
        token_match = re.search(r'Token:\s*(\S+)', body)
        self.assertIsNotNone(uid_match)
        self.assertIsNotNone(token_match)
        uid, token = uid_match.group(1), token_match.group(1)

        reset_res = self.client.post(
            self.reset_password_url,
            {
                'uid': uid,
                'token': token,
                'new_password': TEST_NEW_PASSWORD,
                'confirm_password': TEST_NEW_PASSWORD,
            },
            format='json',
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)
        self.assertTrue(reset_res.data['success'])

        user.refresh_from_db()
        self.assertTrue(user.check_password(TEST_NEW_PASSWORD))

        # Old refresh token invalidated
        self.assertEqual(
            self.client.post(self.refresh_url, {'refresh': old_tokens['refresh']}, format='json').status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Reusing the same reset token must fail
        reuse_res = self.client.post(
            self.reset_password_url,
            {
                'uid': uid,
                'token': token,
                'new_password': 'Another!Password2028',
                'confirm_password': 'Another!Password2028',
            },
            format='json',
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('token', reuse_res.data['errors'])

    def test_reset_password_invalid_token(self):
        user = self._create_user()
        uid = encode_uid(user)

        res = self.client.post(
            self.reset_password_url,
            {
                'uid': uid,
                'token': 'invalid-reset-token',
                'new_password': TEST_NEW_PASSWORD,
                'confirm_password': TEST_NEW_PASSWORD,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('token', res.data['errors'])

    @override_settings(PASSWORD_RESET_TIMEOUT=-1)
    def test_reset_password_expired_token(self):
        user = self._create_user()
        uid = encode_uid(user)
        token = password_reset_token_generator.make_token(user)

        res = self.client.post(
            self.reset_password_url,
            {
                'uid': uid,
                'token': token,
                'new_password': TEST_NEW_PASSWORD,
                'confirm_password': TEST_NEW_PASSWORD,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('token', res.data['errors'])

    # ------------------------------------------------------------------
    # Feature 9: Email Verification & Resend Verification
    # ------------------------------------------------------------------
    def test_verify_email_success_and_prevents_reuse(self):
        user = self._create_user(email='verify@example.com')
        uid = encode_uid(user)
        raw_token = create_email_verification_token(user)

        # Confirm raw token is NOT stored in DB (only SHA-256 hash)
        self.assertFalse(EmailVerificationToken.objects.filter(token_hash=raw_token).exists())
        self.assertTrue(EmailVerificationToken.objects.filter(token_hash=hash_token(raw_token)).exists())

        res = self.client.post(self.verify_email_url, {'uid': uid, 'token': raw_token}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['success'])

        user.profile.refresh_from_db()
        self.assertTrue(user.profile.email_verified)
        self.assertIsNotNone(user.profile.email_verified_at)

        # Reusing token must fail
        reuse_res = self.client.post(self.verify_email_url, {'uid': uid, 'token': raw_token}, format='json')
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(reuse_res.data['success'])

    def test_verify_email_invalid_token(self):
        user = self._create_user()
        uid = encode_uid(user)

        res = self.client.post(self.verify_email_url, {'uid': uid, 'token': 'bogus-token'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(res.data['success'])

    def test_verify_email_expired_token(self):
        user = self._create_user()
        uid = encode_uid(user)
        raw_token = create_email_verification_token(user)

        EmailVerificationToken.objects.filter(token_hash=hash_token(raw_token)).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )

        res = self.client.post(self.verify_email_url, {'uid': uid, 'token': raw_token}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('expired', res.data['message'].lower())

    def test_resend_verification_invalidates_old_token_and_is_generic(self):
        user = self._create_user(email='resend@example.com')
        old_token = create_email_verification_token(user)

        res = self.client.post(self.resend_verification_url, {'email': user.email}, format='json')
        unknown_res = self.client.post(self.resend_verification_url, {'email': 'ghost@example.com'}, format='json')

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['message'], unknown_res.data['message'])
        self.assertEqual(len(mail.outbox), 1)

        # Old token invalidated
        old_res = self.client.post(
            self.verify_email_url,
            {'uid': encode_uid(user), 'token': old_token},
            format='json',
        )
        self.assertEqual(old_res.status_code, status.HTTP_400_BAD_REQUEST)

        # New token extracted from email works
        token_match = re.search(r'Token:\s*(\S+)', mail.outbox[0].body)
        self.assertIsNotNone(token_match)
        new_res = self.client.post(
            self.verify_email_url,
            {'uid': encode_uid(user), 'token': token_match.group(1)},
            format='json',
        )
        self.assertEqual(new_res.status_code, status.HTTP_200_OK)

    # ------------------------------------------------------------------
    # Security: Throttling & Admin Registration
    # ------------------------------------------------------------------
    def test_login_rate_limiting(self):
        cache.clear()
        payload = {'email': 'nobody@example.com', 'password': 'WrongPassword!123'}
        with patch.dict(LoginThrottle.THROTTLE_RATES, {'auth_login': '2/minute'}):
            self.assertEqual(
                self.client.post(self.login_url, payload, format='json').status_code,
                status.HTTP_401_UNAUTHORIZED,
            )
            self.assertEqual(
                self.client.post(self.login_url, payload, format='json').status_code,
                status.HTTP_401_UNAUTHORIZED,
            )
            # Third attempt exceeds 2/minute throttle
            throttled = self.client.post(self.login_url, payload, format='json')
            self.assertEqual(throttled.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
            self.assertFalse(throttled.data['success'])

    def test_admin_models_registered(self):
        self.assertIn(User, admin.site._registry)
        self.assertIn(UserProfile, admin.site._registry)
        self.assertIn(EmailVerificationToken, admin.site._registry)
