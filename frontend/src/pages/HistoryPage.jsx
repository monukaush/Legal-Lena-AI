import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  History,
  Search,
  Filter,
  Download,
  Trash2,
  ArrowRight,
  FileText,
  Clock,
  Calendar,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatDate } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

export default function HistoryPage() {
  const { documents, deleteDocument } = useDocuments();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedRisk, setSelectedRisk] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Filter & Sort
  const filteredHistory = useMemo(() => {
    return documents.filter((doc) => {
      const matchesSearch =
        search.trim() === '' ||
        doc.fileName.toLowerCase().includes(search.toLowerCase()) ||
        doc.documentType.toLowerCase().includes(search.toLowerCase());

      const matchesCategory = selectedCategory === 'all' || doc.documentType === selectedCategory;

      let matchesRisk = true;
      if (selectedRisk === 'high') matchesRisk = !doc.requiresOcr && doc.riskScore.total > 60;
      else if (selectedRisk === 'medium') matchesRisk = !doc.requiresOcr && doc.riskScore.total > 30 && doc.riskScore.total <= 60;
      else if (selectedRisk === 'low') matchesRisk = !doc.requiresOcr && doc.riskScore.total <= 30;

      return matchesSearch && matchesCategory && matchesRisk;
    }).sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.uploadedAt) - new Date(a.uploadedAt);
      if (sortBy === 'oldest') return new Date(a.uploadedAt) - new Date(b.uploadedAt);
      if (sortBy === 'highest-risk') return b.riskScore.total - a.riskScore.total;
      if (sortBy === 'lowest-risk') return a.riskScore.total - b.riskScore.total;
      return 0;
    });
  }, [documents, search, selectedCategory, selectedRisk, sortBy]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteDocument(deleteTarget.id);
    addToast({
      type: 'info',
      title: 'Audit Record Deleted',
      message: `Audit history and stored file for ${deleteTarget.fileName} removed.`,
    });
    setDeleteTarget(null);
  };

  const handleDownloadReport = (doc, e) => {
    e?.stopPropagation();
    try {
      generatePdfReport(doc);
      addToast({
        type: 'success',
        title: 'Report Downloaded',
        message: `PDF audit brief for ${doc.fileName} saved.`,
      });
    } catch {
      addToast({ type: 'error', message: 'Could not generate PDF report.' });
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <span>Analysis History & Audit Trail</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Chronological record of past contract assessments, risk variances, and statutory evaluations.
        </p>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter audit history..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Document Types</option>
              <option value="Employment Agreement">Employment Agreement</option>
              <option value="Rental Agreement">Rental Agreement</option>
              <option value="Commercial Lease Agreement">Commercial Lease Agreement</option>
              <option value="Non-Disclosure Agreement">Non-Disclosure Agreement</option>
            </select>
          </div>

          <div>
            <select
              value={selectedRisk}
              onChange={(e) => setSelectedRisk(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">All Risk Levels</option>
              <option value="high">High Risk (&gt; 60)</option>
              <option value="medium">Medium Risk (31–60)</option>
              <option value="low">Low Risk (≤ 30)</option>
            </select>
          </div>

          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="newest">Sort: Most Recent</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="highest-risk">Sort: Highest Risk</option>
              <option value="lowest-risk">Sort: Lowest Risk</option>
            </select>
          </div>
        </div>
      </Card>

      {/* History Timeline Cards */}
      {filteredHistory.length === 0 ? (
        <EmptyState
          icon={History}
          title="No history records found"
          description="No past contract analyses match your current search and filter selections."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch('');
            setSelectedCategory('all');
            setSelectedRisk('all');
            setSortBy('newest');
          }}
        />
      ) : (
        <div className="space-y-4">
          {filteredHistory.map((doc, idx) => {
            const isHigh = doc.riskScore.total > 60;
            const isMedium = doc.riskScore.total > 30 && doc.riskScore.total <= 60;

            return (
              <Card
                key={doc.id}
                className="p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all duration-200 hover:shadow-md cursor-pointer group"
                onClick={() => navigate(`/analysis/${doc.id}`)}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                        isHigh
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-400'
                          : isMedium
                          ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400'
                          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400'
                      }`}
                    >
                      <FileText className="w-5 h-5" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors">
                          {doc.fileName}
                        </h2>
                        {doc.requiresOcr ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60">
                            OCR Required
                          </span>
                        ) : (
                          <RiskBadge level={doc.riskScore.level} size="sm" />
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {doc.documentType}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Uploaded {formatDate(doc.uploadedAt)}</span>
                        </span>
                        <span>•</span>
                        {doc.requiresOcr ? (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                            <span>Pending OCR</span>
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{doc.isDemoAnalysis ? 'Demo Screened' : 'Completed'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right side: Score & Action buttons */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                        Risk Score
                      </span>
                      {doc.requiresOcr ? (
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                          Pending OCR
                        </span>
                      ) : (
                        <span className="text-lg font-mono font-extrabold text-slate-900 dark:text-white">
                          {doc.riskScore.total}
                          <span className="text-xs text-slate-400 font-normal">/100</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => handleDownloadReport(doc, e)}
                        leftIcon={<Download className="w-3.5 h-3.5 text-indigo-500" />}
                      >
                        PDF Brief
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/analysis/${doc.id}`)}
                        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                      >
                        Re-open
                      </Button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(doc)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Delete from history"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Snippet summary */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {doc.summary}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Confirm History Removal"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to remove the analysis history for{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {deleteTarget?.fileName}
            </strong>
            ? This cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
              Remove Record
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
