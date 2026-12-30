import React from 'react';
import {
  FileText,
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Play,
  Eye,
  ScanText,
} from 'lucide-react';
import { formatFileSize } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import Button from '../ui/Button';

const STATUS_BADGE = {
  ready: {
    label: 'Ready',
    classes: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  processing: {
    label: 'Processing',
    classes: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  },
  completed: {
    label: 'Completed',
    classes: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  ocr_required: {
    label: 'OCR Required',
    classes: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  error: {
    label: 'Failed',
    classes: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  },
};

function getFriendlyType(file) {
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'PDF Document';
  if (name.endsWith('.docx')) return 'Word (.DOCX)';
  if (name.endsWith('.txt')) return 'Plain Text (.TXT)';
  return file?.type || 'Document';
}

/**
 * Reusable queue list displaying per-file upload, extraction, and analysis status,
 * progress bars, individual Analyze buttons, and removal controls.
 */
export default function UploadProgressList({
  items = [],
  categories = [],
  isBatchRunning = false,
  analyzingDocId = null,
  selectedInspectId = null,
  onInspectItem,
  onRemove,
  onCategoryChange,
  onAnalyzeSingle,
  onOpenAnalysis,
}) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const badge = STATUS_BADGE[item.status] || STATUS_BADGE.ready;
        const isProcessing = item.status === 'processing';
        const isDone = item.status === 'completed' || item.status === 'ocr_required';
        const isOcr = item.status === 'ocr_required';
        const isError = item.status === 'error';
        const isInspected = selectedInspectId === item.queueId;

        return (
          <div
            key={item.queueId}
            onClick={() => onInspectItem?.(item.queueId)}
            style={{ animationDelay: `${Math.min(idx, 5) * 60}ms` }}
            className={cn(
              'relative p-4 rounded-xl border bg-white dark:bg-slate-900 transition-all space-y-3 animate-lena-fade-up overflow-hidden',
              onInspectItem && 'cursor-pointer',
              isInspected && 'ring-1 ring-indigo-500/60',
              isError
                ? 'border-rose-300 dark:border-rose-800'
                : isOcr
                ? 'border-amber-300 dark:border-amber-800'
                : item.status === 'completed'
                ? 'border-emerald-300/80 dark:border-emerald-800/80'
                : isProcessing
                ? 'border-purple-400/80 dark:border-purple-500/60 shadow-sm shadow-purple-500/10'
                : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
            )}
          >
            {/* Top Row: File Name, Meta, Category, Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  {isProcessing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : item.status === 'ocr_required' ? (
                    <ScanText className="w-5 h-5 text-amber-500" />
                  ) : item.status === 'error' ? (
                    <AlertCircle className="w-5 h-5 text-rose-500" />
                  ) : item.status === 'completed' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  ) : (
                    <FileText className="w-5 h-5" />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate max-w-xs sm:max-w-sm">
                      {item.file.name}
                    </p>
                    <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold', badge.classes)}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{formatFileSize(item.file.size)}</span>
                    <span>•</span>
                    <span>{getFriendlyType(item.file)}</span>
                    <span>•</span>
                    <span>
                      Upload: <strong className="text-slate-700 dark:text-slate-300">{item.uploadStatus}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Extraction: <strong className="text-slate-700 dark:text-slate-300">{item.processingStatus}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Analysis: <strong className="text-slate-700 dark:text-slate-300">{item.analysisStatus}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Controls */}
              <div
                className="flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <select
                  value={item.category}
                  disabled={isProcessing || isBatchRunning || isDone}
                  onChange={(e) => onCategoryChange(item.queueId, e.target.value)}
                  aria-label={`Category for ${item.file.name}`}
                  className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:opacity-60 max-w-[165px]"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                {!isDone && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isProcessing || isBatchRunning}
                    isLoading={isProcessing}
                    onClick={() => onAnalyzeSingle(item.queueId)}
                    leftIcon={<Play className="w-3 h-3" />}
                  >
                    Analyze
                  </Button>
                )}

                {item.resultDocId && item.status !== 'error' && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={String(analyzingDocId) === String(item.resultDocId)}
                    disabled={Boolean(analyzingDocId)}
                    onClick={() => onOpenAnalysis(item.resultDocId)}
                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                  >
                    {String(analyzingDocId) === String(item.resultDocId)
                      ? 'Analyzing...'
                      : item.resultAnalysisId
                      ? 'View Analysis'
                      : isOcr
                      ? 'Repository'
                      : 'AI Analyze'}
                  </Button>
                )}

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onRemove(item.queueId)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                  title="Remove file from queue"
                  aria-label={`Remove ${item.file.name}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Progress Bar */}
            {(isProcessing || item.progress > 0 || isError) && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    {item.stageMessage || 'Processing...'}
                  </span>
                  <span
                    className={cn(
                      'font-mono font-bold',
                      isOcr
                        ? 'text-amber-600 dark:text-amber-400'
                        : isError
                        ? 'text-rose-600 dark:text-rose-400'
                        : item.status === 'completed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    )}
                  >
                    {isOcr ? 'OCR Required' : isError ? 'Failed' : `${item.progress}%`}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all duration-300',
                      isError
                        ? 'bg-rose-500'
                        : isOcr
                        ? 'bg-amber-500'
                        : item.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-500'
                    )}
                    style={{ width: `${isError ? 100 : isOcr ? 50 : item.progress}%` }}
                  />
                </div>
              </div>
            )}

            {/* OCR Warning or Extraction Error */}
            {item.status === 'ocr_required' && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  <strong>OCR Required:</strong>{' '}
                  {(item.error || 'No extractable text layer found in this PDF. Stored securely on the backend; OCR is required for text analysis.').replace(/^OCR Required:\s*/i, '')}
                </span>
              </div>
            )}

            {item.status === 'error' && item.error && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-[11px] text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{item.error}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
