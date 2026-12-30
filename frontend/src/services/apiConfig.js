/**
 * Centralized API & Platform Configuration for Legal Lena AI.
 *
 * Uses VITE_API_BASE_URL (defaulting to local Django REST Framework server).
 * No API keys or secrets should ever be placed in frontend code.
 */

const rawBaseUrl = import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/';
export const API_BASE_URL = rawBaseUrl.endsWith('/') ? rawBaseUrl : `${rawBaseUrl}/`;

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  timeoutMs: 30000,
  endpoints: {
    accounts: {
      register: 'accounts/register/',
      login: 'accounts/login/',
      refresh: 'accounts/token/refresh/',
      logout: 'accounts/logout/',
      profile: 'accounts/profile/',
      profileUpdate: 'accounts/profile/update/',
      changePassword: 'accounts/change-password/',
      forgotPassword: 'accounts/forgot-password/',
      resetPassword: 'accounts/reset-password/',
      verifyEmail: 'accounts/verify-email/',
      resendVerification: 'accounts/resend-verification/',
    },
    documents: {
      list: 'documents/',
      upload: 'documents/upload/',
      detail: (id) => `documents/${id}/`,
      download: (id) => `documents/${id}/download/`,
      delete: (id) => `documents/${id}/`,
      text: (id) => `documents/${id}/text/`,
    },
    // Real Django AI Document Analysis module (Phase 4)
    analysis: {
      analyze: 'analysis/analyze/',
      list: 'analysis/',
      detail: (id) => `analysis/${id}/`,
      delete: (id) => `analysis/${id}/`,
    },
    // Real Django AI RAG Chatbot module (Phase 5)
    chat: {
      conversations: 'chatbot/conversations/',
      conversationDetail: (id) => `chatbot/conversations/${id}/`,
      messages: (id) => `chatbot/conversations/${id}/messages/`,
    },
    // Real Django AI Contract Comparison module (Phase 6)
    comparison: {
      list: 'comparison/',
      create: 'comparison/',
      detail: (id) => `comparison/${id}/`,
    },
    // Real Django Professional Legal Audit Reports module (Phase 7)
    reports: {
      list: 'reports/',
      create: 'reports/',
      detail: (id) => `reports/${id}/`,
      download: (id) => `reports/${id}/download/`,
    },
  },
};

export const FILE_CONSTRAINTS = {
  maxSizeBytes: 15 * 1024 * 1024, // 15 MB (aligned with backend default)
  maxSizeLabel: '15 MB',
  supportedExtensions: ['.pdf', '.docx', '.txt'],
  supportedMimeTypes: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
  ],
};

export const STORAGE_KEYS = {
  analyses: 'legal_lena_analyses',
  initializedFlag: 'legal_lena_initialized_v1',
  authUser: 'legal_lena_auth_user',
  accessToken: 'legal_lena_access_token',
  refreshToken: 'legal_lena_refresh_token',
  authStorageMode: 'legal_lena_auth_storage_mode',
  chatHistory: 'legal_lena_chat_history_v2',
  legacyChatHistory: 'legal_lena_chat_history',
  reports: 'legal_lena_generated_reports',
  theme: 'legal_lena_theme',
  userPreferences: 'legal_lena_preferences',
};
