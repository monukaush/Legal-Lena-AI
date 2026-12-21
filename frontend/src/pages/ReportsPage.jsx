import React, { useState, useEffect, useMemo } from 'react';
import {
  FileCheck2,
  Search,
  Download,
  Trash2,
  Eye,
  FileText,
  Calendar,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import {
  getGeneratedReports,
  saveGeneratedReport,
  deleteReportById,
} from '../services/reportsService';
import { formatDateShort, formatFileSize } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [previewReport, setPreviewReport] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { documents, getDocument } = useDocuments();
  const { addToast } = useToast();

  const loadReports = () => {
    const list = getGeneratedReports();
    setReports(list);
  };

  useEffect(() => {
    loadReports();
  }, [documents]);

  const analyzableDocs = useMemo(
    () => documents.filter((d) => !d.requiresOcr && d.extractionStatus !== 'error'),
    [documents]
  );

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      const q = search.toLowerCase();
      return (
        r.reportName.toLowerCase().includes(q) ||
        r.documentName.toLowerCase().includes(q) ||
        (r.documentType || '').toLowerCase().includes(q)
      );
    });
  }, [reports, search]);

  const handleDownload = (report) => {
    const doc = getDocument(report.documentId);
    if (doc) {
      try {
        generatePdfReport(doc);
        addToast({
          type: 'success',
          title: 'Report Downloaded',
          message: `${report.reportName} saved to your device.`,
        });
      } catch {
        addToast({ type: 'error', message: 'Failed to generate PDF download.' });
      }
    } else {
      addToast({
        type: 'error',
        title: 'Source Document Unavailable',
        message: 'The original document for this report was deleted from your repository.',
      });
    }
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    deleteReportById(deleteTarget.id);
    setReports((prev) => prev.filter((r) => r.id !== deleteTarget.id));
    addToast({
      type: 'info',
      title: 'Report Removed',
      message: `${deleteTarget.reportName} deleted from report register.`,
    });
    setDeleteTarget(null);
  };

  const handleGenerateNewForDoc = (doc) => {
    try {
      generatePdfReport(doc);
      const newRep = {
        id: `rep-${Date.now()}`,
        reportName: `${doc.fileName.replace(/\.[^/.]+$/, '')}_Audit_Brief.pdf`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentType: doc.documentType,
        generatedDate: new Date().toISOString(),
        riskScore: doc.riskScore.total,
        riskLevel: doc.riskScore.level,
        reportFormat: 'PDF',
        fileSizeBytes: 1024 * 185,
      };
      saveGeneratedReport(newRep);
      loadReports();
      addToast({
        type: 'success',
        title: 'New Report Generated',
        message: `${newRep.reportName} added to repository.`,
      });
    } catch {
      addToast({ type: 'error', message: 'Could not generate report.' });
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span>Generated Legal Reports</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Downloadable audit briefs and executive risk evaluations exported directly in your browser.
          </p>
        </div>

        {analyzableDocs.length > 0 && (
          <Button
            variant="accent"
            size="sm"
            onClick={() => handleGenerateNewForDoc(analyzableDocs[0])}
            rightIcon={<Sparkles className="w-4 h-4" />}
          >
            Generate Latest Brief
          </Button>
        )}
      </div>

      {/* Search & Filter */}
      <Card className="p-4">
        <div className="relative text-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search generated reports..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </Card>

      {/* Reports Table */}
      {filteredReports.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title="No reports generated yet"
          description="Generate a PDF audit brief from any document analysis or using the button above."
          actionLabel="Generate Report"
          onAction={() => analyzableDocs[0] && handleGenerateNewForDoc(analyzableDocs[0])}
        />
      ) : (
        <Card className="p-0 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Report Name</th>
                  <th className="py-3 px-4">Source Contract</th>
                  <th className="py-3 px-4">Generated Date</th>
                  <th className="py-3 px-4">Risk Rating</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReports.map((report) => (
                  <tr
                    key={report.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <FileCheck2 className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-xs">
                            {report.reportName}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatFileSize(report.fileSizeBytes)}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium">
                      {report.documentName}
                    </td>

                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                      {formatDateShort(report.generatedDate)}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <RiskBadge level={report.riskLevel} size="sm" />
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                          {report.riskScore}/100
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                        {report.reportFormat}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewReport(report)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Preview Report Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(report)}
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950"
                          title="Download PDF File"
                        >
                          <Download className="w-4 h-4" />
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
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Report Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to remove{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {deleteTarget?.reportName}
            </strong>
            ? You can regenerate it anytime from the analysis page.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
              Delete Report Record
            </Button>
          </div>
        </div>
      </Modal>

      {/* Report Preview Modal */}
      <Modal
        isOpen={!!previewReport}
        onClose={() => setPreviewReport(null)}
        title="Report Executive Preview"
        maxWidth="max-w-xl"
      >
        {previewReport && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-400 text-sm">{previewReport.reportName}</span>
                <span className="text-[10px] font-mono uppercase bg-slate-800 px-2 py-0.5 rounded">
                  Format: {previewReport.reportFormat}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Source Document: <strong>{previewReport.documentName}</strong> ({previewReport.documentType})
              </p>
              <div className="flex items-center gap-3 pt-2 text-[11px] text-slate-400">
                <span>Audited Score: {previewReport.riskScore}/100</span>
                <span>•</span>
                <span>Generated: {formatDateShort(previewReport.generatedDate)}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">Included Report Sections:</p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <li>Automated Screening Indicator & Risk Methodology</li>
                <li>Executive Contract Summary & Key Observations</li>
                <li>High & Medium Risk Clauses with Legal Impact Analysis</li>
                <li>Missing Contractual Safeguards & Recommended Direction</li>
                <li>Indian Contract Act 1872 & Arbitration Act 1996 Citations</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setPreviewReport(null)}>
                Close Preview
              </Button>
              <Button
                variant="accent"
                size="sm"
                onClick={() => {
                  handleDownload(previewReport);
                  setPreviewReport(null);
                }}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Download PDF File
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
