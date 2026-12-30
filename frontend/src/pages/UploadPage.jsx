import React, { useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  ArrowRight,
  Scale,
  Lock,
  Plus,
  PlayCircle,
  Trash2,
  Info,
  Sparkles,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  validateDocumentFile,
  detectDuplicateFile,
  detectDocumentCategory,
} from '../services/documentService';
import { analyzeDocumentById } from '../services/analysisService';
import { FILE_CONSTRAINTS } from '../services/apiConfig';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import UploadProgressList from '../components/upload/UploadProgressList';
import DocumentProcessingStage from '../components/upload/DocumentProcessingStage';

const CATEGORIES = [
  'Employment Agreement',
  'Rental Agreement',
  'Non-Disclosure Agreement',
  'Business Contract',
  'Service Agreement',
  'Partnership Agreement',
  'Other',
];

const ANALYSIS_OPTIONS = [
  { id: 'opt_complete', label: 'Complete Legal Analysis' },
  { id: 'opt_risk', label: 'Risk Detection' },
  { id: 'opt_missing', label: 'Missing Clause Detection' },
  { id: 'opt_indian', label: 'Indian Legal Context Analysis' },
];

export default function UploadPage() {
  const [queue, setQueue] = useState([]);
  const [selectedOptions, setSelectedOptions] = useState({
    opt_complete: true,
    opt_risk: true,
    opt_missing: true,
    opt_indian: true,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [dropPulse, setDropPulse] = useState(false);
  const [inspectedQueueId, setInspectedQueueId] = useState(null);
  const [analyzingDocId, setAnalyzingDocId] = useState(null);

  const fileInputRef = useRef(null);
  const { documents, uploadDocument, fetchDocumentText } = useDocuments();
  const { addToast } = useToast();
  const prefersReducedMotion = useReducedMotion();
  const navigate = useNavigate();

  const appendFilesToQueue = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const newItems = [];
    const skippedReasons = [];

    for (const file of incoming) {
      const validation = validateDocumentFile(file);
      if (!validation.valid) {
        skippedReasons.push(`${file.name}: ${validation.error}`);
        continue;
      }

      const dupCheck = detectDuplicateFile(file, [...queue, ...newItems], documents);
      if (dupCheck.isDuplicate) {
        skippedReasons.push(`${file.name}: ${dupCheck.reason}`);
        continue;
      }

      const defaultTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

      newItems.push({
        queueId: 'q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
        file,
        title: defaultTitle || file.name,
        category: detectDocumentCategory(file.name),
        status: 'ready', // ready | processing | completed | ocr_required | error
        uploadStatus: 'Staged',
        processingStatus: 'Pending',
        analysisStatus: 'Ready after upload',
        progress: 0,
        stageMessage: 'Ready to upload to Legal Lena AI backend',
        previewSnippet: '',
        extractedSections: [],
        wordCount: 0,
        pageCount: 0,
        sectionCount: 0,
        error: null,
        resultDocId: null,
        resultAnalysisId: null,
      });
    }

    if (newItems.length > 0) {
      setQueue((prev) => [...prev, ...newItems]);
      setInspectedQueueId(newItems[0].queueId);
      setDropPulse(true);
      setTimeout(() => setDropPulse(false), 700);
      addToast({
        type: 'success',
        title: `${newItems.length} File${newItems.length > 1 ? 's' : ''} Added`,
        message: 'Appended to queue and validated for upload.',
      });
    }

    if (skippedReasons.length > 0) {
      addToast({
        type: 'warning',
        title: `${skippedReasons.length} File${skippedReasons.length > 1 ? 's' : ''} Skipped`,
        message: skippedReasons[0],
        duration: 5500,
      });
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      appendFilesToQueue(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files?.length) {
      appendFilesToQueue(e.target.files);
    }
    e.target.value = '';
  };

  const updateQueueItem = (queueId, patch) => {
    setQueue((prev) => prev.map((item) => (item.queueId === queueId ? { ...item, ...patch } : item)));
  };

  const handleRemoveItem = (queueId) => {
    setQueue((prev) => prev.filter((item) => item.queueId !== queueId));
  };

  const handleCategoryChange = (queueId, category) => {
    updateQueueItem(queueId, { category });
  };

  const toggleOption = (id) => {
    setSelectedOptions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const processSingleItem = async (item) => {
    setInspectedQueueId(item.queueId);
    updateQueueItem(item.queueId, {
      status: 'processing',
      uploadStatus: 'Uploading...',
      processingStatus: 'Queued on Server',
      analysisStatus: 'Pending',
      progress: 5,
      stageMessage: 'Uploading file to secure Django storage...',
      previewSnippet: '',
      extractedSections: [],
      error: null,
    });

    try {
      const { document: doc, message } = await uploadDocument(item.file, {
        title: item.title,
        onProgress: (percent) => {
          const scaled = Math.min(80, Math.max(5, Math.round(percent * 0.8)));
          updateQueueItem(item.queueId, {
            progress: scaled,
            uploadStatus: percent < 100 ? `Uploading (${percent}%)` : 'Uploaded',
            processingStatus: percent < 100 ? 'Waiting for upload' : 'Extracting Text',
            stageMessage:
              percent < 100
                ? `Uploading document (${percent}%)...`
                : 'Validating file integrity & extracting text on server...',
          });
        },
      });

      if (!doc) {
        throw new Error('Server did not return uploaded document metadata.');
      }

      if (doc.extractionStatus === 'ocr_required') {
        updateQueueItem(item.queueId, {
          status: 'ocr_required',
          uploadStatus: 'Stored Securely',
          processingStatus: 'OCR Required',
          analysisStatus: 'Blocked (OCR Needed)',
          progress: 50,
          stageMessage: 'Scanned PDF detected — OCR required',
          previewSnippet: '',
          extractedSections: [],
          wordCount: 0,
          pageCount: doc.pageCount || 1,
          error: doc.extractionError || message,
          resultDocId: doc.id,
        });
        addToast({
          type: 'warning',
          title: 'OCR Required',
          message: `${item.file.name} appears to be a scanned PDF with insufficient extractable text.`,
        });
        return doc;
      }

      if (doc.extractionStatus === 'failed') {
        updateQueueItem(item.queueId, {
          status: 'error',
          uploadStatus: 'Stored Securely',
          processingStatus: 'Extraction Failed',
          analysisStatus: 'Unavailable',
          progress: 0,
          stageMessage: 'Text extraction failed on server',
          previewSnippet: '',
          extractedSections: [],
          pageCount: doc.pageCount || 0,
          error: doc.extractionError || message,
          resultDocId: doc.id,
        });
        addToast({
          type: 'warning',
          title: 'Uploaded with Extraction Error',
          message: doc.extractionError || 'Text could not be extracted from this file.',
        });
        return doc;
      }

      // Fetch real extracted text preview from PostgreSQL
      let snippet = '';
      try {
        const textData = await fetchDocumentText(doc.id);
        snippet = (textData?.extracted_text || '').slice(0, 420);
      } catch {
        snippet = '';
      }

      updateQueueItem(item.queueId, {
        status: 'completed',
        uploadStatus: 'Stored Securely',
        processingStatus: `Extracted (${doc.pageCount} pg)`,
        analysisStatus: 'Ready for AI Analysis',
        progress: 100,
        stageMessage: `Extracted ${doc.wordCount || 0} words across ${doc.pageCount || 1} page(s)`,
        previewSnippet: snippet,
        extractedSections: [],
        wordCount: doc.wordCount || 0,
        pageCount: doc.pageCount || 1,
        sectionCount: 0,
        resultDocId: doc.id,
      });

      return doc;
    } catch (err) {
      updateQueueItem(item.queueId, {
        status: 'error',
        uploadStatus: 'Failed',
        processingStatus: 'Validation / Upload Error',
        analysisStatus: 'Aborted',
        progress: 0,
        stageMessage: 'Upload failed',
        previewSnippet: '',
        extractedSections: [],
        error: err?.message || 'Unable to upload or extract text from this document.',
      });
      addToast({
        type: 'error',
        title: 'Upload Failed',
        message: `${item.file.name}: ${err?.message || 'Request rejected by server.'}`,
      });
      return null;
    }
  };

  const handleOpenOrRunAnalysis = async (docId) => {
    if (!docId || analyzingDocId) return;
    const queueItem = queue.find((q) => String(q.resultDocId) === String(docId));
    if (queueItem?.resultAnalysisId) {
      navigate(`/analysis/${queueItem.resultAnalysisId}`);
      return;
    }
    if (queueItem?.status === 'ocr_required') {
      navigate('/documents');
      return;
    }

    setAnalyzingDocId(docId);
    if (queueItem) {
      updateQueueItem(queueItem.queueId, {
        analysisStatus: 'Analyzing with Gemini...',
        stageMessage: 'Running preliminary AI legal screening on Django backend...',
      });
    }

    try {
      const { analysis, message } = await analyzeDocumentById(docId);
      if (queueItem) {
        updateQueueItem(queueItem.queueId, {
          analysisStatus:
            analysis?.analysisStatus === 'not_applicable' ? 'Non-Legal Document' : 'AI Analyzed',
          resultAnalysisId: analysis?.id || null,
          stageMessage: message,
        });
      }
      addToast({
        type: analysis?.analysisStatus === 'not_applicable' ? 'info' : 'success',
        title: analysis?.analysisStatus === 'not_applicable' ? 'Document Screened' : 'AI Analysis Complete',
        message,
      });
      if (analysis?.id) {
        navigate(`/analysis/${analysis.id}`);
      }
    } catch (err) {
      const msg = err?.message || 'Unable to run AI analysis on this document.';
      if (queueItem) {
        updateQueueItem(queueItem.queueId, {
          analysisStatus: 'Analysis Failed',
          stageMessage: msg,
        });
      }
      addToast({ type: 'error', title: 'Analysis Failed', message: msg });
    } finally {
      setAnalyzingDocId(null);
    }
  };

  const handleAnalyzeSingle = async (queueId) => {
    const item = queue.find((q) => q.queueId === queueId);
    if (!item || item.status === 'processing') return;
    await processSingleItem(item);
  };

  const handleBatchAnalyze = async () => {
    const pendingItems = queue.filter((q) => q.status === 'ready' || q.status === 'error');
    if (pendingItems.length === 0) {
      addToast({
        type: 'info',
        message: 'No pending files to upload. Add more files or open your repository.',
      });
      return;
    }

    setIsBatchRunning(true);
    let successCount = 0;

    for (const item of pendingItems) {
      const res = await processSingleItem(item);
      if (res) successCount += 1;
    }

    setIsBatchRunning(false);
    addToast({
      type: successCount > 0 ? 'success' : 'error',
      title: 'Upload Processing Finished',
      message: `Processed ${successCount} of ${pendingItems.length} document(s).`,
    });
  };

  const activeStageItem = useMemo(() => {
    if (queue.length === 0) return null;
    const processingItem = queue.find((q) => q.status === 'processing');
    if (processingItem) return processingItem;
    const inspected = queue.find((q) => q.queueId === inspectedQueueId);
    return inspected || queue[queue.length - 1];
  }, [queue, inspectedQueueId]);

  const pendingCount = queue.filter((q) => q.status === 'ready' || q.status === 'error').length;
  const completedCount = queue.filter((q) => q.status === 'completed' || q.status === 'ocr_required').length;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Upload &amp; Extract Contracts
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Upload PDF, DOCX, or TXT legal documents to secure Django storage for server-side validation and text extraction.
          </p>
        </div>

        {queue.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBatchRunning}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add More Files
          </Button>
        )}
      </div>

      {/* Main Drag-and-Drop Zone */}
      <Card className="p-6 space-y-6">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative overflow-hidden flex flex-col items-center justify-center p-8 sm:p-10 rounded-2xl border-2 border-dashed transition-all duration-300 text-center cursor-pointer group ${
            isDragging
              ? 'border-purple-500 bg-gradient-to-br from-indigo-50/80 via-purple-50/60 to-amber-50/40 dark:from-indigo-950/60 dark:via-purple-950/40 dark:to-slate-900 ring-4 ring-purple-500/15 scale-[1.01]'
              : dropPulse
              ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/25 ring-4 ring-emerald-500/15'
              : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/50 dark:bg-slate-900/30'
          }`}
        >
          {isDragging && !prefersReducedMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 h-10 animate-lena-scan"
            >
              <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
            </div>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInputChange}
            accept={FILE_CONSTRAINTS.supportedExtensions.join(',')}
            multiple
            className="hidden"
          />

          <div className="relative z-10 space-y-3 max-w-md">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-sm border transition-transform duration-300 ${
                isDragging
                  ? 'bg-gradient-to-tr from-indigo-600 to-purple-600 border-amber-400/60 text-amber-300 -translate-y-1 scale-110 shadow-lg shadow-purple-500/25'
                  : 'bg-indigo-50 dark:bg-indigo-950/80 border-indigo-200/80 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 group-hover:-translate-y-0.5 group-hover:scale-105'
              }`}
            >
              {isDragging ? <Sparkles className="w-7 h-7" /> : <UploadCloud className="w-7 h-7" />}
            </div>

            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
                {isDragging ? (
                  <span className="text-indigo-600 dark:text-amber-300">
                    Release to stage contract(s) for upload
                  </span>
                ) : (
                  <>
                    Drag and drop contracts here, or{' '}
                    <span className="text-indigo-600 dark:text-indigo-400 hover:underline">
                      Browse Files
                    </span>
                  </>
                )}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supported: <strong>PDF, DOCX, TXT</strong> (Max {FILE_CONSTRAINTS.maxSizeLabel} per file • Actual file contents verified on server)
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-slate-400">
              <Lock className="w-3.5 h-3.5 text-emerald-500" />
              <span>Authenticated JWT upload • Private per-user media storage • PostgreSQL metadata</span>
            </div>
          </div>
        </div>

        {/* Live Document Extraction & Processing Stage */}
        {activeStageItem && (
          <DocumentProcessingStage
            activeItem={activeStageItem}
            queue={queue}
            analyzingDocId={analyzingDocId}
            onSelectInspect={(qId) => setInspectedQueueId(qId)}
            onOpenAnalysis={handleOpenOrRunAnalysis}
          />
        )}

        {/* Upload Queue & Batch Processing Interface */}
        {queue.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Document Queue ({queue.length} file{queue.length > 1 ? 's' : ''})
                {completedCount > 0 && (
                  <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                    • {completedCount} Processed
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={isBatchRunning}
                  onClick={() => setQueue([])}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  Clear Queue
                </Button>
                <Button
                  variant="accent"
                  size="sm"
                  disabled={pendingCount === 0 || isBatchRunning}
                  isLoading={isBatchRunning}
                  onClick={handleBatchAnalyze}
                  leftIcon={<PlayCircle className="w-4 h-4" />}
                >
                  {isBatchRunning
                    ? 'Uploading Batch...'
                    : `Upload ${pendingCount > 1 ? `All (${pendingCount})` : 'Document'}`}
                </Button>
              </div>
            </div>

            <UploadProgressList
              items={queue}
              categories={CATEGORIES}
              isBatchRunning={isBatchRunning}
              analyzingDocId={analyzingDocId}
              selectedInspectId={activeStageItem?.queueId}
              onInspectItem={(qId) => setInspectedQueueId(qId)}
              onRemove={handleRemoveItem}
              onCategoryChange={handleCategoryChange}
              onAnalyzeSingle={handleAnalyzeSingle}
              onOpenAnalysis={handleOpenOrRunAnalysis}
            />
          </div>
        )}

        {/* Analysis Scope Info */}
        <div className="space-y-2 pt-2">
          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
            AI Analysis Screening Scope
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {ANALYSIS_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className={`flex items-start gap-2 p-2.5 rounded-xl border transition-colors cursor-pointer select-none ${
                  selectedOptions[opt.id]
                    ? 'bg-indigo-50/40 border-indigo-200 dark:bg-indigo-950/30 dark:border-indigo-800'
                    : 'border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={!!selectedOptions[opt.id]}
                  onChange={() => toggleOption(opt.id)}
                  disabled={isBatchRunning}
                  className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                  {opt.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Honest Status Notice + Bottom Action */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              Text extraction runs live on the Django backend via <strong>PyMuPDF</strong> (PDF), <strong>python-docx</strong> (DOCX), and strict UTF-8 decoding (TXT). Scanned PDFs are flagged as <strong>OCR Required</strong>.
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/documents')}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Open Repository
            </Button>
            <Button
              variant="accent"
              size="md"
              disabled={pendingCount === 0 || isBatchRunning}
              isLoading={isBatchRunning}
              onClick={handleBatchAnalyze}
              rightIcon={<Scale className="w-4 h-4" />}
            >
              {pendingCount > 1 ? `Upload & Extract (${pendingCount})` : 'Upload & Extract'}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
