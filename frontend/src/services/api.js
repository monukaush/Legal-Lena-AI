/**
 * Centralized Fetch API Client with JWT Authentication,
 * Single-Flight Token Refresh Queue, Upload Progress, and Blob Downloads.
 *
 * Security Note:
 * This app keeps JWT access tokens in memory and persists tokens in either
 * localStorage ("Remember this device" enabled) or sessionStorage (tab-scoped).
 * Browser web storage is accessible to JavaScript and therefore NOT immune to XSS.
 * For higher-assurance production deployments, migrate refresh tokens to
 * HttpOnly + Secure + SameSite cookies served by the Django backend.
 * Tokens and credentials are never logged.
 */

import { API_BASE_URL, API_CONFIG, STORAGE_KEYS } from './apiConfig';

export const AUTH_EXPIRED_EVENT = 'legal-lena:auth-expired';

// In-memory access token cache (avoids unnecessary storage reads on every request).
let inMemoryAccessToken = null;
let refreshInFlightPromise = null;

export class ApiError extends Error {
  constructor(message, { status = 0, errors = null, data = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.data = data;
    this.isAuthError = status === 401;
  }
}

function getStorageForMode(mode) {
  return mode === 'session' ? window.sessionStorage : window.localStorage;
}

function detectStoredMode() {
  try {
    if (window.sessionStorage.getItem(STORAGE_KEYS.refreshToken) || window.sessionStorage.getItem(STORAGE_KEYS.accessToken)) {
      return 'session';
    }
    if (window.localStorage.getItem(STORAGE_KEYS.refreshToken) || window.localStorage.getItem(STORAGE_KEYS.accessToken)) {
      return 'local';
    }
  } catch {
    // ignore storage access issues
  }
  return 'local';
}

export function getAccessToken() {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    const token =
      window.sessionStorage.getItem(STORAGE_KEYS.accessToken) ||
      window.localStorage.getItem(STORAGE_KEYS.accessToken) ||
      null;
    inMemoryAccessToken = token;
    return token;
  } catch {
    return null;
  }
}

export function getRefreshToken() {
  try {
    return (
      window.sessionStorage.getItem(STORAGE_KEYS.refreshToken) ||
      window.localStorage.getItem(STORAGE_KEYS.refreshToken) ||
      null
    );
  } catch {
    return null;
  }
}

export function setAuthTokens({ access, refresh }, { remember = null } = {}) {
  const mode = remember === null ? detectStoredMode() : remember ? 'local' : 'session';
  const target = getStorageForMode(mode);
  const other = getStorageForMode(mode === 'local' ? 'session' : 'local');

  inMemoryAccessToken = access || null;

  try {
    other.removeItem(STORAGE_KEYS.accessToken);
    other.removeItem(STORAGE_KEYS.refreshToken);
    if (access) {
      target.setItem(STORAGE_KEYS.accessToken, access);
    } else {
      target.removeItem(STORAGE_KEYS.accessToken);
    }
    if (refresh) {
      target.setItem(STORAGE_KEYS.refreshToken, refresh);
    }
    window.localStorage.setItem(STORAGE_KEYS.authStorageMode, mode);
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthTokens() {
  inMemoryAccessToken = null;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.accessToken);
    window.localStorage.removeItem(STORAGE_KEYS.refreshToken);
    window.localStorage.removeItem(STORAGE_KEYS.authUser);
    window.localStorage.removeItem(STORAGE_KEYS.authStorageMode);
    window.sessionStorage.removeItem(STORAGE_KEYS.accessToken);
    window.sessionStorage.removeItem(STORAGE_KEYS.refreshToken);
    window.sessionStorage.removeItem(STORAGE_KEYS.authUser);
  } catch {
    // ignore storage errors
  }
}

