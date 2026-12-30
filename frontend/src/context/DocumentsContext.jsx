import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  fetchDocuments as fetchDocumentsApi,
  fetchDocumentById as fetchDocumentByIdApi,
  uploadDocumentFile,
  downloadDocumentFile,
  deleteBackendDocument,
  fetchDocumentText as fetchDocumentTextApi,
} from '../services/documentService';
import { useAuth } from './AuthContext';

const DocumentsContext = createContext(null);

export function DocumentsProvider({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState({
    count: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshDocuments = useCallback(
    async (params = {}) => {
      if (!isAuthenticated) {
        setDocuments([]);
        setPagination({ count: 0, page: 1, pageSize: 10, totalPages: 1 });
        setError(null);
        return { count: 0, page: 1, pageSize: 10, totalPages: 1, results: [] };
      }

      try {
        setLoading(true);
        setError(null);
        const data = await fetchDocumentsApi(params);
        setDocuments(data.results);
        setPagination({
          count: data.count,
          page: data.page,
          pageSize: data.pageSize,
          totalPages: data.totalPages,
        });
        return data;
      } catch (err) {
        setError(err?.message || 'Unable to load documents from the backend.');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [isAuthenticated]
  );

  // Sync repository whenever authentication state changes.
  useEffect(() => {
    if (initializing) return;
    if (!isAuthenticated) {
      setDocuments([]);
      setPagination({ count: 0, page: 1, pageSize: 10, totalPages: 1 });
      setError(null);
      return;
    }
    refreshDocuments({ page: 1, page_size: 20 }).catch(() => {});
  }, [isAuthenticated, initializing, refreshDocuments]);

  const uploadDocument = useCallback(async (file, { title = '', onProgress = null } = {}) => {
    setError(null);
    const result = await uploadDocumentFile(file, { title, onProgress });
    if (result.document) {
      setDocuments((prev) => [
        result.document,
        ...prev.filter((d) => String(d.id) !== String(result.document.id)),
      ]);
      setPagination((prev) => ({ ...prev, count: prev.count + 1 }));
    }
    return result;
  }, []);

  const deleteDocument = useCallback(async (id) => {
    try {
      await deleteBackendDocument(id);
      setDocuments((prev) => prev.filter((d) => String(d.id) !== String(id)));
      setPagination((prev) => ({ ...prev, count: Math.max(0, prev.count - 1) }));
      return true;
    } catch (err) {
      setError(err?.message || 'Failed to delete document.');
      throw err;
    }
  }, []);

  const downloadDocument = useCallback(async (id, fallbackFilename = 'document') => {
    return downloadDocumentFile(id, fallbackFilename);
  }, []);

  const fetchDocumentById = useCallback(async (id) => {
    return fetchDocumentByIdApi(id);
  }, []);

  const fetchDocumentText = useCallback(async (id) => {
    return fetchDocumentTextApi(id);
  }, []);

  const getDocument = useCallback(
    (id) => documents.find((d) => String(d.id) === String(id)) || null,
    [documents]
  );

  // Compatibility alias for existing components that call getDocumentExtraction
  const getDocumentExtraction = useCallback(
    async (docId) => fetchDocumentTextApi(docId),
    []
  );

  return (
    <DocumentsContext.Provider
      value={{
        documents,
        pagination,
        loading,
        error,
        refreshDocuments,
        uploadDocument,
        deleteDocument,
        downloadDocument,
        fetchDocumentById,
        fetchDocumentText,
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
