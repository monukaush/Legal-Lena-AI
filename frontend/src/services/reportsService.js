/**
 * Professional Legal Audit Reports Service connected to Django REST Framework APIs.
 *
 * Uses /api/reports/* backed by PostgreSQL LegalReport records and server-side
 * ReportLab PDF generation.
 */

import { API_CONFIG } from './apiConfig';
import { api } from './api';

export function normalizeReport(raw) {
  if (!raw) return null;
  return {
    id: String(raw.id),
    backendId: raw.id,
    reportTitle: raw.report_title || 'Legal Audit Report',
    reportType: raw.report_type || 'document_audit',
    reportStatus: raw.report_status || 'completed',
    documentId: raw.document_id !== null && raw.document_id !== undefined ? String(raw.document_id) : null,
    analysisId: raw.analysis_id !== null && raw.analysis_id !== undefined ? String(raw.analysis_id) : null,
    comparisonId: raw.comparison_id !== null && raw.comparison_id !== undefined ? String(raw.comparison_id) : null,
    documentName: raw.document_name || 'Document',
    riskScore: raw.risk_score ?? null,
    riskLevel: raw.risk_level || null,
    totalChanges: raw.total_changes ?? null,
    fileSizeBytes: raw.file_size || 0,
    reportData: raw.report_data || null,
    errorMessage: raw.error_message || '',
    createdAt: raw.created_at || new Date().toISOString(),
    updatedAt: raw.updated_at || raw.created_at || new Date().toISOString(),
  };
}

/**
 * List authenticated user's saved legal reports (GET /api/reports/).
 */
export async function fetchReports({ reportType = '' } = {}) {
  const response = await api.get(API_CONFIG.endpoints.reports.list, {
    auth: true,
    query: reportType ? { report_type: reportType } : null,
  });
  const list = Array.isArray(response?.data) ? response.data : [];
  return list.map(normalizeReport).filter(Boolean);
}

/**
 * Fetch detailed report snapshot (GET /api/reports/<id>/).
 */
export async function fetchReportById(id) {
  const response = await api.get(API_CONFIG.endpoints.reports.detail(id), {
    auth: true,
  });
  return normalizeReport(response?.data);
}

/**
 * Generate a new server-side ReportLab PDF report (POST /api/reports/).
 */
export async function generateBackendReport({
  reportType,
  analysisId = null,
  comparisonId = null,
  reportTitle = '',
  forceRegenerate = false,
}) {
  const payload = {
    report_type: reportType,
    ...(reportTitle?.trim() ? { report_title: reportTitle.trim() } : {}),
    ...(forceRegenerate ? { force_regenerate: true } : {}),
  };
  if (reportType === 'document_audit') {
    payload.analysis_id = Number(analysisId);
  } else {
    payload.comparison_id = Number(comparisonId);
  }

  const response = await api.post(API_CONFIG.endpoints.reports.create, payload, {
    auth: true,
  });
  return {
    message: response?.message || 'Report generated successfully.',
    report: normalizeReport(response?.data),
  };
}

/**
 * Download generated PDF binary securely (GET /api/reports/<id>/download/).
 */
export async function downloadReportPdf(id, fallbackFilename = 'legal_audit_report.pdf') {
  const safeName = fallbackFilename.toLowerCase().endsWith('.pdf')
    ? fallbackFilename
    : `${fallbackFilename}.pdf`;
  const { blob, filename } = await api.downloadBlob(
    API_CONFIG.endpoints.reports.download(id),
    { fallbackFilename: safeName }
  );

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return { filename: filename || safeName, size: blob.size };
}

/**
 * Delete a report and its stored PDF file (DELETE /api/reports/<id>/).
 */
export async function deleteReportById(id) {
  const response = await api.delete(API_CONFIG.endpoints.reports.detail(id), {
    auth: true,
  });
  return {
    success: Boolean(response?.success),
    message: response?.message || 'Report deleted successfully.',
  };
}
