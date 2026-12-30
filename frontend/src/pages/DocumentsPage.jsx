import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  Search,
  Download,
  Trash2,
  Info,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  GitCompare,
  ScanText,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { analyzeDocumentById } from '../services/analysisService';
import { formatDateShort, formatFileSize } from '../utils/formatters';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

const FILE_TYPE_FILTERS = [
  { label: 'All File Types', value: '' },
  { label: 'PDF Documents', value: 'pdf' },
  { label: 'Word (.DOCX)', value: 'docx' },
  { label: 'Plain Text (.TXT)', value: 'txt' },
];

const STATUS_FILTERS = [
  { label: 'All Statuses', value: '' },
  { label: 'Completed', value: 'completed' },
  { label: 'OCR Required', value: 'ocr_required' },
  { label: 'Failed', value: 'failed' },
  { label: 'Pending', value: 'pending' },
];

const SORT_OPTIONS = [
  { label: 'Sort by: Date (Newest first)', value: '-uploaded_at' },
  { label: 'Sort by: Date (Oldest first)', value: 'uploaded_at' },
  { label: 'Sort by: Title (A–Z)', value: 'title' },
  { label: 'Sort by: Title (Z–A)', value: '-title' },
  { label: 'Sort by: Size (Largest first)', value: '-file_size' },
  { label: 'Sort by: Size (Smallest first)', value: 'file_size' },
];

