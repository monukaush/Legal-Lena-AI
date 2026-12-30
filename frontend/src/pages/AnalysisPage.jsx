import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Download,
  MessageSquare,
  FileText,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Info,
  Split,
  ChevronRight,
  ChevronDown,
  GitCompare,
  Loader2,
  RefreshCw,
  Trash2,
  Lightbulb,
  ListChecks,
  AlertCircle,
  Scale,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  fetchAnalysisById,
  fetchAnalyses,
  analyzeDocumentById,
  deleteAnalysisById,
} from '../services/analysisService';
import { formatDateShort } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import ScoreGauge from '../components/ui/ScoreGauge';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card, { CardHeader, CardTitle } from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import DocumentViewer from '../components/analysis/DocumentViewer';
import ChatPanel from '../components/chat/ChatPanel';
import Modal from '../components/ui/Modal';
import { ExpandableContent, MotionFadeItem } from '../components/motion/MotionPrimitives';

const RISK_TYPE_LABELS = {
  potential_risk: 'Potential Risk',
  ambiguity: 'Ambiguity',
  one_sided_term: 'One-Sided Term',
  missing_protection: 'Missing Protection',
};

const LEVEL_BADGE_CLASSES = {
  high: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
  medium: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
};

function AnalysisLauncher() {
  const { documents, loading: docsLoading } = useDocuments();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [selectedDocId, setSelectedDocId] = useState('');
  const [recentAnalyses, setRecentAnalyses] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchAnalyses({ page: 1, page_size: 5 })
      .then((res) => {
        if (active) setRecentAnalyses(res.results || []);
      })
      .catch(() => {
        if (active) setRecentAnalyses([]);
      })
      .finally(() => {
        if (active) setLoadingRecent(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAnalyze = async () => {
    if (!selectedDocId || running) return;
    setRunning(true);
    setRunError(null);
    try {
      const { analysis, message } = await analyzeDocumentById(selectedDocId);
      addToast({
        type: analysis?.analysisStatus === 'not_applicable' ? 'info' : 'success',
        title: analysis?.analysisStatus === 'not_applicable' ? 'Document Screened' : 'Analysis Complete',
        message,
      });
      if (analysis?.id) {
        navigate(`/analysis/${analysis.id}`);
      }
    } catch (err) {
      const msg = err?.message || 'Unable to analyze the selected document.';
      setRunError(msg);
      addToast({ type: 'error', title: 'Analysis Failed', message: msg });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          AI Legal Document Analysis
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Select an uploaded document to run live preliminary screening powered by Google Gemini and Django REST Framework.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>Run New AI Analysis</span>
        </div>

        {docsLoading ? (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
            <span>Loading your uploaded documents...</span>
          </div>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No uploaded documents yet"
            description="Upload a PDF, DOCX, or TXT legal document first to run AI analysis."
            actionLabel="Upload Document"
            onAction={() => navigate('/upload')}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={selectedDocId}
                onChange={(e) => {
                  setSelectedDocId(e.target.value);
                  setRunError(null);
                }}
                disabled={running}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Choose an uploaded document...</option>
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.fileType} • {d.extractionStatus})
                  </option>
                ))}
              </select>
              <Button
                variant="accent"
                size="md"
                disabled={!selectedDocId || running}
                isLoading={running}
                onClick={handleAnalyze}
                leftIcon={<Sparkles className="w-4 h-4" />}
              >
                {running ? 'Analyzing...' : 'Analyze Document'}
              </Button>
            </div>

            {running && (
              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
                <span>Sending extracted text to Google Gemini via Django backend for preliminary legal screening...</span>
              </div>
            )}

            {runError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{runError}</span>
                </span>
                <Button variant="outline" size="sm" onClick={handleAnalyze} disabled={!selectedDocId || running}>
                  Retry
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Analyses</h2>
          <Link to="/history" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            View All History →
          </Link>
        </div>
        {loadingRecent ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading recent analyses...</div>
        ) : recentAnalyses.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No analyses recorded yet. Select a document above to run your first screening.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentAnalyses.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/analysis/${item.id}`)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.fileName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.documentType || 'Unclassified'} • {formatDateShort(item.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <RiskBadge level={item.riskScore.level} size="sm" />
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function AnalysisPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const initialPageParam = parseInt(searchParams.get('page') || '1', 10);
  const initialPage = Number.isFinite(initialPageParam) && initialPageParam > 0 ? initialPageParam : 1;
  const { addToast } = useToast();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState(0);

  // Re-analyze & Delete states
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Layout & tabs state
  const [activeTab, setActiveTab] = useState('overview'); // overview, risks, identified, missing, suggestions, viewer
  const [activeClauseId, setActiveClauseId] = useState(null);
  const [targetViewerPage, setTargetViewerPage] = useState(null);
  const [riskFilter, setRiskFilter] = useState('all'); // all, high, medium, low
  const [missingFilter, setMissingFilter] = useState('all'); // all, high, medium, low
  const [isSplitView, setIsSplitView] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [collapsedClauses, setCollapsedClauses] = useState({});

  const loadAnalysis = useCallback(async (analysisId, signal) => {
    if (!analysisId) return;
    setLoading(true);
    setLoadError(null);
    setLoadErrorStatus(0);
    try {
      const data = await fetchAnalysisById(analysisId, { signal });
      setAnalysis(data);
    } catch (err) {
      if (err?.message === 'Request was cancelled.') return;
      setAnalysis(null);
      setLoadError(err?.message || 'Unable to load the requested analysis from the backend.');
      setLoadErrorStatus(err?.status || 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!id) {
      setAnalysis(null);
      setLoading(false);
      setLoadError(null);
      return;
    }
    const controller = new AbortController();
    loadAnalysis(id, controller.signal);
    setActiveClauseId(null);
    setTargetViewerPage(null);
    setCollapsedClauses({});
    return () => controller.abort();
  }, [id, loadAnalysis]);

  const filteredRiskyClauses = useMemo(() => {
    const list = analysis?.riskyClauses || [];
    if (riskFilter === 'all') return list;
    return list.filter((c) => c.riskLevel === riskFilter);
  }, [analysis, riskFilter]);

  const filteredMissing = useMemo(() => {
    const list = analysis?.missingClauses || [];
    if (missingFilter === 'all') return list;
    return list.filter((m) => (m.importance || '').toLowerCase() === missingFilter);
  }, [analysis, missingFilter]);

  // If no :id param, show the document selector / launcher
  if (!id) {
    return <AnalysisLauncher />;
  }

  if (loading) {
    return (
      <Card className="p-16 text-center max-w-lg mx-auto mt-10 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Loading Analysis Result
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Retrieving structured screening findings from PostgreSQL...
        </p>
      </Card>
    );
  }

  if (loadError || !analysis) {
    return (
      <div className="p-12 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {loadErrorStatus === 403
            ? 'Access Denied'
            : loadErrorStatus === 404
            ? 'Analysis Not Found'
            : 'Unable to Load Analysis'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {loadError || 'The requested analysis record could not be retrieved.'}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <Link to="/history">
            <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Back to History
            </Button>
          </Link>
          <Button
            variant="primary"
            size="sm"
            onClick={() => loadAnalysis(id)}
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const handleReanalyze = async () => {
    const targetDocId = analysis.documentBackendId || analysis.documentId;
    if (!targetDocId || isReanalyzing) return;
    setIsReanalyzing(true);
    try {
      const { analysis: nextAnalysis, message } = await analyzeDocumentById(targetDocId);
      addToast({
        type: nextAnalysis?.analysisStatus === 'not_applicable' ? 'info' : 'success',
        title: 'Re-analysis Completed',
        message,
      });
      if (nextAnalysis?.id) {
        navigate(`/analysis/${nextAnalysis.id}`);
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Re-analysis Failed',
        message: err?.message || 'Unable to re-run analysis for this document.',
      });
    } finally {
      setIsReanalyzing(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteAnalysisById(analysis.id);
      addToast({
        type: 'info',
        title: 'Analysis Deleted',
        message: `Analysis record for "${analysis.fileName}" was removed. The original document remains stored.`,
      });
      setShowDeleteModal(false);
      navigate('/history');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err?.message || 'Could not delete this analysis record.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownload = () => {
    try {
      generatePdfReport(analysis);
      addToast({
        type: 'success',
        title: 'Report Downloaded',
        message: `Client-side PDF report generated for ${analysis.fileName}`,
      });
    } catch {
      addToast({
        type: 'error',
        title: 'Export Failed',
        message: 'Could not create PDF report. Please retry.',
      });
    }
  };

  const handleClauseClick = (clause) => {
    setActiveClauseId(clause.id);
    setCollapsedClauses((prev) => ({ ...prev, [clause.id]: false }));
    if (clause.page) {
      setTargetViewerPage(clause.page);
    }
    if (!isSplitView && clause.page) {
      setActiveTab('viewer');
    }
  };

  const toggleClauseExpanded = (e, clauseId) => {
    e.stopPropagation();
    setCollapsedClauses((prev) => ({ ...prev, [clauseId]: !prev[clauseId] }));
  };

  const toggleAllClauses = () => {
    const allCollapsed =
      filteredRiskyClauses.length > 0 &&
      filteredRiskyClauses.every((c) => Boolean(collapsedClauses[c.id]));
    const nextState = {};
    filteredRiskyClauses.forEach((c) => {
      nextState[c.id] = !allCollapsed;
    });
    setCollapsedClauses((prev) => ({ ...prev, ...nextState }));
  };

  const breakdown = analysis.riskScore.breakdown;
  const riskyComponent = breakdown?.components?.risky_clauses;
  const missingComponent = breakdown?.components?.missing_clauses;
  const isNonLegal = analysis.analysisStatus === 'not_applicable' || !analysis.isLegalContract;
  const isFailed = analysis.analysisStatus === 'failed';
  const highRiskCount = (analysis.riskyClauses || []).filter((c) => c.riskLevel === 'high').length;

  return (
    <div className="space-y-4 pb-12">
      {/* Top Navigation & Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/history"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Back to Analysis History"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate max-w-md">
                {analysis.fileName}
              </h1>
              <RiskBadge level={analysis.riskScore.level} size="sm" />
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                <Sparkles className="w-3 h-3" />
                {analysis.aiModel ? `AI • ${analysis.aiModel}` : 'Live AI Analysis'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {analysis.documentType || 'Unclassified Document'} • {analysis.fileType} • Status:{' '}
              <span className="font-semibold capitalize">{analysis.statusLabel || analysis.analysisStatus}</span> •{' '}
              {formatDateShort(analysis.createdAt)}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsSplitView(!isSplitView)}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              isSplitView
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/80 dark:text-indigo-300 dark:border-indigo-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title="Toggle Split Dual-Pane View"
          >
            <Split className="w-3.5 h-3.5" />
            <span>{isSplitView ? 'Dual-Pane' : 'Single Panel'}</span>
          </button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleReanalyze}
            isLoading={isReanalyzing}
            disabled={isReanalyzing || !analysis.documentId}
            leftIcon={<RefreshCw className="w-3.5 h-3.5 text-indigo-500" />}
          >
            Re-analyze
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsChatOpen(true)}
            leftIcon={<MessageSquare className="w-3.5 h-3.5 text-indigo-500" />}
          >
            Ask Lena AI
          </Button>

          {analysis.documentId && (
            <Link to={`/compare?orig=${analysis.documentId}`}>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<GitCompare className="w-3.5 h-3.5 text-amber-500" />}
              >
                Compare
              </Button>
            </Link>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={handleDownload}
            leftIcon={<Download className="w-3.5 h-3.5 text-amber-400" />}
          >
            Report
          </Button>

          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 transition-colors"
            title="Delete Analysis"
            aria-label="Delete Analysis"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Analysis Body */}
      <div className={`grid gap-4 ${isSplitView ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Left Column: Interactive Document Viewer */}
        {isSplitView && (
          <div className="lg:col-span-5 xl:col-span-6 h-[780px] sticky top-20">
            <DocumentViewer
              analysis={analysis}
              activeClauseId={activeClauseId}
              initialPage={initialPage}
              targetPage={targetViewerPage}
              onClauseSelect={(cid) => setActiveClauseId(cid)}
            />
          </div>
        )}

        {/* Right Column: Tabbed Analysis Workspace */}
        <div className={isSplitView ? 'lg:col-span-7 xl:col-span-6 space-y-4' : 'space-y-4'}>
          {/* Sub Navigation Tabs */}
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto text-xs font-semibold no-scrollbar">
            {[
              { id: 'overview', label: 'Overview & Score' },
              {
                id: 'risks',
                label: 'Risky Clauses',
                badge: analysis.riskyClauses?.length || 0,
                badgeClass:
                  highRiskCount > 0
                    ? 'bg-rose-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
              },
              {
                id: 'identified',
                label: 'Identified Clauses',
                badge: analysis.identifiedClauses?.length || 0,
                badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
              },
              {
                id: 'missing',
                label: 'Missing Clauses',
                badge: analysis.missingClauses?.length || 0,
                badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
              },
              {
                id: 'suggestions',
                label: 'Suggestions',
                badge: analysis.suggestions?.length || 0,
                badgeClass: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
              },
              ...(!isSplitView ? [{ id: 'viewer', label: 'Document Viewer' }] : []),
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-2 rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="analysis-active-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-slate-900 dark:bg-indigo-600 shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`relative z-10 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${tab.badgeClass}`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {/* TAB 1: OVERVIEW & SCORE */}
            {activeTab === 'overview' && (
              <motion.div
                key="tab-overview"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {/* Legal Safety Disclaimer */}
                {analysis.disclaimer && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                    <Scale className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{analysis.disclaimer}</p>
                  </div>
                )}

                {/* Failed Analysis Banner */}
                {isFailed && (
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-bold">Analysis Failed</p>
                        <p className="leading-relaxed">
                          {analysis.errorMessage || 'The AI analysis provider encountered an error.'}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleReanalyze}
                      isLoading={isReanalyzing}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      className="shrink-0"
                    >
                      Retry Analysis
                    </Button>
                  </div>
                )}

                {/* Non-Legal Document Honest Banner */}
                {!isFailed && isNonLegal && (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                    <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Not Identified as a Legal Contract</p>
                      <p className="leading-relaxed">
                        {analysis.nonLegalReason ||
                          'This document does not appear to be a legal contract or agreement. No contract risk findings were generated.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Score Gauge & Methodology Notice */}
                <Card className="p-5">
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <div className="shrink-0">
                      <ScoreGauge score={analysis.riskScore.total} size={150} />
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          {breakdown?.methodology || 'Screening Methodology'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {breakdown?.score_interpretation ||
                          (isNonLegal
                            ? 'Contract risk scoring is not applicable to documents that are not legal agreements.'
                            : 'Weighted preliminary screening exposure index computed on the server from flagged potential risks and missing standard clauses.')}
                      </p>
                      {breakdown?.distinction_note && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          {breakdown.distinction_note}
                        </p>
                      )}
                      <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] text-center">
                        <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60">
                          0–30: Low
                        </div>
                        <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/60">
                          31–60: Medium
                        </div>
                        <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/60">
                          61–100: High
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Executive Summary Card */}
                <Card className="p-5 space-y-3">
                  <CardHeader className="mb-0 pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <span>Contract Summary</span>
                    </CardTitle>
                  </CardHeader>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {analysis.summary || 'No summary was returned for this analysis.'}
                  </p>

                  {/* Grounded clause counts */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-center">
                    {[
                      { label: 'Identified', value: analysis.clauseCounts.identified, tab: 'identified' },
                      { label: 'Risky Signals', value: analysis.clauseCounts.risky, tab: 'risks' },
                      { label: 'Missing', value: analysis.clauseCounts.missing, tab: 'missing' },
                      { label: 'Suggestions', value: analysis.clauseCounts.suggestions, tab: 'suggestions' },
                    ].map((stat) => (
                      <button
                        key={stat.label}
                        type="button"
                        onClick={() => setActiveTab(stat.tab)}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 hover:border-indigo-400 transition-colors"
                      >
                        <div className="text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                          {stat.value}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                          {stat.label}
                        </div>
                      </button>
                    ))}
                  </div>
                </Card>

                {/* Explainable Risk Breakdown Card */}
                {(riskyComponent || missingComponent) && (
                  <Card className="p-5 space-y-3">
                    <CardHeader className="mb-0 pb-2">
                      <CardTitle className="text-sm">Explainable Risk Score Breakdown</CardTitle>
                    </CardHeader>
                    <div className="space-y-3 text-xs">
                      {riskyComponent && (
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                Potentially Risky Clauses Component
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                High: {riskyComponent.counts?.high || 0} (×{riskyComponent.weights?.high || 18}) • Medium:{' '}
                                {riskyComponent.counts?.medium || 0} (×{riskyComponent.weights?.medium || 10}) • Low:{' '}
                                {riskyComponent.counts?.low || 0} (×{riskyComponent.weights?.low || 4})
                              </p>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded font-mono font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                              {riskyComponent.capped_points} / {riskyComponent.max_points} pts
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    ((riskyComponent.capped_points || 0) /
                                      Math.max(riskyComponent.max_points || 75, 1)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {missingComponent && (
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                Potentially Missing Standard Clauses Component
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                High: {missingComponent.counts?.high || 0} (×{missingComponent.weights?.high || 7}) • Medium:{' '}
                                {missingComponent.counts?.medium || 0} (×{missingComponent.weights?.medium || 4}) • Low:{' '}
                                {missingComponent.counts?.low || 0} (×{missingComponent.weights?.low || 2})
                              </p>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded font-mono font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              {missingComponent.capped_points} / {missingComponent.max_points} pts
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-amber-500 transition-all duration-500"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    ((missingComponent.capped_points || 0) /
                                      Math.max(missingComponent.max_points || 25, 1)) *
                                      100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                )}
              </motion.div>
            )}

            {/* TAB 2: RISKY CLAUSES */}
            {activeTab === 'risks' && (
              <motion.div
                key="tab-risks"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Severity:</span>
                    {['all', 'high', 'medium', 'low'].map((lvl) => {
                      const isSel = riskFilter === lvl;
                      const count =
                        lvl === 'all'
                          ? analysis.riskyClauses.length
                          : analysis.riskyClauses.filter((c) => c.riskLevel === lvl).length;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setRiskFilter(lvl)}
                          className={`relative px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                            isSel
                              ? 'text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isSel && (
                            <motion.span
                              layoutId="analysis-risk-filter"
                              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                              className="absolute inset-0 rounded-md bg-slate-900 dark:bg-indigo-600"
                            />
                          )}
                          <span className="relative z-10">
                            {lvl === 'all' ? 'All' : lvl} ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {filteredRiskyClauses.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleAllClauses}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {filteredRiskyClauses.every((c) => Boolean(collapsedClauses[c.id]))
                        ? 'Expand All'
                        : 'Collapse All'}
                    </button>
                  )}
                </div>

                {filteredRiskyClauses.length === 0 ? (
                  <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isNonLegal
                      ? 'No risk findings generated because this document was not identified as a legal contract.'
                      : 'No risky clauses matched the current filter.'}
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {filteredRiskyClauses.map((clause, idx) => {
                      const isExpanded = !collapsedClauses[clause.id];
                      const accentBorder =
                        clause.riskLevel === 'high'
                          ? 'border-l-4 border-l-rose-500'
                          : clause.riskLevel === 'medium'
                          ? 'border-l-4 border-l-amber-500'
                          : 'border-l-4 border-l-emerald-500';

                      return (
                        <MotionFadeItem key={clause.id} index={idx}>
                          <Card
                            className={`p-4 transition-all duration-200 hover:shadow-md cursor-pointer ${accentBorder} ${
                              activeClauseId === clause.id ? 'ring-2 ring-indigo-500' : ''
                            }`}
                            onClick={() => handleClauseClick(clause)}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                                    {clause.title}
                                  </h3>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                    {clause.page ? `Page ${clause.page}` : 'No page ref'}
                                  </span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-medium">
                                    {RISK_TYPE_LABELS[clause.riskType] || clause.riskType}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {clause.category}
                                  {clause.sectionReference ? ` • Section: ${clause.sectionReference}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <RiskBadge level={clause.riskLevel} size="sm" />
                                <button
                                  type="button"
                                  onClick={(e) => toggleClauseExpanded(e, clause.id)}
                                  aria-expanded={isExpanded}
                                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      isExpanded ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>

                            <ExpandableContent isOpen={isExpanded}>
                              <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                                {clause.evidence && (
                                  <div>
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                        Document Evidence Quote
                                      </span>
                                      <span
                                        className={`text-[10px] font-semibold inline-flex items-center gap-1 ${
                                          clause.evidenceVerified
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                        }`}
                                      >
                                        {clause.evidenceVerified ? (
                                          <>
                                            <ShieldCheck className="w-3 h-3" />
                                            <span>Verified in text</span>
                                          </>
                                        ) : (
                                          <>
                                            <AlertTriangle className="w-3 h-3" />
                                            <span>Check manually</span>
                                          </>
                                        )}
                                      </span>
                                    </div>
                                    <p className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 font-serif italic leading-relaxed border border-slate-200/60 dark:border-slate-700/60">
                                      "{clause.evidence}"
                                    </p>
                                  </div>
                                )}

                                <div className="flex items-start gap-1.5">
                                  <span className="font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                                    Potential Concern:
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300 leading-snug">
                                    {clause.explanation}
                                  </span>
                                </div>

                                {clause.potentialImpact && (
                                  <div className="flex items-start gap-1.5">
                                    <span className="font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                                      Potential Impact:
                                    </span>
                                    <span className="text-slate-600 dark:text-slate-300 leading-snug">
                                      {clause.potentialImpact}
                                    </span>
                                  </div>
                                )}

                                {clause.suggestedAction && (
                                  <div className="flex items-start gap-1.5">
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                      Suggested Action:
                                    </span>
                                    <span className="text-slate-600 dark:text-slate-300 leading-snug">
                                      {clause.suggestedAction}
                                    </span>
                                  </div>
                                )}

                                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
                                  <span>Preliminary risk signal — not a confirmed legal violation</span>
                                  {clause.page && (
                                    <span className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-0.5">
                                      Jump to Page {clause.page}
                                      <ChevronRight className="w-3 h-3" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </ExpandableContent>
                          </Card>
                        </MotionFadeItem>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* TAB 3: IDENTIFIED CLAUSES */}
            {activeTab === 'identified' && (
              <motion.div
                key="tab-identified"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                {analysis.identifiedClauses.length === 0 ? (
                  <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isNonLegal
                      ? 'No contract clauses identified because this document was not classified as a legal agreement.'
                      : 'No identified clauses were returned for this analysis.'}
                  </Card>
                ) : (
                  analysis.identifiedClauses.map((clause, idx) => (
                    <MotionFadeItem key={clause.id} index={idx}>
                      <Card
                        className="p-4 space-y-2 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer"
                        onClick={() => handleClauseClick(clause)}
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ListChecks className="w-4 h-4 text-indigo-500 shrink-0" />
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                              {clause.title}
                            </h3>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                              {clause.page ? `Page ${clause.page}` : 'No page ref'}
                            </span>
                          </div>
                          {clause.importance && (
                            <span
                              className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                                LEVEL_BADGE_CLASSES[clause.importance] ||
                                'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {clause.importance}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {clause.category}
                          {clause.sectionReference ? ` • Section: ${clause.sectionReference}` : ''}
                        </p>
                        {clause.summary && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {clause.summary}
                          </p>
                        )}
                        {clause.evidence && (
                          <div className="space-y-1">
                            <p className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-serif italic text-xs border border-slate-200/60 dark:border-slate-700/60">
                              "{clause.evidence}"
                            </p>
                            <span
                              className={`text-[10px] font-semibold inline-flex items-center gap-1 ${
                                clause.evidenceVerified
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {clause.evidenceVerified ? 'Verified quote in document text' : 'Verify quote manually'}
                            </span>
                          </div>
                        )}
                      </Card>
                    </MotionFadeItem>
                  ))
                )}
              </motion.div>
            )}

            {/* TAB 4: MISSING CLAUSES */}
            {activeTab === 'missing' && (
              <motion.div
                key="tab-missing"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500 font-medium">Importance:</span>
                    {['all', 'high', 'medium', 'low'].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setMissingFilter(lvl)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                          missingFilter === lvl
                            ? 'bg-slate-900 text-white dark:bg-indigo-600'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredMissing.length === 0 ? (
                  <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isNonLegal
                      ? 'No missing clause checks were generated for this non-legal document.'
                      : 'No potentially missing standard clauses matched this filter.'}
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {filteredMissing.map((mc, idx) => (
                      <MotionFadeItem key={mc.id} index={idx}>
                        <Card className="p-4 space-y-2.5 hover:border-amber-300 dark:hover:border-amber-700/70 transition-colors">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                              {mc.clauseName}
                            </h3>
                            <span
                              className={`shrink-0 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                                LEVEL_BADGE_CLASSES[mc.importance] ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {mc.importance || 'standard'}
                            </span>
                          </div>
                          {mc.reason && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              <strong className="text-slate-800 dark:text-slate-100">Why It Matters: </strong>
                              {mc.reason}
                            </p>
                          )}
                          {mc.recommendation && (
                            <div className="p-2.5 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] text-indigo-900 dark:text-indigo-200">
                              <strong>Recommendation:</strong> {mc.recommendation}
                            </div>
                          )}
                          {mc.basis && (
                            <p className="text-[10px] text-slate-400">Basis: {mc.basis}</p>
                          )}
                        </Card>
                      </MotionFadeItem>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* TAB 5: AI SUGGESTIONS */}
            {activeTab === 'suggestions' && (
              <motion.div
                key="tab-suggestions"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                {analysis.suggestions.length === 0 ? (
                  <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isNonLegal
                      ? 'No contract review suggestions were generated for this non-legal document.'
                      : 'No review suggestions were returned for this analysis.'}
                  </Card>
                ) : (
                  analysis.suggestions.map((sug, idx) => (
                    <MotionFadeItem key={sug.id} index={idx}>
                      <Card className="p-4 space-y-2 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                              {sug.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {sug.category && (
                              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                {sug.category}
                              </span>
                            )}
                            {sug.priority && (
                              <span
                                className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                                  LEVEL_BADGE_CLASSES[sug.priority] ||
                                  'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {sug.priority}
                              </span>
                            )}
                          </div>
                        </div>
                        {sug.relatedClause && (
                          <p className="text-[11px] text-slate-400">
                            Related Clause: <span className="font-medium">{sug.relatedClause}</span>
                          </p>
                        )}
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          {sug.recommendation}
                        </p>
                        {sug.rationale && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{sug.rationale}</span>
                          </p>
                        )}
                      </Card>
                    </MotionFadeItem>
                  ))
                )}
              </motion.div>
            )}

            {/* TAB 6: VIEWER (single-panel mode) */}
            {!isSplitView && activeTab === 'viewer' && (
              <motion.div
                key="tab-viewer"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="h-[750px]"
              >
                <DocumentViewer
                  analysis={analysis}
                  activeClauseId={activeClauseId}
                  initialPage={initialPage}
                  targetPage={targetViewerPage}
                  onClauseSelect={(cid) => setActiveClauseId(cid)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Ask Lena AI Modal */}
      <Modal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        title="Interactive Contract Chatbot"
        maxWidth="max-w-2xl"
      >
        <div className="h-[520px]">
          <ChatPanel
            initialDocId={analysis.documentId || analysis.id}
            embedded={true}
            onCitationClick={(cit) => {
              if (cit.clauseId) setActiveClauseId(cit.clauseId);
              if (cit.page) setTargetViewerPage(cit.page);
              setIsChatOpen(false);
            }}
          />
        </div>
      </Modal>

      {/* Delete Analysis Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => !isDeleting && setShowDeleteModal(false)}
        title="Confirm Analysis Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to delete this analysis for{' '}
            <strong className="text-slate-900 dark:text-white">{analysis.fileName}</strong>?
            The original uploaded document will remain intact in your repository.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setShowDeleteModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={isDeleting}
              onClick={handleDeleteConfirm}
            >
              Delete Analysis
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
