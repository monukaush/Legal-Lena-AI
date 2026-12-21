import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  Search,
  Filter,
  ArrowUpDown,
  Download,
  Trash2,
  Eye,
  Info,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  MoreVertical,
  GitCompare,
  ScanText,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { formatDateShort, formatFileSize } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import RiskBadge from '../components/ui/RiskBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

const CATEGORIES = [
  'All Categories',
  'Employment Agreement',
  'Rental Agreement',
  'Non-Disclosure Agreement',
  'Commercial Lease Agreement',
  'Business Contract',
  'Service Agreement',
];

const RISK_FILTERS = ['All Risk Levels', 'High Risk (>60)', 'Medium Risk (31-60)', 'Low Risk (≤30)'];

export default function DocumentsPage() {
  const { documents, deleteDocument } = useDocuments();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedRisk, setSelectedRisk] = useState('All Risk Levels');
  const [sortBy, setSortBy] = useState('date-desc'); // date-desc, date-asc, score-desc, score-asc
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);

  // Filter & Sort
  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      // Search filter
      const matchesSearch =
        search.trim() === '' ||
        doc.fileName.toLowerCase().includes(search.toLowerCase()) ||
        doc.documentType.toLowerCase().includes(search.toLowerCase());

      // Category filter
      const matchesCategory =
        selectedCategory === 'All Categories' || doc.documentType === selectedCategory;

      // Risk filter
      let matchesRisk = true;
      const score = doc.riskScore.total;
      if (selectedRisk === 'High Risk (>60)') matchesRisk = !doc.requiresOcr && score > 60;
      else if (selectedRisk === 'Medium Risk (31-60)') matchesRisk = !doc.requiresOcr && score > 30 && score <= 60;
      else if (selectedRisk === 'Low Risk (≤30)') matchesRisk = !doc.requiresOcr && score <= 30;

      return matchesSearch && matchesCategory && matchesRisk;
    }).sort((a, b) => {
      if (sortBy === 'date-desc') return new Date(b.uploadedAt) - new Date(a.uploadedAt);
      if (sortBy === 'date-asc') return new Date(a.uploadedAt) - new Date(b.uploadedAt);
      if (sortBy === 'score-desc') return b.riskScore.total - a.riskScore.total;
      if (sortBy === 'score-asc') return a.riskScore.total - b.riskScore.total;
      return 0;
    });
  }, [documents, search, selectedCategory, selectedRisk, sortBy]);

  // Pagination
  const totalPages = Math.ceil(filteredDocuments.length / pageSize) || 1;
  const paginatedDocs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredDocuments.slice(start, start + pageSize);
  }, [filteredDocuments, page, pageSize]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteDocument(deleteTarget.id);
    addToast({
      type: 'info',
      title: 'Document Removed',
      message: `${deleteTarget.fileName} and its stored file data have been removed.`,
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
        message: `PDF audit brief for ${doc.fileName} generated successfully.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Generation Failed',
        message: 'Could not generate client-side PDF. Please retry.',
      });
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Documents Repository
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage, search, and audit all uploaded legal instruments and covenants.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              placeholder="Search contracts by name..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Risk Level Filter */}
          <div>
            <select
              value={selectedRisk}
              onChange={(e) => {
                setSelectedRisk(e.target.value);
                setPage(1);
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {RISK_FILTERS.map((rf) => (
                <option key={rf} value={rf}>
                  {rf}
                </option>
              ))}
            </select>
          </div>

          {/* Sorting */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="date-desc">Sort by: Date (Newest first)</option>
              <option value="date-asc">Sort by: Date (Oldest first)</option>
              <option value="score-desc">Sort by: Risk Score (Highest first)</option>
              <option value="score-asc">Sort by: Risk Score (Lowest first)</option>
            </select>
          </div>
        </div>

        {/* Filter count summary */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            Showing <strong>{filteredDocuments.length}</strong> of <strong>{documents.length}</strong> legal instruments
          </span>
          {(search || selectedCategory !== 'All Categories' || selectedRisk !== 'All Risk Levels') && (
            <button
              onClick={() => {
                setSearch('');
                setSelectedCategory('All Categories');
                setSelectedRisk('All Risk Levels');
                setSortBy('date-desc');
                setPage(1);
              }}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
            >
              Reset Filters
            </button>
          )}
        </div>
      </Card>

      {/* Documents Table */}
      {paginatedDocs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No contracts found"
          description={
            search || selectedCategory !== 'All Categories'
              ? 'No documents matched your specific filter criteria.'
              : 'You have not uploaded any agreements yet.'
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
                  <th className="py-3 px-4">Document Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Upload Date</th>
                  <th className="py-3 px-4">Risk Level</th>
                  <th className="py-3 px-4">Risk Score</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                    onClick={() => navigate(`/analysis/${doc.id}`)}
                  >
                    {/* Name */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate max-w-xs">
                            {doc.fileName}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {doc.pageCount} Pages • {formatFileSize(doc.fileSize || 1024 * 320)}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium">
                      {doc.documentType}
                    </td>

                    {/* Upload Date */}
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                      {formatDateShort(doc.uploadedAt)}
                    </td>

                    {/* Risk Level */}
                    <td className="py-3.5 px-4">
                      {doc.requiresOcr ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60">
                          Pending OCR
                        </span>
                      ) : (
                        <RiskBadge level={doc.riskScore.level} size="sm" />
                      )}
                    </td>

                    {/* Risk Score */}
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-800 dark:text-slate-200">
                      {doc.requiresOcr ? (
                        <span className="text-slate-400 font-normal text-[11px]">—</span>
                      ) : (
                        <>
                          <span className={doc.riskScore.total > 60 ? 'text-rose-600 dark:text-rose-400' : doc.riskScore.total > 30 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                            {doc.riskScore.total}
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">/100</span>
                        </>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {doc.requiresOcr ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          <ScanText className="w-3.5 h-3.5" />
                          <span>OCR Required</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{doc.isDemoAnalysis ? 'Demo Screened' : 'Audited'}</span>
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(doc)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View Document Details"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleDownloadReport(doc, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Download PDF Report"
                        >
                          <Download className="w-3.5 h-3.5" />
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
                Page {page} of {totalPages}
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
        onClose={() => setDeleteTarget(null)}
        title="Confirm Document Deletion"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to delete{' '}
            <strong className="text-slate-900 dark:text-white font-semibold">
              {deleteTarget?.fileName}
            </strong>
            ? This will remove its clause extractions and analysis history from your browser.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
              Delete Instrument
            </Button>
          </div>
        </div>
      </Modal>

      {/* Document Details Modal */}
      <Modal
        isOpen={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Contract Metadata & Parameters"
      >
        {detailTarget && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div>
                <span className="text-slate-400">File Name:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                  {detailTarget.fileName}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Category:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {detailTarget.documentType}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Upload Date:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {formatDateShort(detailTarget.uploadedAt)}
                </p>
              </div>
              <div>
                <span className="text-slate-400">Risk Score:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {detailTarget.riskScore.total}/100 ({detailTarget.riskScore.level.toUpperCase()})
                </p>
              </div>
              <div>
                <span className="text-slate-400">Extracted Clauses:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {detailTarget.clauses?.length || 0} Clauses
                </p>
              </div>
              <div>
                <span className="text-slate-400">Indian Law References:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {detailTarget.indianLaw?.length || 0} Statutory Sections
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDownloadReport(detailTarget)}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Download PDF
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDetailTarget(null);
                  navigate(`/analysis/${detailTarget.id}`);
                }}
              >
                Open Full Audit
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
