import { getAllAnalyses } from './analysisService';
import { STORAGE_KEYS } from './apiConfig';

const REPORTS_STORAGE_KEY = STORAGE_KEYS.reports;

export function getGeneratedReports() {
  try {
    const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Error fetching reports from localStorage:', err);
  }

  // Pre-seed default reports from initial non-OCR analyses if empty
  const analyses = getAllAnalyses().filter((a) => !a.requiresOcr && a.extractionStatus !== 'error');
  const seedReports = analyses.slice(0, 3).map((a, i) => ({
    id: `rep-${a.id}`,
    reportName: `${a.fileName.replace(/\.[^/.]+$/, '')}_Audit_Brief.pdf`,
    documentId: a.id,
    documentName: a.fileName,
    documentType: a.documentType,
    generatedDate: a.uploadedAt,
    riskScore: a.riskScore.total,
    riskLevel: a.riskScore.level,
    reportFormat: 'PDF',
    fileSizeBytes: 1024 * (120 + i * 45),
  }));

  try {
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(seedReports));
  } catch (e) {
    console.warn('LocalStorage error saving seed reports:', e);
  }

  return seedReports;
}

export function saveGeneratedReport(report) {
  try {
    const reports = getGeneratedReports();
    const existingIndex = reports.findIndex((r) => r.id === report.id);
    let updated;
    if (existingIndex >= 0) {
      updated = [...reports];
      updated[existingIndex] = report;
    } else {
      updated = [report, ...reports];
    }
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(updated));
    return true;
  } catch (e) {
    console.error('Failed to save report record:', e);
    return false;
  }
}

export function deleteReportById(reportId) {
  try {
    const reports = getGeneratedReports();
    const filtered = reports.filter((r) => r.id !== reportId);
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  } catch (e) {
    console.error('Failed to delete report:', e);
    return false;
  }
}

export function deleteReportsByDocumentId(documentId) {
  if (!documentId) return false;
  try {
    const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
    if (!raw) return true;
    const reports = JSON.parse(raw);
    const filtered = reports.filter((r) => r.documentId !== documentId);
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  } catch (e) {
    console.error('Failed to delete reports for document:', e);
    return false;
  }
}
