import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  getAllDocuments,
  getDocumentById,
  deleteDocumentById,
  getExtraction,
  getFileArrayBuffer,
  createFileObjectUrl,
} from '../services/documentService';
import { analyzeDocument } from '../services/analysisService';

const DocumentsContext = createContext(null);

export function DocumentsProvider({ children }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fileObjectUrls, setFileObjectUrls] = useState({});
  const objectUrlsRef = useRef({});

  useEffect(() => {
    objectUrlsRef.current = fileObjectUrls;
  }, [fileObjectUrls]);

  // Revoke any created Object URLs when provider unmounts
  useEffect(() => {
    return () => {
      Object.values(objectUrlsRef.current).forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore cleanup errors
        }
      });
    };
  }, []);

  const refreshDocuments = useCallback(() => {
    try {
      setLoading(true);
      const docs = getAllDocuments();
      setDocuments(docs);
      setError(null);
    } catch (err) {
      console.error('Failed to load documents:', err);
      setError('Unable to load documents from browser storage.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDocuments();
  }, [refreshDocuments]);

  const deleteDocument = async (id) => {
    try {
      const ok = await deleteDocumentById(id);
      if (ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
        if (objectUrlsRef.current[id]) {
          URL.revokeObjectURL(objectUrlsRef.current[id]);
          setFileObjectUrls((prev) => {
            const copy = { ...prev };
            delete copy[id];
            return copy;
          });
        }
      }
      return ok;
    } catch (err) {
      console.error('Error deleting document:', err);
      return false;
    }
  };

  const uploadAndAnalyze = async (file, options = {}, onProgress) => {
    try {
      setError(null);
      const { analysis } = await analyzeDocument(file, options, onProgress);

      if (file && typeof window !== 'undefined' && window.URL) {
        try {
          const url = URL.createObjectURL(file);
          setFileObjectUrls((prev) => ({ ...prev, [analysis.id]: url }));
        } catch (e) {
          console.warn('Could not create Object URL for file preview:', e);
        }
      }

      setDocuments((prev) => [analysis, ...prev.filter((d) => d.id !== analysis.id)]);
      return analysis;
    } catch (err) {
      console.error('Error during document processing:', err);
      setError(err?.message || 'Document extraction or analysis failed.');
      throw err;
    }
  };

  const getFileUrl = (docId) => {
    return fileObjectUrls[docId] || null;
  };

  /**
   * Retrieve an Object URL for a stored file from IndexedDB (persists across page refreshes).
   */
  const loadStoredFileUrl = useCallback(async (docId) => {
    if (!docId) return { ok: false, url: null, error: 'Missing document ID.' };
    if (objectUrlsRef.current[docId]) {
      return { ok: true, url: objectUrlsRef.current[docId] };
    }
    const res = await createFileObjectUrl(docId);
    if (res.ok && res.url) {
      setFileObjectUrls((prev) => ({ ...prev, [docId]: res.url }));
    }
    return res;
  }, []);

  const getStoredFileBuffer = useCallback(async (docId) => {
    return getFileArrayBuffer(docId);
  }, []);

  const getDocumentExtraction = useCallback(async (docId) => {
    return getExtraction(docId);
  }, []);

  const getDocument = (id) => {
    return documents.find((d) => d.id === id) || getDocumentById(id);
  };

  return (
    <DocumentsContext.Provider
      value={{
        documents,
        loading,
        error,
        refreshDocuments,
        deleteDocument,
        uploadAndAnalyze,
        getFileUrl,
        loadStoredFileUrl,
        getStoredFileBuffer,
        getDocumentExtraction,
        getDocument,
      }}
    >
      {children}
    </DocumentsContext.Provider>
  );
}

export function useDocuments() {
  const context = useContext(DocumentsContext);
  if (!context) {
    throw new Error('useDocuments must be used within a DocumentsProvider');
  }
  return context;
}