export default function DocumentsPage() {
  const {
    documents,
    pagination,
    loading,
    error,
    refreshDocuments,
    deleteDocument,
    downloadDocument,
    fetchDocumentById,
    fetchDocumentText,
  } = useDocuments();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [ordering, setOrdering] = useState('-uploaded_at');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailText, setDetailText] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [analyzingId, setAnalyzingId] = useState(null);

  // Debounce search query so backend isn't flooded on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadDocuments = useCallback(() => {
    refreshDocuments({
      page,
      page_size: pageSize,
      search: debouncedSearch,
      file_type: fileTypeFilter,
      extraction_status: statusFilter,
      ordering,
    }).catch(() => {});
  }, [refreshDocuments, page, pageSize, debouncedSearch, fileTypeFilter, statusFilter, ordering]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleOpenDetails = async (doc) => {
    setDetailTarget(doc);
    setDetailText(null);
    setDetailLoading(true);
    try {
      const [meta, textData] = await Promise.all([
        fetchDocumentById(doc.id),
        fetchDocumentText(doc.id),
      ]);
      if (meta) setDetailTarget(meta);
      setDetailText(textData);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Unable to Load Details',
        message: err?.message || 'Could not fetch document text from server.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDownload = async (doc, e) => {
    e?.stopPropagation();
    try {
      setDownloadingId(doc.id);
      const res = await downloadDocument(doc.id, doc.original_filename || doc.fileName);
      addToast({
        type: 'success',
        title: 'Download Started',
        message: `Downloaded ${res.filename}.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Download Failed',
        message: err?.message || 'Could not download document from server.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleAnalyzeDocument = async (doc, e) => {
    e?.stopPropagation();
    if (!doc?.id || analyzingId) return;
    setAnalyzingId(doc.id);
    try {
      const { analysis, message } = await analyzeDocumentById(doc.backendId || doc.id);
      addToast({
        type: analysis?.analysisStatus === 'not_applicable' ? 'info' : 'success',
        title: analysis?.analysisStatus === 'not_applicable' ? 'Document Screened' : 'AI Analysis Complete',
        message,
      });
      if (analysis?.id) {
        navigate(`/analysis/${analysis.id}`);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Analysis Failed',
        message: err?.message || 'Unable to run AI analysis on this document.',
      });
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) return;
    try {
      setIsDeleting(true);
      await deleteDocument(deleteTarget.id);
      addToast({
        type: 'info',
        title: 'Document Deleted',
        message: `${deleteTarget.title || deleteTarget.fileName} and its stored file were removed.`,
      });
      setDeleteTarget(null);
      loadDocuments();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err?.message || 'Could not delete document.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const renderStatusBadge = (doc) => {
    switch (doc.extractionStatus) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Extracted</span>
          </span>
        );
      case 'ocr_required':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            <ScanText className="w-3.5 h-3.5" />
            <span>OCR Required</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Failed</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Loader2 className="w-3.5 h-3.5" />
            <span>{doc.extractionStatus || 'Pending'}</span>
          </span>
        );
    }
  };

  const totalPages = pagination?.totalPages || 1;
  const totalCount = pagination?.count || documents.length;

  return (
    <div className="space-y-6 pb-10">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Documents Repository
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage, search, inspect extracted text, download, and delete your legal documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadDocuments}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
          <Link to="/compare">
            <Button variant="outline" size="sm" leftIcon={<GitCompare className="w-4 h-4" />}>
              Compare Contracts
            </Button>
          </Link>
          <Link to="/upload">
            <Button variant="accent" size="sm" rightIcon={<UploadCloud className="w-4 h-4" />}>
              Upload New Contract
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* Search box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search documents by title..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* File Type Filter */}
          <div>
            <select
              value={fileTypeFilter}
              onChange={(e) => {
                setFileTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {FILE_TYPE_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          {/* Extraction Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {STATUS_FILTERS.map((sf) => (
                <option key={sf.value} value={sf.value}>
                  {sf.label}
                </option>
              ))}
            </select>
          </div>

          {/* Sorting */}
          <div>
            <select
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filter count summary */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            Showing <strong>{documents.length}</strong> of <strong>{totalCount}</strong> stored legal document(s)
          </span>
          {(search || fileTypeFilter || statusFilter || ordering !== '-uploaded_at') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setFileTypeFilter('');
                setStatusFilter('');
                setOrdering('-uploaded_at');
                setPage(1);
              }}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
            >
              Reset Filters
            </button>
          )}
        </div>
      </Card>

      {/* Error State */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={loadDocuments}>
            Retry
          </Button>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <Card className="p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-500 mx-auto mb-2" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loading documents from PostgreSQL...
          </p>
        </Card>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents found"
          description={
            search || fileTypeFilter || statusFilter
              ? 'No documents matched your current search or filter criteria.'
              : 'You have not uploaded any legal documents yet.'
          }
          actionLabel="Upload Contract Now"
          onAction={() => navigate('/upload')}
        />
      ) : (
        <Card className="p-0 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Document Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Pages / Words</th>
                  <th className="py-3 px-4">Upload Date</th>
                  <th className="py-3 px-4">Extraction Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {documents.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                    onClick={() => handleOpenDetails(doc)}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate max-w-xs">
                            {doc.title}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate max-w-xs">
                            {doc.original_filename || doc.fileName}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {doc.fileType}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono">
                      {formatFileSize(doc.fileSize)}
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                      {doc.pageCount} pg • {doc.wordCount} words
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                      {formatDateShort(doc.uploadedAt)}
                    </td>

                    <td className="py-3.5 px-4">
                      {renderStatusBadge(doc)}
                    </td>

                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={analyzingId === doc.id || doc.extractionStatus !== 'completed'}
                          onClick={(e) => handleAnalyzeDocument(doc, e)}
                          className="p-1.5 rounded-lg text-amber-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            doc.extractionStatus === 'completed'
                              ? 'Analyze with Gemini AI'
                              : `Cannot analyze (${doc.extractionStatus})`
                          }
                        >
                          {analyzingId === doc.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenDetails(doc)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View Details & Extracted Text"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={downloadingId === doc.id}
                          onClick={(e) => handleDownload(doc, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                          title="Download Original File"
                        >
                          {downloadingId === doc.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Delete Document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Page {page} of {totalPages} ({totalCount} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Confirm Document Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to permanently delete{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {deleteTarget?.title || deleteTarget?.fileName}
            </strong>
            ? This will remove both the PostgreSQL record and the stored physical file.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" isLoading={isDeleting} onClick={handleDeleteConfirm}>
              Delete Document
            </Button>
          </div>
        </div>
      </Modal>

      {/* Document Details & Extracted Text Modal */}
      <Modal
        isOpen={!!detailTarget}
        onClose={() => {
          setDetailTarget(null);
          setDetailText(null);
        }}
        title="Document Details & Extracted Text"
        maxWidth="max-w-3xl"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div>
                <span className="text-slate-400">Title:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                  {detailTarget.title}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Original File:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                  {detailTarget.original_filename || detailTarget.fileName}
                </p>
              </div>
              <div>
                <span className="text-slate-400">File Type:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 uppercase">
                  {detailTarget.fileType}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Size:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {formatFileSize(detailTarget.fileSize)}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Pages / Words:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {detailTarget.pageCount} pg • {detailTarget.wordCount} words
                </p>
              </div>
              <div>
                <span className="text-slate-400">Uploaded:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {formatDateShort(detailTarget.uploadedAt)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Extracted Text
                </span>
                {renderStatusBadge(detailTarget)}
              </div>

              {detailLoading ? (
                <div className="p-8 text-center rounded-xl border border-slate-200 dark:border-slate-700">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-500 mx-auto mb-1" />
                  <p className="text-slate-400">Retrieving extracted text...</p>
                </div>
              ) : detailText?.extraction_status === 'ocr_required' ? (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                  <strong>OCR Required:</strong> {detailText.extraction_error}
                </div>
              ) : detailText?.extraction_status === 'failed' ? (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  <strong>Extraction Failed:</strong> {detailText.extraction_error}
                </div>
              ) : detailText?.pages?.length > 0 ? (
                <div className="max-h-80 overflow-y-auto space-y-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {detailText.pages.map((p) => (
                    <div key={p.page} className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold text-[10px]">
                        Page {p.page}
                      </span>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                        {p.text || '(No text on this page)'}
                      </pre>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500">
                  {detailText?.extracted_text || 'No extracted text available.'}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {detailTarget.extractionStatus === 'completed' && (
                <Button
                  variant="accent"
                  size="sm"
                  isLoading={analyzingId === detailTarget.id}
                  disabled={Boolean(analyzingId)}
                  onClick={(e) => handleAnalyzeDocument(detailTarget, e)}
                  leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                >
                  {analyzingId === detailTarget.id ? 'Analyzing...' : 'Analyze Document'}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => handleDownload(detailTarget, e)}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Download Original
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDetailTarget(null);
                  setDetailText(null);
                }}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
