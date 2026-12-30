/**
 * AI Contract Comparison Service connected to Django REST Framework APIs.
 *
 * Uses /api/comparison/* backed by PostgreSQL ContractComparison records,
 * real extracted document text, clause matching, and Google Gemini analysis.
 */

import { API_CONFIG } from './apiConfig';
import { api } from './api';

export function normalizeComparisonRecord(raw) {
  if (!raw) return null;
  const result = raw.comparison_result && typeof raw.comparison_result === 'object'
    ? raw.comparison_result
    : {};
  const counts = result.counts || {
    total_changes: 0,
    added: 0,
    removed: 0,
    modified: 0,
    unchanged: 0,
    financial_changes: 0,
  };

  return {
    id: String(raw.id),
    backendId: raw.id,
    comparisonTitle: raw.comparison_title || `${raw.document_a_name || 'Doc A'} vs ${raw.document_b_name || 'Doc B'}`,
    documentAId: raw.document_a_id !== undefined ? String(raw.document_a_id) : '',
    documentABackendId: raw.document_a_id,
    documentAName: raw.document_a_name || result.document_a_meta?.name || 'Document A',
    documentBId: raw.document_b_id !== undefined ? String(raw.document_b_id) : '',
    documentBBackendId: raw.document_b_id,
    documentBName: raw.document_b_name || result.document_b_meta?.name || 'Document B',
    status: raw.status || 'completed',
    summary: raw.summary || '',
    errorMessage: raw.error_message || '',
    aiModel: raw.ai_model || '',
    counts: raw.counts || counts,
    riskSummary: result.risk_summary || {},
    documentAMeta: result.document_a_meta || null,
    documentBMeta: result.document_b_meta || null,
    differences: Array.isArray(result.differences) ? result.differences : [],
    addedClauses: Array.isArray(result.added_clauses) ? result.added_clauses : [],
    removedClauses: Array.isArray(result.removed_clauses) ? result.removed_clauses : [],
    modifiedClauses: Array.isArray(result.modified_clauses) ? result.modified_clauses : [],
    financialDifferences: Array.isArray(result.financial_differences) ? result.financial_differences : [],
    riskChanges: Array.isArray(result.risk_changes) ? result.risk_changes : [],
    unchangedClauses: Array.isArray(result.unchanged_clauses) ? result.unchanged_clauses : [],
    disclaimer: result.disclaimer || '',
    createdAt: raw.created_at || new Date().toISOString(),
    updatedAt: raw.updated_at || raw.created_at || new Date().toISOString(),
  };
}

/**
 * Create and execute a new AI contract comparison (POST /api/comparison/).
 */
export async function createComparison({ documentAId, documentBId, comparisonTitle = '' }) {
  const response = await api.post(
    API_CONFIG.endpoints.comparison.create,
    {
      document_a_id: Number(documentAId),
      document_b_id: Number(documentBId),
      ...(comparisonTitle?.trim() ? { comparison_title: comparisonTitle.trim() } : {}),
    },
    { auth: true }
  );
  return {
    message: response?.message || 'Contract comparison completed successfully.',
    comparison: normalizeComparisonRecord(response?.data),
  };
}

/**
 * Fetch saved comparison history (GET /api/comparison/).
 */
export async function fetchComparisons() {
  const response = await api.get(API_CONFIG.endpoints.comparison.list, {
    auth: true,
  });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeComparisonRecord).filter(Boolean);
}

/**
 * Fetch full details for one saved comparison (GET /api/comparison/<id>/).
 */
export async function fetchComparisonById(id) {
  const response = await api.get(API_CONFIG.endpoints.comparison.detail(id), {
    auth: true,
  });
  return normalizeComparisonRecord(response?.data);
}

/**
 * Delete a saved comparison (DELETE /api/comparison/<id>/).
 */
export async function deleteComparisonById(id) {
  const response = await api.delete(API_CONFIG.endpoints.comparison.detail(id), {
    auth: true,
  });
  return {
    success: Boolean(response?.success),
    message: response?.message || 'Comparison deleted successfully.',
  };
}
