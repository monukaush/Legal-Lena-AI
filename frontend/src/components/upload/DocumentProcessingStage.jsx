import React from 'react';
import {
  FileText,
  ScanLine,
  Sparkles,
  CheckCircle2,
  ScanText,
  AlertCircle,
  Database,
  Layers,
  ShieldCheck,
  Eye,
  Cpu,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatFileSize } from '../../utils/formatters';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import Button from '../ui/Button';

function getFormatLabel(fileName = '') {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.docx')) return 'DOCX';
  if (lower.endsWith('.txt')) return 'TXT';
  return 'DOC';
}

const PIPELINE_STEPS = [
  { id: 'extract', label: 'Upload File', minPct: 20, icon: ScanLine },
  { id: 'store', label: 'Private Store', minPct: 50, icon: Database },
  { id: 'clauses', label: 'Extract Text', minPct: 80, icon: Layers },
  { id: 'screen', label: 'Ready', minPct: 100, icon: ShieldCheck },
];

/**
 * Live document extraction & processing stage connected strictly to real queue item state.
 * Displays scanning beam, real extracted text stream, extracted clause cards,
 * completion burst, or honest OCR-required / failure gates.
 */
export default function DocumentProcessingStage({
  activeItem,
  queue = [],
  analyzingDocId = null,
  onSelectInspect,
  onOpenAnalysis,
}) {
  const prefersReducedMotion = useReducedMotion();

  if (!activeItem) return null;

  const isProcessing = activeItem.status === 'processing';
  const isCompleted = activeItem.status === 'completed';
  const isOcr = activeItem.status === 'ocr_required';
  const isError = activeItem.status === 'error';
  const isReady = activeItem.status === 'ready';

  const progress = Number(activeItem.progress) || 0;
  const formatBadge = getFormatLabel(activeItem.file?.name);
  const sections = activeItem.extractedSections || [];
  const hasSnippet = Boolean(activeItem.previewSnippet && activeItem.previewSnippet.trim());

  return (
    <div
      key={activeItem.queueId}
      className={cn(
        'relative rounded-2xl overflow-hidden border bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white shadow-xl transition-all duration-300',
        isError
          ? 'border-rose-500/50'
          : isOcr
          ? 'border-amber-500/60'
          : isCompleted
          ? 'border-emerald-500/50'
          : isProcessing
          ? 'border-purple-500/60 shadow-[0_16px_50px_-16px_rgba(139,92,246,0.45)]'
          : 'border-slate-800',
        !prefersReducedMotion && 'animate-lena-fade-up'
      )}
    >
      {/* Subtle purple & gold ambient lighting */}
      <div className="pointer-events-none absolute -top-20 right-1/4 w-64 h-64 rounded-full bg-purple-600/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 left-10 w-64 h-64 rounded-full bg-amber-500/10 blur-3xl" />

      {/* Top Telemetry Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-800/90 bg-slate-900/70">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'w-2 h-2 rounded-full shrink-0',
              isProcessing
                ? 'bg-purple-400 animate-pulse'
                : isCompleted
                ? 'bg-emerald-400'
                : isOcr
                ? 'bg-amber-400'
                : isError
                ? 'bg-rose-400'
                : 'bg-slate-400'
            )}
          />
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            {isProcessing
              ? 'Live Server Extraction Pipeline'
              : isCompleted
              ? 'Upload & Extraction Complete'
              : isOcr
              ? 'OCR Gate — Action Required'
              : isError
              ? 'Upload / Extraction Halted'
              : 'Document Staged'}
          </span>
        </div>

        {/* Batch Switcher Pills when multiple files are queued */}
        {queue.length > 1 && (
          <div className="flex items-center gap-1 overflow-x-auto max-w-full no-scrollbar">
            {queue.map((q, idx) => (
              <button
                key={q.queueId}
                type="button"
                onClick={() => onSelectInspect?.(q.queueId)}
                className={cn(
                  'px-2 py-0.5 rounded text-[10px] font-mono font-semibold whitespace-nowrap border transition-colors',
                  q.queueId === activeItem.queueId
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-slate-900/80 text-slate-400 border-slate-700 hover:text-white'
                )}
              >
                #{idx + 1} {getFormatLabel(q.file?.name)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main 2-Column Responsive Stage */}
      <div className="relative z-10 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Animated Document Sheet + Scanning Beam */}
        <div className="lg:col-span-5 flex flex-col justify-between">
          <div
            className={cn(
              'relative rounded-xl bg-slate-950/90 border p-4 space-y-3 overflow-hidden h-full flex flex-col justify-between',
              isProcessing
                ? 'border-purple-400/50'
                : isOcr
                ? 'border-amber-500/40'
                : isError
                ? 'border-rose-500/40'
                : isCompleted
                ? 'border-emerald-500/40'
                : 'border-slate-800'
            )}
          >
            {/* Scanning Laser Line during active processing */}
            {isProcessing && !prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-2 right-2 h-10 z-20 animate-lena-scan"
              >
                <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_12px_rgba(251,191,36,0.95)]" />
                <div className="h-8 w-full bg-gradient-to-b from-purple-500/25 via-indigo-500/10 to-transparent" />
              </div>
            )}

            {/* Document Header */}
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border',
                  isCompleted
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : isOcr
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    : isError
                    ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    : 'bg-indigo-500/15 border-indigo-400/40 text-amber-300'
                )}
              >
                {isOcr ? (
                  <ScanText className="w-5 h-5" />
                ) : isError ? (
                  <AlertCircle className="w-5 h-5" />
                ) : isCompleted ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30">
                    {formatBadge}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {formatFileSize(activeItem.file?.size || 0)}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-bold text-white truncate mt-1">
                  {activeItem.file?.name}
                </p>
                <p className="text-[11px] text-slate-400 truncate">{activeItem.category}</p>
              </div>
            </div>

            {/* Text Extraction Stream Visualization */}
            <div className="rounded-lg bg-slate-900/80 border border-slate-800/90 p-3 space-y-2 min-h-[112px]">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold uppercase tracking-wider text-indigo-300 flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-amber-400" />
                  <span>Text Layer Stream</span>
                </span>
                {activeItem.wordCount > 0 && !isOcr && (
                  <span className="font-mono text-emerald-300">
                    {activeItem.wordCount.toLocaleString('en-IN')} words • {activeItem.pageCount} pg
                  </span>
                )}
              </div>

              {isOcr ? (
                <div className="text-[11px] text-amber-300/90 leading-relaxed flex items-start gap-2 pt-1">
                  <ScanText className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    Insufficient extractable text found. Scanned / image-based PDF stored securely; OCR is required before text analysis.
                  </span>
                </div>
              ) : isError ? (
                <div className="text-[11px] text-rose-300 leading-relaxed flex items-start gap-2 pt-1">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{activeItem.error || 'Document extraction failed.'}</span>
                </div>
              ) : hasSnippet ? (
                <p className="text-[11px] font-mono text-slate-300 leading-relaxed line-clamp-4">
                  {activeItem.previewSnippet}
                  {activeItem.previewSnippet.length >= 200 ? '…' : ''}
                </p>
              ) : isProcessing ? (
                <div className="space-y-2 pt-1" aria-label="Extracting document text">
                  <div className="h-2.5 w-11/12 rounded bg-indigo-500/20 animate-pulse" />
                  <div className="h-2.5 w-4/5 rounded bg-purple-500/20 animate-pulse" />
                  <div className="h-2.5 w-9/12 rounded bg-slate-700/60 animate-pulse" />
                  <p className="text-[10px] text-slate-400 pt-1">{activeItem.stageMessage}</p>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                  Document staged locally. Click <strong>Analyze</strong> to upload and extract text on the Django backend.
                </p>
              )}
            </div>

            {/* Real Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 truncate pr-2">{activeItem.stageMessage}</span>
                <span
                  className={cn(
                    'font-mono font-bold shrink-0',
                    isOcr
                      ? 'text-amber-300'
                      : isError
                      ? 'text-rose-300'
                      : isCompleted
                      ? 'text-emerald-300'
                      : 'text-indigo-300'
                  )}
                >
                  {isOcr ? 'OCR Gate' : isError ? 'Failed' : `${progress}%`}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={cn(
                    'h-full transition-all duration-300',
                    isError
                      ? 'bg-rose-500'
                      : isOcr
                      ? 'bg-amber-500'
                      : isCompleted
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-400'
                  )}
                  style={{ width: `${isError ? 100 : isOcr ? 50 : progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Pipeline Stepper + Floating Extracted Clause Cards + Honest Outcome */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
          {/* 4-Step Real Pipeline Stepper */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PIPELINE_STEPS.map((step) => {
              const Icon = step.icon;
              const reached = !isError && !isOcr && progress >= step.minPct;
              const ocrStoppedHere = isOcr && step.id === 'extract';
              const activeNow =
                isProcessing &&
                progress >= step.minPct - 20 &&
                progress < step.minPct + 15;

              return (
                <div
                  key={step.id}
                  className={cn(
                    'p-2.5 rounded-xl border text-[11px] transition-all duration-300 flex items-center gap-2',
                    ocrStoppedHere
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                      : reached
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                      : activeNow
                      ? 'bg-purple-500/15 border-purple-400/50 text-purple-200'
                      : 'bg-slate-900/60 border-slate-800 text-slate-500'
                  )}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-semibold truncate">{step.label}</span>
                </div>
              );
            })}
          </div>

          {/* Floating Extracted Clause Information Cards */}
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Extracted Clause &amp; Section Cards</span>
              </span>
              {activeItem.sectionCount > 0 && !isOcr && (
                <span className="text-[10px] font-mono text-amber-300">
                  {activeItem.sectionCount} section(s) detected
                </span>
              )}
            </div>

            {isOcr ? (
              <div className="p-4 rounded-xl bg-amber-950/35 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-amber-300">
                    OCR Required — Text Analysis Not Executed
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    No false completion or fabricated clause cards shown. Your PDF binary is safely stored on the backend for download and future OCR.
                  </p>
                </div>
                {activeItem.resultDocId && (
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={() => onOpenAnalysis?.(activeItem.resultDocId)}
                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                    className="shrink-0"
                  >
                    Open Repository
                  </Button>
                )}
              </div>
            ) : isError ? (
              <div className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/40 text-xs space-y-1">
                <p className="font-bold text-rose-300">Unable to Extract Document Clauses</p>
                <p className="text-[11px] text-slate-300">{activeItem.error}</p>
              </div>
            ) : sections.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {sections.slice(0, 4).map((sec, idx) => (
                  <div
                    key={`${sec.title}-${idx}`}
                    style={{
                      animationDelay: prefersReducedMotion ? '0ms' : `${idx * 90}ms`,
                    }}
                    className={cn(
                      'p-3 rounded-xl bg-slate-900/90 border border-indigo-500/30 hover:border-amber-400/50 transition-all space-y-1',
                      !prefersReducedMotion && 'animate-lena-fade-up'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-amber-300 truncate">
                        {sec.title}
                      </span>
                      <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800 text-slate-300">
                        p.{sec.page || 1}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                      {sec.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400">
                {isReady
                  ? 'Extracted clause cards will appear here in real time as each document is parsed.'
                  : isProcessing
                  ? 'Identifying clause headers and paragraph blocks from extracted text...'
                  : 'Document text extracted and stored. No multi-sentence clause blocks exceeded minimum section threshold.'}
              </div>
            )}
          </div>

          {/* Completion Banner (Strictly only when status === 'completed') */}
          {isCompleted && (
            <div
              className={cn(
                'p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-3',
                !prefersReducedMotion && 'animate-lena-fade-up'
              )}
            >
              <div className="flex items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-emerald-200 font-semibold">
                  100% Complete — Extracted {activeItem.wordCount?.toLocaleString('en-IN') || 0} words across {activeItem.pageCount || 1} page(s).
                </span>
              </div>
              {activeItem.resultDocId && (
                <Button
                  variant="accent"
                  size="sm"
                  isLoading={String(analyzingDocId) === String(activeItem.resultDocId)}
                  disabled={Boolean(analyzingDocId)}
                  onClick={() => onOpenAnalysis?.(activeItem.resultDocId)}
                  leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                >
                  {String(analyzingDocId) === String(activeItem.resultDocId)
                    ? 'Analyzing with AI...'
                    : activeItem.resultAnalysisId
                    ? 'View Analysis'
                    : 'Analyze with AI'}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
