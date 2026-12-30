/**
 * Document Lifecycle & Repository Service connected to Django REST Framework Documents APIs.
 *
 * Uses /api/documents/* for real PostgreSQL metadata, private media storage,
 * and PyMuPDF / python-docx / UTF-8 text extraction.
 */

import { API_CONFIG, FILE_CONSTRAINTS } from './apiConfig';
import { api } from './api';
import {
  getExtraction,
  getFileArrayBuffer,
  createFileObjectUrl,
  hasStoredFile,
} from './storageService';

/**
 * Normalize a backend Document API payload into a unified object compatible
 * with both backend field names and existing UI components.
 */
export function normalizeBackendDocument(raw) {
  if (!raw) return null;
  const extractionStatus = raw.extraction_status || 'pending';
  const fileTypeUpper = String(raw.file_type || '').toUpperCase();
  const displayName = raw.original_filename || raw.title || `Document #${raw.id}`;

  return {
    // Original backend fields
    ...raw,
    // UI compatibility aliases
    id: String(raw.id),
    backendId: raw.id,
    title: raw.title || displayName,
    fileName: displayName,
    fileSize: raw.file_size || 0,
    fileType: fileTypeUpper || 'DOC',
    documentType: fileTypeUpper ? `${fileTypeUpper} Document` : 'Legal Document',
    uploadedAt: raw.uploaded_at || raw.updated_at || new Date().toISOString(),
    pageCount: raw.page_count || 0,
    wordCount: raw.word_count || 0,
    extractionStatus,
    extractionMethod: raw.extraction_method || '',
    ocrConfidence: raw.ocr_confidence ?? null,
    ocrPagesCount: raw.ocr_pages_count || 0,
    extractionError: raw.extraction_error || '',
    requiresOcr: extractionStatus === 'ocr_required',
    hasExtractedText: Boolean(raw.has_extracted_text),
    riskScore: raw.riskScore || { total: null, level: 'unscored', factors: [] },
    source: 'backend',
    isDemoAnalysis: false,
  };
}

/**
 * Fetch paginated documents for the authenticated user (GET /api/documents/).
 */
export async function fetchDocuments({
  page = 1,
  page_size = 10,
  search = '',
  file_type = '',
  extraction_status = '',
  ordering = '-uploaded_at',
} = {}) {
  const response = await api.get(API_CONFIG.endpoints.documents.list, {
    auth: true,
    query: {
      page,
      page_size,
      search: search.trim() || undefined,
      file_type: file_type || undefined,
      extraction_status: extraction_status || undefined,
      ordering,
    },
  });

  const data = response?.data || {};
  const results = Array.isArray(data.results)
    ? data.results.map(normalizeBackendDocument)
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
 * Fetch metadata for a single document (GET /api/documents/<id>/).
 */
export async function fetchDocumentById(id) {
  const response = await api.get(API_CONFIG.endpoints.documents.detail(id), {
    auth: true,
  });
  return normalizeBackendDocument(response?.data);
}

/**
 * Upload a document via multipart/form-data with live progress events (POST /api/documents/upload/).
 */
export async function uploadDocumentFile(file, { title = '', onProgress = null } = {}) {
  const formData = new FormData();
  formData.append('file', file);
  if (title && title.trim()) {
    formData.append('title', title.trim());
  }

  const response = await api.upload(API_CONFIG.endpoints.documents.upload, formData, {
    onProgress,
    auth: true,
  });

  return {
    message: response?.message || 'Document uploaded successfully.',
    document: normalizeBackendDocument(response?.data),
  };
}

/**
 * Download original uploaded document binary (GET /api/documents/<id>/download/).
 */
export async function downloadDocumentFile(id, fallbackFilename = 'document') {
  const { blob, filename, contentType } = await api.downloadBlob(
    API_CONFIG.endpoints.documents.download(id),
    { fallbackFilename }
  );

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || fallbackFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return { filename, contentType, size: blob.size };
}

/**
 * Delete document record and physical file (DELETE /api/documents/<id>/).
 */
export async function deleteBackendDocument(id) {
  const response = await api.delete(API_CONFIG.endpoints.documents.delete(id), {
    auth: true,
  });
  return {
    success: Boolean(response?.success),
    message: response?.message || 'Document deleted successfully.',
  };
}

/**
 * Fetch extracted text and structured page boundaries (GET /api/documents/<id>/text/).
 */
export async function fetchDocumentText(id) {
  const response = await api.get(API_CONFIG.endpoints.documents.text(id), {
    auth: true,
  });
  return response?.data || null;
}

/**
 * Validate a single File against size and format (.pdf, .docx, .txt) rules on the client
 * before sending multipart upload to the backend (backend re-validates actual file contents).
 */
export function validateDocumentFile(file) {
  if (!file) {
    return { valid: false, error: 'No file provided.' };
  }

  const name = (file.name || '').toLowerCase();
  const extMatch = FILE_CONSTRAINTS.supportedExtensions.some((ext) => name.endsWith(ext));

  if (!extMatch) {
    const isLegacyDoc = name.endsWith('.doc');
    return {
      valid: false,
      error: isLegacyDoc
        ? 'Legacy binary .doc files are not supported. Please convert to .docx or .pdf.'
        : 'Unsupported format. Please upload PDF (.pdf), Word (.docx), or plain text (.txt) files.',
    };
  }

  if (file.size === 0) {
    return { valid: false, error: 'File is empty (0 bytes).' };
  }

  if (file.size > FILE_CONSTRAINTS.maxSizeBytes) {
    return {
      valid: false,
      error: `File exceeds the ${FILE_CONSTRAINTS.maxSizeLabel} maximum size limit.`,
    };
  }

  return { valid: true, error: null };
}

/**
 * Check if a file duplicates an item already in the upload queue or stored repository.
 */
export function detectDuplicateFile(file, queueFiles = [], existingDocs = []) {
  if (!file) return { isDuplicate: false, reason: null };

  const inQueue = queueFiles.some(
    (item) =>
      item.file?.name?.toLowerCase() === file.name.toLowerCase() &&
      item.file?.size === file.size
  );
  if (inQueue) {
    return { isDuplicate: true, reason: 'Already added to the current upload queue.' };
  }

  const inRepo = existingDocs.find(
    (doc) =>
      doc.fileName?.toLowerCase() === file.name.toLowerCase() &&
      (doc.fileSize ? doc.fileSize === file.size : true)
  );
  if (inRepo) {
    return {
      isDuplicate: true,
      existingDocId: inRepo.id,
      reason: 'A document with the same name and size already exists in your repository.',
    };
  }

  return { isDuplicate: false, reason: null };
}

/**
 * Infer a default display category from filename heuristics.
 */
export function detectDocumentCategory(fileName = '') {
  const name = fileName.toLowerCase();
  if (name.includes('nda') || name.includes('disclosure') || name.includes('confidential')) {
    return 'Non-Disclosure Agreement';
  }
  if (name.includes('lease') || name.includes('rent') || name.includes('tenant') || name.includes('property')) {
    return 'Rental Agreement';
  }
  if (name.includes('employ') || name.includes('offer') || name.includes('salary') || name.includes('hr')) {
    return 'Employment Agreement';
  }
  if (name.includes('service') || name.includes('consult') || name.includes('msa') || name.includes('vendor')) {
    return 'Service Agreement';
  }
  if (name.includes('partner') || name.includes('shareholder') || name.includes('founders')) {
    return 'Partnership Agreement';
  }
  return 'Business Contract';
}

export {
  getExtraction,
  getFileArrayBuffer,
  createFileObjectUrl,
  hasStoredFile,
};
