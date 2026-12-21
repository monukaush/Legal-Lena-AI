/**
 * Document Lifecycle & Repository Service
 *
 * Coordinates document metadata persistence (LocalStorage), file validation,
 * duplicate detection, and binary/extraction cleanup in IndexedDB.
 */

import { MOCK_ANALYSES } from '../data/mockAnalyses';
import { FILE_CONSTRAINTS, STORAGE_KEYS, API_CONFIG } from './apiConfig';
import {
  saveFile,
  saveExtraction,
  getExtraction,
  deleteDocumentStorage,
  getFileArrayBuffer,
  createFileObjectUrl,
  hasStoredFile,
} from './storageService';
import { deleteReportsByDocumentId } from './reportsService';

/**
 * Seed initial demo analyses into LocalStorage on first run if empty.
 */
export function seedInitialDataIfEmpty() {
  try {
    const isInitialized = localStorage.getItem(STORAGE_KEYS.initializedFlag);
    if (!isInitialized) {
      const existing = localStorage.getItem(STORAGE_KEYS.analyses);
      if (!existing) {
        const seeded = MOCK_ANALYSES.map((item) => ({
          ...item,
          isDemoAnalysis: true,
          isSeededDemo: true,
          analysisMode: 'demo',
          analysisSourceLabel: 'DEMO ANALYSIS',
          extractionStatus: 'demo_sample',
          hasStoredBinary: false,
        }));
        localStorage.setItem(STORAGE_KEYS.analyses, JSON.stringify(seeded));
      }
      localStorage.setItem(STORAGE_KEYS.initializedFlag, 'true');
    }
  } catch (err) {
    console.warn('LocalStorage error while seeding analyses:', err);
  }
}

export function getAllDocuments() {
  seedInitialDataIfEmpty();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.analyses);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read documents from localStorage:', err);
    return [];
  }
}

export function getDocumentById(id) {
  const all = getAllDocuments();
  return all.find((item) => item.id === id) || null;
}

export function saveDocumentRecord(docRecord) {
  try {
    const all = getAllDocuments();
    const existingIndex = all.findIndex((a) => a.id === docRecord.id);
    let updated;
    if (existingIndex >= 0) {
      updated = [...all];
      updated[existingIndex] = docRecord;
    } else {
      updated = [docRecord, ...all];
    }
    localStorage.setItem(STORAGE_KEYS.analyses, JSON.stringify(updated));
    return true;
  } catch (err) {
    console.error('Failed to persist document metadata:', err);
    return false;
  }
}

export async function deleteDocumentById(id) {
  try {
    const all = getAllDocuments();
    const filtered = all.filter((a) => a.id !== id);
    localStorage.setItem(STORAGE_KEYS.analyses, JSON.stringify(filtered));
    deleteReportsByDocumentId(id);
    await deleteDocumentStorage(id);
    return true;
  } catch (err) {
    console.error('Failed to delete document:', err);
    return false;
  }
}

/**
 * Validate a single File against size (10 MB) and format (.pdf, .docx, .txt) rules.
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
        ? 'Legacy binary .doc files are not supported in browser extraction. Please convert to .docx or .pdf.'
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
 * Infer a default legal category from filename heuristics.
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

export async function persistUploadedDocumentData(docId, file, extractionResult) {
  let storedBinary = false;
  if (file) {
    await saveFile(docId, file);
    storedBinary = true;
  }
  if (extractionResult) {
    await saveExtraction(docId, extractionResult);
  }
  return { storedBinary };
}

export {
  getExtraction,
  getFileArrayBuffer,
  createFileObjectUrl,
  hasStoredFile,
};

/**
 * Future Django REST Framework document API adapter interface.
 */
export const backendDocumentProvider = {
  async uploadToBackend(_file, _metadata, _authToken) {
    if (API_CONFIG.isDemoMode) {
      throw new Error('Backend API is not configured. Running in local demo mode.');
    }
    throw new Error('Backend upload integration not enabled in frontend-only build.');
  },
};
