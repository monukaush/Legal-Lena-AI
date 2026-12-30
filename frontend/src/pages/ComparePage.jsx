import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  GitCompare,
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  MinusCircle,
  Edit3,
  FileText,
  Loader2,
  UploadCloud,
  History,
  Trash2,
  IndianRupee,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import {
  createComparison,
  fetchComparisons,
  fetchComparisonById,
  deleteComparisonById,
} from '../services/comparisonService';
import { formatDateShort } from '../utils/formatters';
import {
  DifferenceCardsList,
  UnchangedClausesPanel,
  RiskChangesNotice,
} from '../components/comparison/ComparisonPanels';
import DocumentViewer from '../components/analysis/DocumentViewer';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import { cn } from '../utils/cn';

export default function ComparePage() {
  const { documents } = useDocuments();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [documentAId, setDocumentAId] = useState(searchParams.get('orig') || '');
  const [documentBId, setDocumentBId] = useState(searchParams.get('upd') || '');
  const [comparisonTitle, setComparisonTitle] = useState('');

  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [activeComparison, setActiveComparison] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // all | added | removed | modified | financial | risks | unchanged
  const [comparing, setComparing] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState(null);

  // Evidence PDF viewer modal state
  const [viewerModal, setViewerModal] = useState(null); // { side: 'a'|'b', diff, targetPage }

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const list = await fetchComparisons();
      setHistory(list);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Default document selections when repository loads
  useEffect(() => {
    if (documents.length === 0) return;
    const readyDocs = documents.filter((d) => d.extractionStatus === 'completed');
    const pool = readyDocs.length >= 2 ? readyDocs : documents;

    if (!documentAId && pool[0]) {
      setDocumentAId(String(pool[0].id));
    }
    if (!documentBId && pool[1]) {
      setDocumentBId(String(pool[1].id));
    }
  }, [documents, documentAId, documentBId]);

  const docA = documents.find((d) => String(d.id) === String(documentAId)) || null;
  const docB = documents.find((d) => String(d.id) === String(documentBId)) || null;

  const sameDocSelected =
    Boolean(documentAId) && Boolean(documentBId) && String(documentAId) === String(documentBId);

  const handleSwap = () => {
    setDocumentAId(documentBId);
    setDocumentBId(documentAId);
    setError(null);
  };

  const handleRunComparison = async () => {
    if (!docA || !docB) {
      setError('Please select two documents to compare.');
      return;
    }
    if (String(docA.id) === String(docB.id)) {
      setError('Cannot compare a document with itself. Please select two different documents.');
      return;
    }

    setComparing(true);
    setError(null);
    try {
      const { comparison, message } = await createComparison({
        documentAId: docA.id,
        documentBId: docB.id,
        comparisonTitle,
      });
      if (comparison) {
        setActiveComparison(comparison);
        setActiveTab('all');
        setHistory((prev) => [
          comparison,
          ...prev.filter((item) => item.id !== comparison.id),
        ]);
        addToast({ type: 'success', title: 'Comparison Complete', message });
      }
    } catch (err) {
      const msg = err?.message || 'Unable to compare the selected documents.';
      setError(msg);
      addToast({ type: 'error', title: 'Comparison Failed', message: msg });
    } finally {
      setComparing(false);
    }
  };

  const handleOpenHistoryItem = async (id) => {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await fetchComparisonById(id);
      if (detail) {
        setActiveComparison(detail);
        setDocumentAId(detail.documentAId);
        setDocumentBId(detail.documentBId);
        setActiveTab('all');
      }
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Unable to load comparison.' });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteHistoryItem = async (id, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Delete this saved comparison permanently?')) return;
    try {
      await deleteComparisonById(id);
      setHistory((prev) => prev.filter((item) => item.id !== String(id)));
      if (activeComparison?.id === String(id)) {
        setActiveComparison(null);
      }
      addToast({ type: 'info', message: 'Comparison deleted.' });
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Failed to delete comparison.' });
    }
  };

  const handleEvidenceClick = ({ side, evidence, diff }) => {
    setViewerModal({
      side,
      diff,
      targetPage: evidence?.page_number || 1,
    });
  };

  const viewerAnalysisProp = useMemo(() => {
    if (!viewerModal || !activeComparison) return null;
    const isA = viewerModal.side === 'a';
    const docId = isA
      ? activeComparison.documentABackendId || activeComparison.documentAId
      : activeComparison.documentBBackendId || activeComparison.documentBId;
    const fileName = isA ? activeComparison.documentAName : activeComparison.documentBName;
    const meta = isA ? activeComparison.documentAMeta : activeComparison.documentBMeta;
    const evidence = isA ? viewerModal.diff?.document_a : viewerModal.diff?.document_b;

    return {
      id: String(docId),
      documentId: String(docId),
      documentBackendId: Number(docId),
      fileName,
      fileType: (meta?.file_type || 'pdf').toUpperCase(),
      pageCount: meta?.page_count || 1,
      clauses: evidence?.excerpt
        ? [
            {
              id: `diff-clause-${viewerModal.diff.id}`,
              title: viewerModal.diff.title || 'Highlighted Difference',
              text: evidence.excerpt,
              page: evidence.page_number || 1,
              riskLevel:
                viewerModal.diff.risk_level === 'critical'
                  ? 'high'
                  : viewerModal.diff.risk_level || 'medium',
              explanation: viewerModal.diff.explanation || '',
            },
          ]
        : [],
      riskyClauses: [],
    };
  }, [viewerModal, activeComparison]);

  const counts = activeComparison?.counts || {};

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2 flex-wrap">
            <GitCompare className="w-7 h-7 text-indigo-500 shrink-0" />
            <span>AI Contract Comparison</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-normal bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              Live • Google Gemini
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare two uploaded agreements using extracted text, clause matching, and Gemini legal difference analysis with verified page references.
          </p>
        </div>

        <Link to="/upload">
          <Button variant="accent" size="sm" leftIcon={<UploadCloud className="w-4 h-4" />}>
            Upload Agreements
          </Button>
        </Link>
      </div>

      {documents.length < 2 ? (
        <EmptyState
          icon={FileText}
          title="At least two documents required"
          description="Upload two legal documents (e.g., original and revised contract versions) to run an AI comparison."
          actionLabel="Upload Documents"
          onAction={() => navigate('/upload')}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Main Comparison Workspace */}
          <div className="xl:col-span-9 space-y-5 min-w-0">
            {/* Selection Card */}
            <Card className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
                <div className="md:col-span-5 space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Document A (Baseline)
                  </label>
                  <select
                    value={documentAId}
                    onChange={(e) => {
                      setDocumentAId(e.target.value);
                      setError(null);
                    }}
                    className="w-full text-xs py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select first document...</option>
                    {documents.map((doc) => (
                      <option
                        key={doc.id}
                        value={String(doc.id)}
                        disabled={String(doc.id) === String(documentBId)}
                      >
                        {doc.fileName} • {formatDateShort(doc.uploadedAt)}
                        {doc.extractionStatus !== 'completed' ? ` (${doc.extractionStatus})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-1 flex justify-center pb-1">
                  <button
                    type="button"
                    onClick={handleSwap}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="Swap Document A and Document B"
                    aria-label="Swap documents"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="md:col-span-5 space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                    Document B (Updated / Revised)
                  </label>
                  <select
                    value={documentBId}
                    onChange={(e) => {
                      setDocumentBId(e.target.value);
                      setError(null);
                    }}
                    className="w-full text-xs py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Select second document...</option>
                    {documents.map((doc) => (
                      <option
                        key={doc.id}
                        value={String(doc.id)}
                        disabled={String(doc.id) === String(documentAId)}
                      >
                        {doc.fileName} • {formatDateShort(doc.uploadedAt)}
                        {doc.extractionStatus !== 'completed' ? ` (${doc.extractionStatus})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <input
                  type="text"
                  value={comparisonTitle}
                  onChange={(e) => setComparisonTitle(e.target.value)}
                  placeholder="Optional comparison title (e.g., Rental Agreement v1 vs v2)"
                  className="flex-1 text-xs py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  maxLength={255}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleRunComparison}
                  isLoading={comparing}
                  disabled={!docA || !docB || sameDocSelected || comparing}
                  leftIcon={<Sparkles className="w-4 h-4" />}
                  className="shrink-0"
                >
                  Compare Contracts
                </Button>
              </div>

              {(error || sameDocSelected) && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>
                    {error || 'Cannot compare a document with itself. Please select two different documents.'}
                  </span>
                </div>
              )}
            </Card>

            {(comparing || loadingDetail) && (
              <Card className="p-10 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                <span>
                  {comparing
                    ? 'Extracting clauses, matching differences, and running Gemini legal comparison...'
                    : 'Loading saved comparison...'}
                </span>
              </Card>
            )}

            {activeComparison && !comparing && !loadingDetail && (
              <div className="space-y-5">
                {/* Summary Card */}
                <Card className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {activeComparison.comparisonTitle}
                    </h2>
                    <span className="text-[11px] text-slate-400">
                      {formatDateShort(activeComparison.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      <strong className="text-rose-700 dark:text-rose-400">Document A (Baseline):</strong>{' '}
                      {activeComparison.documentAName}
                    </span>
                    <span>
                      <strong className="text-emerald-700 dark:text-emerald-400">Document B (Updated):</strong>{' '}
                      {activeComparison.documentBName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeComparison.summary}
                  </p>
                </Card>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <Card className="p-3.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Changes</span>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {counts.total_changes ?? 0}
                    </div>
                  </Card>
                  <Card className="p-3.5 border-emerald-200 dark:border-emerald-900/50">
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <PlusCircle className="w-3.5 h-3.5" /> Added
                    </span>
                    <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {counts.added ?? 0}
                    </div>
                  </Card>
                  <Card className="p-3.5 border-rose-200 dark:border-rose-900/50">
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <MinusCircle className="w-3.5 h-3.5" /> Removed
                    </span>
                    <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                      {counts.removed ?? 0}
                    </div>
                  </Card>
                  <Card className="p-3.5 border-amber-200 dark:border-amber-900/50">
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Edit3 className="w-3.5 h-3.5" /> Modified
                    </span>
                    <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                      {counts.modified ?? 0}
                    </div>
                  </Card>
                  <Card className="p-3.5 border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Unchanged
                    </span>
                    <div className="text-2xl font-extrabold text-slate-600 dark:text-slate-300 mt-0.5">
                      {counts.unchanged ?? 0}
                    </div>
                  </Card>
                </div>

                {/* Risk Summary & Disclaimer */}
                <RiskChangesNotice
                  riskSummary={activeComparison.riskSummary}
                  disclaimer={activeComparison.disclaimer}
                />

                {/* Tabs */}
                <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto text-xs font-semibold">
                  {[
                    { id: 'all', label: `All (${activeComparison.differences.length})` },
                    { id: 'added', label: `Added (${activeComparison.addedClauses.length})` },
                    { id: 'removed', label: `Removed (${activeComparison.removedClauses.length})` },
                    { id: 'modified', label: `Modified (${activeComparison.modifiedClauses.length})` },
                    {
                      id: 'financial',
                      label: `Financial (${activeComparison.financialDifferences.length})`,
                      icon: IndianRupee,
                    },
                    {
                      id: 'risks',
                      label: `Risk Changes (${activeComparison.riskChanges.length})`,
                      icon: ShieldAlert,
                    },
                    { id: 'unchanged', label: `Unchanged (${counts.unchanged ?? 0})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors flex items-center gap-1',
                        activeTab === tab.id
                          ? 'bg-slate-900 text-white dark:bg-indigo-600'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      )}
                    >
                      {tab.icon && <tab.icon className="w-3.5 h-3.5" />}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                {activeTab === 'all' && (
                  <DifferenceCardsList
                    differences={activeComparison.differences}
                    emptyMessage="No textual differences detected between these two documents."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'added' && (
                  <DifferenceCardsList
                    differences={activeComparison.addedClauses}
                    emptyMessage="No newly added clauses detected."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'removed' && (
                  <DifferenceCardsList
                    differences={activeComparison.removedClauses}
                    emptyMessage="No removed clauses detected."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'modified' && (
                  <DifferenceCardsList
                    differences={activeComparison.modifiedClauses}
                    emptyMessage="No modified clauses detected."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'financial' && (
                  <DifferenceCardsList
                    differences={activeComparison.financialDifferences}
                    emptyMessage="No financial term changes detected."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'risks' && (
                  <DifferenceCardsList
                    differences={activeComparison.riskChanges}
                    emptyMessage="No notable risk-level changes flagged."
                    onEvidenceClick={handleEvidenceClick}
                  />
                )}
                {activeTab === 'unchanged' && (
                  <UnchangedClausesPanel unchangedClauses={activeComparison.unchangedClauses} />
                )}
              </div>
            )}
          </div>

          {/* Comparison History Sidebar */}
          <aside className="xl:col-span-3 space-y-3">
            <Card className="p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <History className="w-4 h-4 text-indigo-500" />
                <span>Saved History ({history.length})</span>
              </div>

              {loadingHistory ? (
                <div className="flex items-center justify-center py-6 text-xs text-slate-400 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                  <span>Loading...</span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-4">
                  No saved comparisons yet. Run a comparison to save it to PostgreSQL.
                </p>
              ) : (
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                  {history.map((item) => {
                    const isActive = activeComparison?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenHistoryItem(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenHistoryItem(item.id);
                          }
                        }}
                        className={cn(
                          'group p-2.5 rounded-xl border text-left cursor-pointer transition-colors space-y-1',
                          isActive
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800'
                            : 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {item.comparisonTitle}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 transition-all shrink-0"
                            title="Delete comparison"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {item.counts?.total_changes ?? 0} change(s) • {formatDateShort(item.createdAt)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </aside>
        </div>
      )}

      {/* PDF Evidence Viewer Modal with A/B switcher */}
      <Modal
        isOpen={Boolean(viewerModal && viewerAnalysisProp)}
        onClose={() => setViewerModal(null)}
        title={viewerModal?.diff?.title || 'Document Evidence Viewer'}
        maxWidth="max-w-5xl"
      >
        {viewerModal && viewerAnalysisProp && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                {viewerModal.diff?.document_a && (
                  <Button
                    size="sm"
                    variant={viewerModal.side === 'a' ? 'primary' : 'outline'}
                    onClick={() =>
                      setViewerModal((prev) => ({
                        ...prev,
                        side: 'a',
                        targetPage: prev.diff.document_a.page_number || 1,
                      }))
                    }
                  >
                    Document A {viewerModal.diff.document_a.page_number ? `(p.${viewerModal.diff.document_a.page_number})` : ''}
                  </Button>
                )}
                {viewerModal.diff?.document_b && (
                  <Button
                    size="sm"
                    variant={viewerModal.side === 'b' ? 'primary' : 'outline'}
                    onClick={() =>
                      setViewerModal((prev) => ({
                        ...prev,
                        side: 'b',
                        targetPage: prev.diff.document_b.page_number || 1,
                      }))
                    }
                  >
                    Document B {viewerModal.diff.document_b.page_number ? `(p.${viewerModal.diff.document_b.page_number})` : ''}
                  </Button>
                )}
              </div>
              <span className="text-[11px] text-slate-500 truncate">
                {viewerAnalysisProp.fileName}
              </span>
            </div>

            <div className="h-[580px]">
              <DocumentViewer
                key={`${viewerModal.side}-${viewerAnalysisProp.id}-${viewerModal.targetPage}`}
                analysis={viewerAnalysisProp}
                activeClauseId={`diff-clause-${viewerModal.diff.id}`}
                initialPage={viewerModal.targetPage}
                targetPage={viewerModal.targetPage}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