export function buildUrl(path, query = null) {
  const normalizedPath = String(path || '').replace(/^\/+/, '');
  const url = new URL(normalizedPath, API_BASE_URL);
  if (query && typeof query === 'object') {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export function extractFirstErrorMessage(payload, fallback = 'Request failed. Please try again.') {
  if (!payload) return fallback;
  if (typeof payload === 'string') return payload;
  if (payload.errors && typeof payload.errors === 'object') {
    const entries = Object.entries(payload.errors);
    for (const [field, val] of entries) {
      const first = Array.isArray(val) ? val[0] : val;
      if (first) {
        if (field === 'detail' || field === 'non_field_errors') {
          return String(first);
        }
        return String(first);
      }
    }
  }
  if (payload.message) return String(payload.message);
  if (payload.detail) return String(payload.detail);
  return fallback;
}

function notifyAuthExpired() {
  clearAuthTokens();
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
}

/**
 * Single-flight JWT refresh. Concurrent callers share the same promise so
 * only one refresh HTTP request hits SimpleJWT token rotation at a time.
 */
export async function refreshAccessToken() {
  if (refreshInFlightPromise) {
    return refreshInFlightPromise;
  }

  const refresh = getRefreshToken();
  if (!refresh) {
    notifyAuthExpired();
    throw new ApiError('Your session has expired. Please sign in again.', { status: 401 });
  }

  refreshInFlightPromise = (async () => {
    try {
      const response = await fetch(buildUrl(API_CONFIG.endpoints.accounts.refresh), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data?.access) {
        notifyAuthExpired();
        throw new ApiError(
          extractFirstErrorMessage(payload, 'Session expired. Please sign in again.'),
          { status: response.status || 401, errors: payload?.errors || null, data: payload }
        );
      }

      setAuthTokens(
        {
          access: payload.data.access,
          refresh: payload.data.refresh || refresh,
        },
        { remember: null }
      );

      return payload.data.access;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      notifyAuthExpired();
      throw new ApiError('Unable to refresh session. Please sign in again.', { status: 401 });
    } finally {
      refreshInFlightPromise = null;
    }
  })();

  return refreshInFlightPromise;
}

/**
 * Parse JSON safely from a Fetch response.
 */
async function parseJsonSafe(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json().catch(() => null);
  }
  const text = await response.text().catch(() => '');
  return text ? { message: text } : null;
}

/**
 * Core Fetch wrapper with optional auth header, single-flight refresh retry,
 * and normalized ApiError throwing.
 */
export async function apiRequest(
  path,
  {
    method = 'GET',
    body = undefined,
    query = null,
    headers = {},
    auth = true,
    _retry = false,
    signal = undefined,
  } = {}
) {
  const finalHeaders = { ...headers };
  const isFormData = body instanceof FormData;

  if (!isFormData && body !== undefined && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getAccessToken();
    if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers: finalHeaders,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (networkErr) {
    if (networkErr?.name === 'AbortError') {
      throw new ApiError('Request was cancelled.', { status: 0 });
    }
    throw new ApiError(
      'Unable to reach the Legal Lena AI backend server. Ensure Django is running on http://127.0.0.1:8000/.',
      { status: 0 }
    );
  }

  // Automatic single-flight refresh & single retry on 401 for authenticated requests.
  if (response.status === 401 && auth && !_retry && getRefreshToken()) {
    try {
      await refreshAccessToken();
      return apiRequest(path, { method, body, query, headers, auth, _retry: true, signal });
    } catch (refreshErr) {
      throw refreshErr;
    }
  }

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    throw new ApiError(extractFirstErrorMessage(payload, `Request failed (${response.status})`), {
      status: response.status,
      errors: payload?.errors || null,
      data: payload,
    });
  }

  return payload;
}

/**
 * Multipart upload with real XHR progress events and automatic JWT refresh retry.
 */
export function uploadWithProgress(
  path,
  formData,
  { onProgress = null, auth = true, _retry = false } = {}
) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl(path));

    if (auth) {
      const token = getAccessToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
    }

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent, event.loaded, event.total);
        }
      };
    }

    xhr.onload = async () => {
      let payload = null;
      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        payload = null;
      }

      if (xhr.status === 401 && auth && !_retry && getRefreshToken()) {
        try {
          await refreshAccessToken();
          const retried = await uploadWithProgress(path, formData, {
            onProgress,
            auth,
            _retry: true,
          });
          resolve(retried);
          return;
        } catch (refreshErr) {
          reject(refreshErr);
          return;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload);
      } else {
        reject(
          new ApiError(
            extractFirstErrorMessage(payload, `Upload failed (${xhr.status})`),
            {
              status: xhr.status,
              errors: payload?.errors || null,
              data: payload,
            }
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error during upload. Ensure the Django backend server is running.',
          { status: 0 }
        )
      );
    };

    xhr.send(formData);
  });
}

function parseFilenameFromDisposition(disposition, fallback = 'document') {
  if (!disposition) return fallback;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/["']/g, ''));
    } catch {
      return utf8Match[1];
    }
  }
  const asciiMatch = disposition.match(/filename="?([^";]+)"?/i);
  return asciiMatch && asciiMatch[1] ? asciiMatch[1].trim() : fallback;
}

/**
 * Authenticated binary download helper with automatic JWT refresh retry.
 */
export async function downloadBlob(path, { fallbackFilename = 'document', _retry = false } = {}) {
  const headers = {};
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(buildUrl(path), { method: 'GET', headers });
  } catch {
    throw new ApiError('Unable to reach the backend server for download.', { status: 0 });
  }

  if (response.status === 401 && !_retry && getRefreshToken()) {
    await refreshAccessToken();
    return downloadBlob(path, { fallbackFilename, _retry: true });
  }

  if (!response.ok) {
    const payload = await parseJsonSafe(response);
    throw new ApiError(extractFirstErrorMessage(payload, `Download failed (${response.status})`), {
      status: response.status,
      errors: payload?.errors || null,
      data: payload,
    });
  }

  const blob = await response.blob();
  const filename = parseFilenameFromDisposition(
    response.headers.get('content-disposition'),
    fallbackFilename
  );
  const contentType = response.headers.get('content-type') || 'application/octet-stream';
  return { blob, filename, contentType };
}

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
  upload: uploadWithProgress,
  downloadBlob,
};
