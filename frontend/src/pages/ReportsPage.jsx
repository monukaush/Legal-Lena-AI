import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileCheck2,
  Search,
  Download,
  Trash2,
  Eye,
  Plus,
  Loader2,
  GitCompare,
  FileText,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { fetchAnalyses } from '../services/analysisService';
import { fetchComparisons } from '../services/comparisonService';
import {
  fetchReports,
  fetchReportById,
  generateBackendReport,
  downloadReportPdf,
  deleteReportById,
} from '../services/reportsService';
import { formatDateShort, formatFileSize } from '../utils/formatters';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [previewReport, setPreviewReport] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  // Generate Report modal state
  const [showGenModal, setShowGenModal] = useState(false);
  const [genType, setGenType] = useState('document_audit');
  const [analyses, setAnalyses] = useState([]);
  const [comparisons, setComparisons] = useState([]);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [generating, setGenerating] = useState(false);

  const { addToast } = useToast();

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchReports({ reportType: typeFilter });
      setReports(list);
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Unable to load reports.' });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, addToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const openGenerateModal = async () => {
    setShowGenModal(true);
    setSelectedSourceId('');
    setCustomTitle('');
    try {
      const [analysisRes, compList] = await Promise.all([
        fetchAnalyses({ page: 1, page_size: 50 }),
        fetchComparisons(),
      ]);
      const completedAnalyses = (analysisRes?.results || []).filter(
        (a) => a.analysisStatus === 'completed' || a.analysisStatus === 'not_applicable'
      );
      const completedComps = (compList || []).filter((c) => c.status === 'completed');
      setAnalyses(completedAnalyses);
      setComparisons(completedComps);
      if (genType === 'document_audit' && completedAnalyses[0]) {
        setSelectedSourceId(String(completedAnalyses[0].id));
      } else if (genType === 'contract_comparison' && completedComps[0]) {
        setSelectedSourceId(String(completedComps[0].id));
      }
    } catch {
      addToast({ type: 'error', message: 'Could not load source analyses/comparisons.' });
    }
  };

  useEffect(() => {
    if (!showGenModal) return;
    if (genType === 'document_audit') {
      setSelectedSourceId(analyses[0] ? String(analyses[0].id) : '');
    } else {
      setSelectedSourceId(comparisons[0] ? String(comparisons[0].id) : '');
    }
  }, [genType, showGenModal, analyses, comparisons]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.reportTitle.toLowerCase().includes(q) ||
        r.documentName.toLowerCase().includes(q) ||
        r.reportType.toLowerCase().includes(q)
    );
  }, [reports, search]);

  const handleGenerateSubmit = async () => {
    if (!selectedSourceId || generating) return;
    setGenerating(true);
    try {
      const { report, message } = await generateBackendReport({
        reportType: genType,
        analysisId: genType === 'document_audit' ? selectedSourceId : null,
        comparisonId: genType === 'contract_comparison' ? selectedSourceId : null,
        reportTitle: customTitle,
      });
      if (report) {
        setReports((prev) => [report, ...prev.filter((r) => r.id !== report.id)]);
      }
      addToast({ type: 'success', title: 'Report Ready', message });
      setShowGenModal(false);
    } catch (err) {
      addToast({ type: 'error', title: 'Generation Failed', message: err?.message || 'Could not generate report.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (report) => {
    if (downloadingId) return;
    setDownloadingId(report.id);
    try {
      const { filename } = await downloadReportPdf(report.id, `${report.reportTitle}.pdf`);
      addToast({
        type: 'success',
        title: 'PDF Downloaded',
        message: `${filename} downloaded securely from the server.`,
      });
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Failed to download PDF report.' });
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePreview = async (report) => {
    setLoadingPreview(true);
    setPreviewReport(report);
    try {
      const detail = await fetchReportById(report.id);
      if (detail) setPreviewReport(detail);
    } catch {
      // Keep summary preview if detail fetch fails
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      await deleteReportById(deleteTarget.id);
      setReports((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      addToast({
        type: 'info',
        title: 'Report Deleted',
        message: `${deleteTarget.reportTitle} removed from PostgreSQL.`,
      });
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Failed to delete report.' });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2 flex-wrap">
            <span>Legal Audit Reports</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-normal bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              Server PDF • ReportLab
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Generate, store, preview, and download multi-page PDF audit and contract comparison reports from PostgreSQL.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={openGenerateModal}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          Generate New Report
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reports by title or document..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Report Types</option>
          <option value="document_audit">Document Audit Reports</option>
          <option value="contract_comparison">Contract Comparison Reports</option>
        </select>
      </Card>

      {/* Reports Table */}
      {loading ? (
        <Card className="p-12 flex items-center justify-center gap-3 text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
          <span>Loading saved legal reports...</span>
        </Card>
      ) : filteredReports.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title="No reports generated yet"
          description="Generate a professional PDF report from any completed AI document analysis or contract comparison."
          actionLabel="Generate Report"
          onAction={openGenerateModal}
        />
      ) : (
        <Card className="p-0 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Report Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Generated</th>
                  <th className="py-3 px-4">Key Metric</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReports.map((report) => {
                  const isComparison = report.reportType === 'contract_comparison';
                  return (
                    <tr
                      key={report.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            {isComparison ? (
                              <GitCompare className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-xs">
                              {report.reportTitle}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              PDF • {formatFileSize(report.fileSizeBytes)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {isComparison ? 'Comparison' : 'Audit'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium truncate max-w-[200px]">
                        {report.documentName}
                      </td>

                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                        {formatDateShort(report.createdAt)}
                      </td>

                      <td className="py-3.5 px-4">
                        {isComparison ? (
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {report.totalChanges ?? 0} change(s)
                          </span>
                        ) : report.riskScore !== null ? (
                          <div className="flex items-center gap-2">
                            <RiskBadge level={report.riskLevel || 'low'} size="sm" />
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                              {report.riskScore}/100
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">N/A</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePreview(report)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Preview Report"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownload(report)}
                            disabled={downloadingId === report.id}
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950 disabled:opacity-50"
                            title="Download PDF"
                          >
                            {downloadingId === report.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(report)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Delete Report"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Generate New Report Modal */}
      <Modal
        isOpen={showGenModal}
        onClose={() => !generating && setShowGenModal(false)}
        title="Generate Professional PDF Report"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              Report Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGenType('document_audit')}
                className={`p-2.5 rounded-xl border text-left font-semibold transition-colors ${
                  genType === 'document_audit'
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Document Audit Report
              </button>
              <button
                type="button"
                onClick={() => setGenType('contract_comparison')}
                className={`p-2.5 rounded-xl border text-left font-semibold transition-colors ${
                  genType === 'contract_comparison'
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Contract Comparison Report
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              {genType === 'document_audit' ? 'Select Completed Analysis' : 'Select Saved Comparison'}
            </label>
            <select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {genType === 'document_audit' ? (
                analyses.length === 0 ? (
                  <option value="">No completed analyses available</option>
                ) : (
                  analyses.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.fileName} — {a.riskScore?.total ?? 'N/A'}/100 ({formatDateShort(a.uploadedAt)})
                    </option>
                  ))
                )
              ) : comparisons.length === 0 ? (
                <option value="">No completed comparisons available</option>
              ) : (
                comparisons.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.comparisonTitle} — {c.counts?.total_changes ?? 0} changes
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300 block">
              Custom Report Title (optional)
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Leave blank to auto-generate title"
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowGenModal(false)} disabled={generating}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={generating}
              disabled={!selectedSourceId}
              onClick={handleGenerateSubmit}
            >
              Generate PDF Report
            </Button>
          </div>
        </div>
      </Modal>

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        title="Report Executive Preview"
        maxWidth="max-w-xl"
      >
        {previewReport && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-400 text-sm">{previewReport.reportTitle}</span>
                <span className="text-[10px] font-mono uppercase bg-slate-800 px-2 py-0.5 rounded">
                  {previewReport.reportType === 'contract_comparison' ? 'Comparison PDF' : 'Audit PDF'}
                </span>
              </div>
              <p className="text-slate-300">Source: {previewReport.documentName}</p>
              <p className="text-[11px] text-slate-400">
                Generated: {formatDateShort(previewReport.createdAt)} • {formatFileSize(previewReport.fileSizeBytes)}
              </p>
            </div>

            {loadingPreview ? (
              <div className="flex items-center justify-center py-6 gap-2 text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                <span>Loading snapshot...</span>
              </div>
            ) : (
              previewReport.reportData?.summary && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">Executive Summary</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {previewReport.reportData.summary}
                  </p>
                </div>
              )
            )}

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPreviewReport(null)}>
                Close
              </Button>
              <Button
                variant="accent"
                size="sm"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => handleDownload(previewReport)}
              >
                Download PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Report Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Delete <strong>{deleteTarget?.reportTitle}</strong> and its stored PDF file permanently?
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
              Delete Report
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
