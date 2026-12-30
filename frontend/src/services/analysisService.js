/**
 * Real AI Legal Document Analysis Service (Phase 4.1)
 *
 * Connected directly to the Django REST Framework + Google Gemini backend:
 * - POST   /api/analysis/analyze/   { document_id }
 * - GET    /api/analysis/           (paginated, filterable, searchable)
 * - GET    /api/analysis/<id>/      (full structured analysis)
 * - DELETE /api/analysis/<id>/      (owner-only delete)
 *
 * Uses the centralized Fetch API client (src/services/api.js) with JWT
 * authentication and automatic single-flight refresh token retry.
 * No Gemini API keys and no mock/demo analysis data are used here.
 */

import { API_CONFIG } from './apiConfig';
import { api } from './api';

/**
 * Safely parse a valid positive integer page reference, or return null.
 * Never invents page numbers when missing from the backend response.
 */
function normalizePageRef(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

/**
 * Normalize a backend Analysis API payload without fabricating any missing values.
 */
export function normalizeBackendAnalysis(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const analysisId = raw.id;
  const documentId = raw.document_id ?? raw.document ?? null;
  const fileTypeUpper = String(raw.document_file_type || '').toUpperCase();
  const displayName = raw.document_title || (documentId ? `Document #${documentId}` : 'Untitled Document');
  const riskScoreTotal = typeof raw.risk_score === 'number' ? raw.risk_score : null;
  const riskLevel = (raw.risk_level || 'not_applicable').toLowerCase();
  const analysisStatus = (raw.analysis_status || 'pending').toLowerCase();

  const rawIdentified = Array.isArray(raw.identified_clauses) ? raw.identified_clauses : [];
  const identifiedClauses = rawIdentified.map((item, idx) => ({
    id: `ident-${analysisId}-${idx + 1}`,
    title: item?.title || '',
    category: item?.category || '',
    summary: item?.summary || '',
    evidence: item?.evidence || '',
    evidenceVerified: Boolean(item?.evidence_verified),
    page: normalizePageRef(item?.page_reference),
    pageReference: normalizePageRef(item?.page_reference),
    sectionReference: item?.section_reference || '',
    importance: (item?.importance || '').toLowerCase(),
  }));

  const rawRisky = Array.isArray(raw.risky_clauses) ? raw.risky_clauses : [];
  const riskyClauses = rawRisky.map((item, idx) => {
    const severity = (item?.severity || '').toLowerCase();
    const pageRef = normalizePageRef(item?.page_reference);
    return {
      id: `risk-${analysisId}-${idx + 1}`,
      title: item?.title || '',
      category: item?.category || '',
      severity,
      riskLevel: severity || 'low',
      riskType: (item?.risk_type || 'potential_risk').toLowerCase(),
      isConfirmedViolation: Boolean(item?.is_confirmed_violation),
      explanation: item?.explanation || '',
      evidence: item?.evidence || '',
      text: item?.evidence || '',
      evidenceVerified: Boolean(item?.evidence_verified),
      page: pageRef,
      pageReference: pageRef,
      sectionReference: item?.section_reference || '',
      potentialImpact: item?.potential_impact || '',
      suggestedAction: item?.suggested_action || '',
      suggestion: item?.suggested_action || '',
    };
  });

  const rawMissing = Array.isArray(raw.missing_clauses) ? raw.missing_clauses : [];
  const missingClauses = rawMissing.map((item, idx) => ({
    id: `miss-${analysisId}-${idx + 1}`,
    clauseName: item?.clause_name || '',
    name: item?.clause_name || '',
    importance: (item?.importance || '').toLowerCase(),
    reason: item?.reason || '',
    whyItMatters: item?.reason || '',
    recommendation: item?.recommendation || '',
    basis: item?.basis || '',
  }));

  const rawSuggestions = Array.isArray(raw.suggestions) ? raw.suggestions : [];
  const suggestions = rawSuggestions.map((item, idx) => ({
    id: `sug-${analysisId}-${idx + 1}`,
    title: item?.title || '',
    priority: (item?.priority || '').toLowerCase(),
    category: item?.category || '',
    recommendation: item?.recommendation || '',
    relatedClause: item?.related_clause || '',
    rationale: item?.rationale || '',
  }));

  const clauseCounts = raw.clause_counts || {
    identified: identifiedClauses.length,
    risky: riskyClauses.length,
    missing: missingClauses.length,
    suggestions: suggestions.length,
  };

  return {
    // Raw backend metadata preserved
    id: String(analysisId),
    backendId: analysisId,
    user: raw.user,
    documentId: documentId !== null ? String(documentId) : null,
    documentBackendId: documentId,
    documentTitle: raw.document_title || '',
    fileName: displayName,
    fileType: fileTypeUpper || 'DOC',
    documentType: raw.document_type || '',
    isLegalContract: Boolean(raw.is_legal_contract),
    nonLegalReason: raw.non_legal_reason || '',
    summary: raw.summary || '',
    riskScore: {
      total: riskScoreTotal,
      level: riskLevel,
      levelLabel: raw.risk_level_label || '',
      breakdown: raw.risk_breakdown || null,
    },
    analysisStatus,
    statusLabel: raw.status_label || '',
    errorMessage: raw.error_message || '',
    identifiedClauses,
    riskyClauses,
    // Compatibility alias for DocumentViewer / RiskFindingsList / pdfReportGenerator
    clauses: riskyClauses,
    missingClauses,
    suggestions,
    clauseCounts,
    aiProvider: raw.ai_provider || 'google_gemini',
    aiModel: raw.ai_model || '',
    disclaimer: raw.disclaimer || '',
    createdAt: raw.created_at || null,
    updatedAt: raw.updated_at || null,
    uploadedAt: raw.created_at || null,
    requiresOcr: false,
    isDemoAnalysis: false,
    source: 'backend',
  };
}

/**
 * Trigger real Gemini AI document analysis on an uploaded Document owned by the user.
 * POST /api/analysis/analyze/ { document_id }
 */
export async function analyzeDocumentById(documentId, { signal } = {}) {
  const numericId = Number(documentId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error('A valid uploaded document ID is required to run analysis.');
  }

  const response = await api.post(
    API_CONFIG.endpoints.analysis.analyze,
    { document_id: numericId },
    { auth: true, signal }
  );

  return {
    message: response?.message || 'Document analysis completed.',
    analysis: normalizeBackendAnalysis(response?.data),
  };
}

/**
 * Fetch paginated analyses for the authenticated user.
 * GET /api/analysis/
 */
export async function fetchAnalyses({
  page = 1,
  page_size = 10,
  document_id = '',
  analysis_status = '',
  risk_level = '',
  search = '',
  ordering = '-created_at',
  signal,
} = {}) {
  const response = await api.get(API_CONFIG.endpoints.analysis.list, {
    auth: true,
    signal,
    query: {
      page,
      page_size,
      document_id: document_id || undefined,
      analysis_status: analysis_status || undefined,
      risk_level: risk_level || undefined,
      search: search?.trim() || undefined,
      ordering,
    },
  });

  const data = response?.data || {};
  const results = Array.isArray(data.results)
    ? data.results.map(normalizeBackendAnalysis).filter(Boolean)
    : [];

  return {
    count: data.count ?? results.length,
    page: data.page ?? page,
    pageSize: data.page_size ?? page_size,
    totalPages: data.total_pages ?? 1,
    next: data.next || null,
    previous: data.previous || null,
    results,
  };
}

/**
 * Fetch a single full analysis record owned by the authenticated user.
 * GET /api/analysis/<id>/
 */
export async function fetchAnalysisById(id, { signal } = {}) {
  const response = await api.get(API_CONFIG.endpoints.analysis.detail(id), {
    auth: true,
    signal,
  });
  return normalizeBackendAnalysis(response?.data);
}

/**
 * Delete a specific analysis record owned by the authenticated user.
 * DELETE /api/analysis/<id>/ (source Document remains intact)
 */
export async function deleteAnalysisById(id) {
  const response = await api.delete(API_CONFIG.endpoints.analysis.delete(id), {
    auth: true,
  });
  return {
    success: Boolean(response?.success),
    message: response?.message || 'Analysis deleted successfully.',
    id: response?.data?.id ?? id,
  };
}

/**
 * Backward-compatibility stubs for out-of-scope legacy demo modules (e.g. reportsService.js).
 * Never seeds or returns mock/demo analysis data.
 */
export function seedInitialDataIfEmpty() {
  // No-op: demo seeding removed in Phase 4.1.
}

export function getAllAnalyses() {
  return [];
}
