/**
 * Centralized API & Platform Configuration
 * Kept strictly separate from UI components for future Django REST Framework,
 * PostgreSQL, JWT, LLM (Gemini/OpenAI), and RAG vector search integration.
 *
 * NOTE: No API keys or secrets should ever be placed in frontend code.
 */

export const API_CONFIG = {
  // Set VITE_API_BASE_URL when connecting to a live Django REST Framework backend
  baseUrl: import.meta.env?.VITE_API_BASE_URL || '',
  isDemoMode: !import.meta.env?.VITE_API_BASE_URL,
  timeoutMs: 30000,
  endpoints: {
    auth: {
      login: '/api/v1/auth/jwt/create/',
      refresh: '/api/v1/auth/jwt/refresh/',
      signup: '/api/v1/auth/users/',
      forgotPassword: '/api/v1/auth/users/reset_password/',
      profile: '/api/v1/auth/users/me/',
    },
    documents: {
      list: '/api/v1/documents/',
      upload: '/api/v1/documents/upload/',
      detail: (id) => `/api/v1/documents/${id}/`,
      fileStream: (id) => `/api/v1/documents/${id}/file/`,
    },
    analysis: {
      run: (id) => `/api/v1/documents/${id}/analyze/`,
      status: (id) => `/api/v1/documents/${id}/analysis-status/`,
    },
    chat: {
      query: '/api/v1/rag/query/',
      history: (threadId) => `/api/v1/rag/threads/${threadId}/`,
    },
    comparison: {
      compare: '/api/v1/documents/compare/',
    },
    reports: {
      exportPdf: (id) => `/api/v1/documents/${id}/report/`,
    },
  },
};

export const FILE_CONSTRAINTS = {
  maxSizeBytes: 10 * 1024 * 1024, // 10 MB
  maxSizeLabel: '10 MB',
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
  chatHistory: 'legal_lena_chat_history_v2',
  legacyChatHistory: 'legal_lena_chat_history',
  reports: 'legal_lena_generated_reports',
  theme: 'legal_lena_theme',
  userPreferences: 'legal_lena_preferences',
};
