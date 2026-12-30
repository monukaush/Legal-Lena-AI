/**
 * Authentication & Profile Service connected to Django REST Framework Accounts APIs.
 *
 * All endpoints map directly to backend/accounts/urls.py under /api/accounts/.
 */

import { API_CONFIG, STORAGE_KEYS } from './apiConfig';
import {
  api,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from './api';

export function computeInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Normalize a Django User / UserProfile API payload into the shape used by
 * existing Legal Lena AI UI components while preserving every backend field.
 */
export function normalizeUser(raw = null) {
  if (!raw) return null;
  const fullName = [raw.first_name, raw.last_name].filter(Boolean).join(' ').trim();
  const displayName = fullName || raw.username || raw.email?.split('@')[0] || 'Legal User';
  return {
    ...raw,
    name: displayName,
    role: raw.preferred_role || raw.role || 'Legal Professional',
    organization: raw.location || raw.organization || '',
    initials: computeInitials(displayName),
    avatarBg: raw.avatarBg || 'bg-indigo-600',
  };
}

export function getSavedUser() {
  try {
    const raw =
      window.sessionStorage.getItem(STORAGE_KEYS.authUser) ||
      window.localStorage.getItem(STORAGE_KEYS.authUser);
    return raw ? normalizeUser(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function persistUser(user) {
  try {
    if (user) {
      const serialized = JSON.stringify(user);
      const mode = window.localStorage.getItem(STORAGE_KEYS.authStorageMode) || 'local';
      const target = mode === 'session' ? window.sessionStorage : window.localStorage;
      const other = mode === 'session' ? window.localStorage : window.sessionStorage;
      other.removeItem(STORAGE_KEYS.authUser);
      target.setItem(STORAGE_KEYS.authUser, serialized);
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.authUser);
      window.sessionStorage.removeItem(STORAGE_KEYS.authUser);
    }
  } catch {
    // ignore storage errors
  }
}

export function hasStoredSession() {
  return Boolean(getRefreshToken() || getAccessToken());
}

/**
 * Register a new account (POST /api/accounts/register/).
 * Does NOT log the user in automatically so email verification can proceed first.
 */
export async function registerUser({
  username,
  email,
  password,
  confirm_password,
  first_name = '',
  last_name = '',
}) {
  const response = await api.post(
    API_CONFIG.endpoints.accounts.register,
    {
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password,
      confirm_password,
      first_name: first_name.trim(),
      last_name: last_name.trim(),
    },
    { auth: false }
  );
  return {
    message: response?.message || 'Account created successfully.',
    user: normalizeUser(response?.data),
  };
}

/**
 * Login with email and password (POST /api/accounts/login/).
 */
export async function loginUser({ email, password, rememberMe = true }) {
  const response = await api.post(
    API_CONFIG.endpoints.accounts.login,
    {
      email: email.trim().toLowerCase(),
      password,
    },
    { auth: false }
  );

  const tokens = response?.data?.tokens;
  if (!tokens?.access || !tokens?.refresh) {
    throw new Error('Authentication response did not include valid tokens.');
  }

  setAuthTokens(tokens, { remember: rememberMe });

  // Retrieve full profile immediately after login so all UI fields are populated.
  let userProfile;
  try {
    userProfile = await fetchProfile();
  } catch {
    userProfile = normalizeUser(response?.data?.user);
  }
  persistUser(userProfile);
  return userProfile;
}

/**
 * Logout and blacklist refresh token (POST /api/accounts/logout/).
 * Always clears local auth state even if the network/API call fails.
 */
export async function logoutUser() {
  const refresh = getRefreshToken();
  try {
    if (refresh && getAccessToken()) {
      await api.post(API_CONFIG.endpoints.accounts.logout, { refresh }, { auth: true });
    }
  } catch {
    // Gracefully clear local session even if token is already expired/blacklisted.
  } finally {
    clearAuthTokens();
  }
}

/**
 * Retrieve authenticated user's profile (GET /api/accounts/profile/).
 */
export async function fetchProfile() {
  const response = await api.get(API_CONFIG.endpoints.accounts.profile, { auth: true });
  const normalized = normalizeUser(response?.data);
  persistUser(normalized);
  return normalized;
}

/**
 * Update authenticated user's profile (PATCH or PUT /api/accounts/profile/update/).
 */
export async function updateUserProfile(updates, { method = 'PATCH' } = {}) {
  const response = await api[method === 'PUT' ? 'put' : 'patch'](
    API_CONFIG.endpoints.accounts.profileUpdate,
    updates,
    { auth: true }
  );
  const normalized = normalizeUser(response?.data);
  persistUser(normalized);
  return {
    message: response?.message || 'Profile updated successfully.',
    user: normalized,
  };
}

/**
 * Change password (POST /api/accounts/change-password/).
 * Backend invalidates all existing JWT sessions on success.
 */
export async function changeUserPassword({ old_password, new_password, confirm_password }) {
  const response = await api.post(
    API_CONFIG.endpoints.accounts.changePassword,
    { old_password, new_password, confirm_password },
    { auth: true }
  );
  return { message: response?.message || 'Password changed successfully.' };
}

/**
 * Request password reset link (POST /api/accounts/forgot-password/).
 */
export async function requestPasswordReset(email) {
  const response = await api.post(
    API_CONFIG.endpoints.accounts.forgotPassword,
    { email: email.trim().toLowerCase() },
    { auth: false }
  );
  return {
    success: true,
    email: email.trim().toLowerCase(),
    message:
      response?.message ||
      'If an account with that email exists, a password reset link has been sent.',
  };
}

/**
 * Confirm password reset (POST /api/accounts/reset-password/).
 */
export async function confirmPasswordReset({ uid, token, new_password, confirm_password }) {
  const response = await api.post(
    API_CONFIG.endpoints.accounts.resetPassword,
    { uid: uid.trim(), token: token.trim(), new_password, confirm_password },
    { auth: false }
  );
  return {
    success: true,
    message: response?.message || 'Password has been reset successfully.',
  };
}

/**
 * Verify email ownership (POST /api/accounts/verify-email/).
 */
export async function verifyEmailAddress({ uid = '', token }) {
  const payload = { token: token.trim() };
  if (uid && uid.trim()) payload.uid = uid.trim();
  const response = await api.post(
    API_CONFIG.endpoints.accounts.verifyEmail,
    payload,
    { auth: false }
  );
  return {
    success: true,
    message: response?.message || 'Email verified successfully.',
    data: response?.data || null,
  };
}

/**
 * Resend email verification link (POST /api/accounts/resend-verification/).
 */
export async function resendVerificationEmail(email = '') {
  const hasToken = Boolean(getAccessToken());
  const payload = email?.trim() ? { email: email.trim().toLowerCase() } : {};
  const response = await api.post(
    API_CONFIG.endpoints.accounts.resendVerification,
    payload,
    { auth: hasToken }
  );
  return {
    success: true,
    message:
      response?.message ||
      'If an unverified account with that email exists, a new verification email has been sent.',
  };
}
