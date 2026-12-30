import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  History,
  Search,
  Download,
  Trash2,
  ArrowRight,
  FileText,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Info,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import {
  fetchAnalyses,
  deleteAnalysisById,
} from '../services/analysisService';
import { formatDate } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

export default function HistoryPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [analyses, setAnalyses] = useState([]);
  const [pagination, setPagination] = useState({ count: 0, page: 1, pageSize: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAnalyses({
        page,
        page_size: 10,
        search: debouncedSearch,
        analysis_status: statusFilter,
        risk_level: riskFilter,
        ordering,
      });
      setAnalyses(data.results || []);
      setPagination({
        count: data.count,
        page: data.page,
        pageSize: data.pageSize,
        totalPages: data.totalPages,
      });
    } catch (err) {
      setError(err?.message || 'Unable to load analysis history from the backend.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, riskFilter, ordering]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteAnalysisById(deleteTarget.id);
      addToast({
        type: 'info',
        title: 'Analysis Deleted',
        message: `Analysis record for "${deleteTarget.fileName}" was removed. The source document remains intact.`,
      });
      setDeleteTarget(null);
      loadHistory();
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

  const handleDownloadReport = (item, e) => {
    e?.stopPropagation();
    try {
      generatePdfReport(item);
      addToast({
        type: 'success',
        title: 'Report Downloaded',
        message: `PDF brief for ${item.fileName} saved.`,
      });
    } catch {
      addToast({ type: 'error', message: 'Could not generate PDF report.' });
    }
  };

  const totalPages = pagination.totalPages || 1;
  const totalCount = pagination.count || analyses.length;

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Analysis History &amp; Audit Trail
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real PostgreSQL-backed record of your Gemini AI document screenings, risk scores, and statuses.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadHistory}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
          <Link to="/analysis">
            <Button variant="accent" size="sm" leftIcon={<Sparkles className="w-4 h-4" />}>
              New Analysis
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, type, summary..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="not_applicable">Non-Legal (Not Applicable)</option>
              <option value="failed">Failed</option>
              <option value="processing">Processing</option>
            </select>
          </div>

          <div>
            <select
              value={riskFilter}
              onChange={(e) => {
                setRiskFilter(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">All Risk Levels</option>
              <option value="high">High Risk (61–100)</option>
              <option value="medium">Medium Risk (31–60)</option>
              <option value="low">Low Risk (0–30)</option>
              <option value="not_applicable">Not Applicable</option>
            </select>
          </div>

          <div>
            <select
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="-created_at">Sort: Most Recent</option>
              <option value="created_at">Sort: Oldest</option>
              <option value="-risk_score">Sort: Highest Risk</option>
              <option value="risk_score">Sort: Lowest Risk</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            Showing <strong>{analyses.length}</strong> of <strong>{totalCount}</strong> analysis record(s)
          </span>
          {(search || statusFilter || riskFilter || ordering !== '-created_at') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setStatusFilter('');
                setRiskFilter('');
                setOrdering('-created_at');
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
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button variant="outline" size="sm" onClick={loadHistory}>
            Retry
          </Button>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <Card className="p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-500 mx-auto mb-2" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loading analysis history from PostgreSQL...
          </p>
        </Card>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={History}
          title="No analysis records found"
          description={
            search || statusFilter || riskFilter
              ? 'No saved analyses matched your current filters.'
              : 'You have not run any AI document analyses yet.'
          }
          actionLabel={search || statusFilter || riskFilter ? 'Clear Filters' : 'Analyze a Document'}
          onAction={() => {
            if (search || statusFilter || riskFilter) {
              setSearch('');
              setDebouncedSearch('');
              setStatusFilter('');
              setRiskFilter('');
              setPage(1);
            } else {
              navigate('/analysis');
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          {analyses.map((item) => {
            const hasScore = typeof item.riskScore?.total === 'number';
            const isHigh = hasScore && item.riskScore.total > 60;
            const isMedium = hasScore && item.riskScore.total > 30 && item.riskScore.total <= 60;
            const isFailed = item.analysisStatus === 'failed';
            const isNonLegal = item.analysisStatus === 'not_applicable';

            return (
              <Card
                key={item.id}
                className="p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 hover:shadow-md cursor-pointer group"
                onClick={() => navigate(`/analysis/${item.id}`)}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                        isFailed
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400'
                          : isNonLegal
                          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          : isHigh
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400'
                          : isMedium
                          ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400'
                          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400'
                      }`}
                    >
                      <FileText className="w-5 h-5" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors truncate">
                          {item.fileName}
                        </h2>
                        <RiskBadge level={item.riskScore.level} size="sm" />
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {item.documentType || 'Unclassified'}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{formatDate(item.createdAt)}</span>
                        </span>
                        <span>•</span>
                        {isFailed ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Failed</span>
                          </span>
                        ) : isNonLegal ? (
                          <span className="text-slate-600 dark:text-slate-400 font-semibold flex items-center gap-1">
                            <Info className="w-3 h-3" />
                            <span>Non-Legal Document</span>
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{item.aiModel || 'Gemini AI'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right side: Score & Action buttons */}
                  <div
                    className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                        Risk Score
                      </span>
                      {hasScore ? (
                        <span className="text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                          {item.riskScore.total}
                          <span className="text-xs text-slate-400 font-normal">/100</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">N/A</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => handleDownloadReport(item, e)}
                        leftIcon={<Download className="w-3.5 h-3.5 text-indigo-500" />}
                      >
                        PDF Brief
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/analysis/${item.id}`)}
                        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                      >
                        Open
                      </Button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Delete analysis"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {item.summary && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </div>
                )}
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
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
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="Confirm Analysis Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to delete this analysis record for{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {deleteTarget?.fileName}
            </strong>
            ? The underlying uploaded document will remain intact.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" disabled={isDeleting} onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" isLoading={isDeleting} onClick={handleDeleteConfirm}>
              Delete Analysis
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
