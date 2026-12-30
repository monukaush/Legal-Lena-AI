/**
 * AI Legal Chatbot (RAG) Service connected to Django REST Framework APIs.
 *
 * All conversations, messages, document chunks, and Gemini embeddings are
 * persisted in PostgreSQL on the backend. No keyword search, mock responses,
 * or demo answers are used here.
 */

import { API_CONFIG } from './apiConfig';
import { api } from './api';

export const CHAT_SUGGESTED_QUESTIONS = [
  'Summarize this agreement.',
  'What is the security deposit or payment obligation?',
  'Explain the termination and notice period clause.',
  'Are there any penalties, late fees, or lock-in terms?',
  'What are the key obligations of each party?',
  'Explain the confidentiality or dispute resolution terms.',
];

/**
 * Normalize a backend source reference into a consistent UI object.
 */
export function normalizeSourceReference(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pageNumber =
    raw.page_number !== null && raw.page_number !== undefined && raw.page_number !== ''
      ? Number(raw.page_number)
      : null;

  return {
    documentId: raw.document_id ?? raw.docId ?? null,
    docId: raw.document_id ?? raw.docId ?? null,
    documentName: raw.document_name ?? raw.docName ?? 'Document',
    docName: raw.document_name ?? raw.docName ?? 'Document',
    pageNumber: Number.isFinite(pageNumber) ? pageNumber : null,
    page: Number.isFinite(pageNumber) ? pageNumber : null,
    excerpt: String(raw.excerpt || '').trim(),
  };
}

/**
 * Normalize a backend ChatMessage record.
 */
export function normalizeChatMessage(raw) {
  if (!raw) return null;
  const sources = Array.isArray(raw.sources)
    ? raw.sources.map(normalizeSourceReference).filter(Boolean)
    : [];

  return {
    id: String(raw.id),
    backendId: raw.id,
    conversationId: raw.conversation,
    role: raw.role === 'user' ? 'user' : 'assistant',
    sender: raw.role === 'user' ? 'user' : 'lena',
    content: raw.content || '',
    text: raw.content || '',
    sources,
    citations: sources,
    createdAt: raw.created_at || new Date().toISOString(),
    timestamp: raw.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a backend Conversation summary or detail record.
 */
export function normalizeConversation(raw) {
  if (!raw) return null;
  return {
    id: String(raw.id),
    backendId: raw.id,
    documentId: raw.document_id !== undefined ? String(raw.document_id) : '',
    documentBackendId: raw.document_id,
    documentName: raw.document_name || 'Document',
    documentType: String(raw.document_type || '').toUpperCase(),
    pageCount: raw.page_count || 0,
    extractionStatus: raw.extraction_status || 'completed',
    title: raw.title || 'New Conversation',
    messageCount:
      raw.message_count ??
      (Array.isArray(raw.messages) ? raw.messages.length : 0),
    messages: Array.isArray(raw.messages)
      ? raw.messages.map(normalizeChatMessage).filter(Boolean)
      : undefined,
    createdAt: raw.created_at || new Date().toISOString(),
    updatedAt: raw.updated_at || raw.created_at || new Date().toISOString(),
  };
}

/**
 * List authenticated user's conversations (GET /api/chatbot/conversations/).
 */
export async function fetchConversations({ documentId = '' } = {}) {
  const response = await api.get(API_CONFIG.endpoints.chat.conversations, {
    auth: true,
    query: documentId ? { document_id: documentId } : null,
  });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeConversation).filter(Boolean);
}

/**
 * Create a new conversation for an owned document (POST /api/chatbot/conversations/).
 */
export async function createConversation({ documentId, title = '' }) {
  const response = await api.post(
    API_CONFIG.endpoints.chat.conversations,
    {
      document_id: Number(documentId),
      ...(title?.trim() ? { title: title.trim() } : {}),
    },
    { auth: true }
  );
  return normalizeConversation(response?.data);
}

/**
 * Retrieve a conversation and its full message history (GET /api/chatbot/conversations/<id>/).
 */
export async function fetchConversationById(conversationId) {
  const response = await api.get(
    API_CONFIG.endpoints.chat.conversationDetail(conversationId),
    { auth: true }
  );
  return normalizeConversation(response?.data);
}

/**
 * Delete a conversation and its messages (DELETE /api/chatbot/conversations/<id>/).
 */
export async function deleteConversationById(conversationId) {
  const response = await api.delete(
    API_CONFIG.endpoints.chat.conversationDetail(conversationId),
    { auth: true }
  );
  return {
    success: Boolean(response?.success),
    message: response?.message || 'Conversation deleted successfully.',
  };
}

/**
 * Send a user question and receive a grounded RAG response (POST /api/chatbot/conversations/<id>/messages/).
 */
export async function sendConversationMessage(conversationId, message) {
  const response = await api.post(
    API_CONFIG.endpoints.chat.messages(conversationId),
    { message: message.trim() },
    { auth: true }
  );
  const data = response?.data || {};
  return {
    conversationId: String(data.conversation_id ?? conversationId),
    conversationTitle: data.conversation_title || '',
    answer: data.answer || '',
    sources: Array.isArray(data.sources)
      ? data.sources.map(normalizeSourceReference).filter(Boolean)
      : [],
    sufficientEvidence: Boolean(data.sufficient_evidence),
    retrievalMode: data.retrieval_mode || '',
    disclaimer: data.disclaimer || '',
    userMessage: normalizeChatMessage(data.user_message),
    assistantMessage: normalizeChatMessage(data.assistant_message),
  };
}
