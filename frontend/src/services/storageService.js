/**
 * IndexedDB Persistence Service for Legal Lena AI
 *
 * Stores original uploaded binary files (PDF, DOCX, TXT) and large extracted text
 * payloads in IndexedDB rather than LocalStorage, preventing quota exhaustion
 * and preserving files across page refreshes.
 */

const DB_NAME = 'legal_lena_storage_v1';
const DB_VERSION = 1;
const FILES_STORE = 'files';
const EXTRACTIONS_STORE = 'extractions';

function isIndexedDbAvailable() {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB is not supported in this browser environment.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(EXTRACTIONS_STORE)) {
        db.createObjectStore(EXTRACTIONS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Failed to open IndexedDB database.'));
  });
}

function runTransaction(storeName, mode, callback) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);

        let request;
        try {
          request = callback(store);
        } catch (err) {
          db.close();
          reject(err);
          return;
        }

        tx.oncomplete = () => {
          db.close();
          resolve(request?.result);
        };

        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error(`IndexedDB transaction failed on ${storeName}.`));
        };

        tx.onabort = () => {
          db.close();
          reject(tx.error || new Error(`IndexedDB transaction aborted on ${storeName}.`));
        };
      })
  );
}

/**
 * Persist an uploaded File or Blob associated with a document ID.
 */
export async function saveFile(docId, file) {
  if (!docId || !file) {
    throw new Error('Document ID and file are required to save into storage.');
  }

  // Convert File/Blob into a clean standalone Blob copy so browser retains data cleanly
  const buffer = await file.arrayBuffer();
  const safeBlob = new Blob([buffer], {
    type: file.type || 'application/octet-stream',
  });

  const record = {
    id: docId,
    fileName: file.name || 'Untitled_Document',
    fileType: file.type || 'application/octet-stream',
    fileSize: file.size || safeBlob.size,
    lastModified: file.lastModified || Date.now(),
    blob: safeBlob,
    storedAt: new Date().toISOString(),
  };

  await runTransaction(FILES_STORE, 'readwrite', (store) => store.put(record));
  return record;
}

/**
 * Retrieve raw file record from IndexedDB and verify blob integrity.
 */
export async function getFileRecord(docId) {
  if (!docId) return null;
  try {
    const record = await runTransaction(FILES_STORE, 'readonly', (store) => store.get(docId));
    if (!record) return null;

    if (!(record.blob instanceof Blob) || record.blob.size === 0) {
      return {
        ...record,
        corrupted: true,
        error: 'Stored file payload is empty or corrupted.',
      };
    }

    return {
      ...record,
      corrupted: false,
    };
  } catch (err) {
    console.error('Error reading file from IndexedDB:', err);
    return {
      id: docId,
      corrupted: true,
      error: err.message || 'Unable to read stored file from IndexedDB.',
    };
  }
}

/**
 * Read stored file as ArrayBuffer for pdfjs-dist / mammoth rendering.
 */
export async function getFileArrayBuffer(docId) {
  const record = await getFileRecord(docId);
  if (!record) {
    return { ok: false, error: 'Original file not found in local IndexedDB storage.' };
  }
  if (record.corrupted) {
    return { ok: false, error: record.error || 'Stored file appears corrupted.' };
  }

  try {
    const buffer = await record.blob.arrayBuffer();
    if (!buffer || buffer.byteLength === 0) {
      return { ok: false, error: 'File buffer is empty.' };
    }
    return {
      ok: true,
      buffer,
      fileName: record.fileName,
      fileType: record.fileType,
      fileSize: record.fileSize,
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Failed to decode stored file bytes.',
    };
  }
}

/**
 * Create an Object URL for a stored file (caller is responsible for revoking).
 */
export async function createFileObjectUrl(docId) {
  const record = await getFileRecord(docId);
  if (!record) {
    return { ok: false, url: null, error: 'Original file is not stored locally.' };
  }
  if (record.corrupted) {
    return { ok: false, url: null, error: record.error };
  }
  const url = URL.createObjectURL(record.blob);
  return {
    ok: true,
    url,
    fileName: record.fileName,
    fileType: record.fileType,
    fileSize: record.fileSize,
  };
}

/**
 * Check if an original file exists in IndexedDB.
 */
export async function hasStoredFile(docId) {
  const record = await getFileRecord(docId);
  return Boolean(record && !record.corrupted);
}

/**
 * Save extracted text & page structure associated with a document ID.
 */
export async function saveExtraction(docId, extractionData) {
  if (!docId || !extractionData) return false;
  const record = {
    id: docId,
    ...extractionData,
    savedAt: new Date().toISOString(),
  };
  await runTransaction(EXTRACTIONS_STORE, 'readwrite', (store) => store.put(record));
  return true;
}

/**
 * Retrieve extracted text associated with a document ID.
 */
export async function getExtraction(docId) {
  if (!docId) return null;
  try {
    return (await runTransaction(EXTRACTIONS_STORE, 'readonly', (store) => store.get(docId))) || null;
  } catch (err) {
    console.error('Error reading extraction from IndexedDB:', err);
    return null;
  }
}

/**
 * Delete original file and extracted text when a document is deleted.
 */
export async function deleteDocumentStorage(docId) {
  if (!docId) return false;
  try {
    await runTransaction(FILES_STORE, 'readwrite', (store) => store.delete(docId));
    await runTransaction(EXTRACTIONS_STORE, 'readwrite', (store) => store.delete(docId));
    return true;
  } catch (err) {
    console.error('Failed to delete document from IndexedDB:', err);
    return false;
  }
}

/**
 * Clear all stored binaries and extracted texts (used during local storage reset).
 */
export async function clearAllIndexedDbStorage() {
  if (!isIndexedDbAvailable()) return true;
  try {
    await runTransaction(FILES_STORE, 'readwrite', (store) => store.clear());
    await runTransaction(EXTRACTIONS_STORE, 'readwrite', (store) => store.clear());
    return true;
  } catch (err) {
    console.error('Failed to clear IndexedDB stores:', err);
    return false;
  }
}

/**
 * Diagnostic summary for Settings / Storage inspection.
 */
export async function getStorageStats() {
  if (!isIndexedDbAvailable()) {
    return { supported: false, fileCount: 0, extractionCount: 0, totalBytes: 0 };
  }
  try {
    const files = await runTransaction(FILES_STORE, 'readonly', (store) => store.getAll());
    const extractions = await runTransaction(EXTRACTIONS_STORE, 'readonly', (store) =>
      store.getAllKeys()
    );
    const totalBytes = (files || []).reduce((sum, f) => sum + (f.fileSize || 0), 0);
    return {
      supported: true,
      fileCount: (files || []).length,
      extractionCount: (extractions || []).length,
      totalBytes,
    };
  } catch (err) {
    return { supported: true, fileCount: 0, extractionCount: 0, totalBytes: 0, error: err.message };
  }
}
