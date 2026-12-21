import React, { useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Download,
  MessageSquare,
  FileText,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Scale,
  Sparkles,
  Info,
  BookOpen,
  Split,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Layers,
  HelpCircle,
  X,
  ScanText,
  GitCompare,
} from 'lucide-react';
import { useDocuments } from '../context/DocumentsContext';
import { useToast } from '../context/ToastContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { formatDateShort } from '../utils/formatters';
import { generatePdfReport } from '../utils/pdfReportGenerator';
import { getRiskColorClasses } from '../utils/riskHelpers';
import ScoreGauge from '../components/ui/ScoreGauge';
import RiskBadge from '../components/ui/RiskBadge';
import VerifyTag from '../components/ui/VerifyTag';
import Button from '../components/ui/Button';
import Card, { CardHeader, CardTitle } from '../components/ui/Card';
import DocumentViewer from '../components/analysis/DocumentViewer';
import ChatPanel from '../components/chat/ChatPanel';
import Modal from '../components/ui/Modal';
import { ExpandableContent, MotionFadeItem } from '../components/motion/MotionPrimitives';

export default function AnalysisPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const initialPageParam = parseInt(searchParams.get('page') || '1', 10);
  const initialPage = Number.isFinite(initialPageParam) && initialPageParam > 0 ? initialPageParam : 1;
  const { getDocument } = useDocuments();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const doc = getDocument(id);

  // Layout & tabs state
  const [activeTab, setActiveTab] = useState('overview'); // overview, risks, missing, challenges, indian-law, viewer
  const [activeClauseId, setActiveClauseId] = useState(null);
  const [targetViewerPage, setTargetViewerPage] = useState(null);
  const [riskFilter, setRiskFilter] = useState('all'); // all, high, medium, low
  const [missingFilter, setMissingFilter] = useState('all'); // all, critical, high, standard
  const [isSplitView, setIsSplitView] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [collapsedClauses, setCollapsedClauses] = useState({});
  const prefersReducedMotion = useReducedMotion();

  if (!doc) {
    return (
      <div className="p-12 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
          <FileText className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Analysis Not Found</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          The requested document could not be located in local memory. It may have been cleared or deleted.
        </p>
        <Link to="/dashboard">
          <Button variant="primary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Return to Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  const handleDownload = () => {
    try {
      generatePdfReport(doc);
      addToast({
        type: 'success',
        title: 'Report Downloaded',
        message: `Client-side PDF report generated for ${doc.fileName}`,
      });
    } catch (e) {
      addToast({
        type: 'error',
        title: 'Export Failed',
        message: 'Could not create PDF report. Please retry.',
      });
    }
  };

  const handleClauseClick = (clauseId) => {
    setActiveClauseId(clauseId);
    setCollapsedClauses((prev) => ({ ...prev, [clauseId]: false }));
    // If not split view and on mobile, jump to viewer tab
    if (!isSplitView) {
      setActiveTab('viewer');
    }
  };

  const toggleClauseExpanded = (e, clauseId) => {
    e.stopPropagation();
    setCollapsedClauses((prev) => ({ ...prev, [clauseId]: !prev[clauseId] }));
  };

  const toggleAllClauses = () => {
    const allCollapsed =
      filteredClauses.length > 0 && filteredClauses.every((c) => Boolean(collapsedClauses[c.id]));
    const nextState = {};
    filteredClauses.forEach((c) => {
      nextState[c.id] = !allCollapsed;
    });
    setCollapsedClauses((prev) => ({ ...prev, ...nextState }));
  };

  // Filtered clauses for Risk Detection tab
  const filteredClauses = (doc.clauses || []).filter((c) => {
    if (riskFilter === 'all') return true;
    return c.riskLevel === riskFilter;
  });

  // Filtered missing clauses
  const filteredMissing = (doc.missingClauses || []).filter((m) => {
    if (missingFilter === 'all') return true;
    return (m.importance || '').toLowerCase().includes(missingFilter.toLowerCase());
  });

  return (
    <div className="space-y-4 pb-12">
      {/* Top Navigation & Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate max-w-md">
                {doc.fileName}
              </h1>
              <RiskBadge level={doc.riskScore.level} size="sm" />
              {doc.requiresOcr ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60">
                  <ScanText className="w-3 h-3" />
                  OCR Required
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300/60">
                  DEMO ANALYSIS
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {doc.documentType} • {doc.pageCount} Pages • Uploaded {formatDateShort(doc.uploadedAt)}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Split view toggle */}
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
            <span>{isSplitView ? 'Dual-Pane View' : 'Single Panel View'}</span>
          </button>

          {/* Ask Lena AI button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsChatOpen(true)}
            leftIcon={<MessageSquare className="w-3.5 h-3.5 text-indigo-500" />}
          >
            Ask Lena AI
          </Button>

          <Link to={`/compare?orig=${doc.id}`}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<GitCompare className="w-3.5 h-3.5 text-amber-500" />}
            >
              Compare
            </Button>
          </Link>

          {/* Download PDF Report */}
          <Button
            variant="primary"
            size="sm"
            onClick={handleDownload}
            leftIcon={<Download className="w-3.5 h-3.5 text-amber-400" />}
          >
            Download Report
          </Button>
        </div>
      </div>

      {/* Main Analysis Body */}
      <div className={`grid gap-4 ${isSplitView ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Left Column: Interactive Document Viewer (visible in split view or when viewer tab selected) */}
        {isSplitView && (
          <div className="lg:col-span-5 xl:col-span-6 h-[780px] sticky top-20">
            <DocumentViewer
              analysis={doc}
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
                label: 'Risk Detection',
                badge: doc.clauses?.filter((c) => c.riskLevel === 'high').length || 0,
                badgeClass: 'bg-rose-500 text-white',
              },
              {
                id: 'missing',
                label: 'Missing Clauses',
                badge: doc.missingClauses?.length || 0,
                badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
              },
              { id: 'challenges', label: 'Legal Challenges' },
              { id: 'indian-law', label: 'Indian Bare Acts', star: true },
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
                  {tab.star && (
                    <span className="relative z-10 text-amber-400 font-bold">★</span>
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
              {/* Honest Demo / OCR Transparency Banner */}
              {doc.requiresOcr ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                  <ScanText className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">OCR Required — Scanned or Image-Only PDF</p>
                    <p className="leading-relaxed">
                      No extractable text layer was detected in this document. The original PDF is preserved in IndexedDB for visual viewing, and no fabricated clause findings were generated.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 text-xs text-indigo-900 dark:text-indigo-200 flex items-start gap-2">
                  <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>DEMO ANALYSIS Notice:</strong> Browser-side text extraction ({doc.wordCount ? `${doc.wordCount} words across ${doc.pageCount} page(s)` : `${doc.pageCount} page(s)`}) is real, while the risk score, clause annotations, and legal notes below come from demo screening templates rather than live AI evaluation.
                  </p>
                </div>
              )}

              {/* Score Gauge & Methodology Notice */}
              <Card className="p-5">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="shrink-0">
                    <ScoreGauge score={doc.riskScore.total} size={150} />
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Methodology Transparency
                      </span>
                      <VerifyTag />
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      This score is an <strong>automated screening indicator</strong> based on clause parity, restraint of trade thresholds, and Indian judicial precedents. It is not an affirmative legal determination of invalidity.
                    </p>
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

              {/* AI Executive Summary Card */}
              <Card className="p-5 space-y-3">
                <CardHeader className="mb-0 pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>AI Executive Summary</span>
                  </CardTitle>
                </CardHeader>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {doc.summary}
                </p>

                {/* Key Points list */}
                <div className="pt-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block mb-2">
                    Critical Contractual Highlights:
                  </span>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {doc.keyPoints.map((kp, i) => (
                      <motion.li
                        key={i}
                        initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.28, delay: Math.min(i, 6) * 0.05 }}
                        className="flex items-start gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <span className="leading-snug">{kp}</span>
                      </motion.li>
                    ))}
                  </ul>
                </div>
              </Card>

              {/* Risk Factors Breakdown Card */}
              <Card className="p-5 space-y-3">
                <CardHeader className="mb-0 pb-2">
                  <CardTitle className="text-sm">Explainable Risk Point Breakdown</CardTitle>
                </CardHeader>
                <div className="space-y-2.5 text-xs">
                  {doc.riskScore.factors?.map((f, i) => {
                    const maxTotal = Math.max(doc.riskScore.total || 1, 1);
                    const pct = Math.min(100, Math.round((Number(f.points || 0) / maxTotal) * 100));
                    return (
                      <MotionFadeItem key={i} index={i}>
                        <div
                          onClick={() => f.clauseId && handleClauseClick(f.clauseId)}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2 hover:border-indigo-400 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {f.label}
                                </span>
                                {f.clauseId && (
                                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold underline">
                                    View Clause →
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                                {f.reason}
                              </p>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded font-mono font-bold text-xs bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                              +{f.points} pts
                            </span>
                          </div>
                          {/* Animated point share bar */}
                          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden">
                            <motion.div
                              initial={prefersReducedMotion ? { width: `${pct}%` } : { width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{
                                duration: 0.7,
                                delay: 0.1 + Math.min(i, 6) * 0.06,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-rose-500 to-amber-500"
                            />
                          </div>
                        </div>
                      </MotionFadeItem>
                    );
                  })}
                </div>
              </Card>
            </motion.div>
          )}

          {/* TAB 2: PART 5 - RISK DETECTION */}
          {activeTab === 'risks' && (
            <motion.div
              key="tab-risks"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              {/* Risk Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500 font-medium">Filter by Severity:</span>
                  <div className="flex flex-wrap items-center gap-1">
                    {['all', 'high', 'medium', 'low'].map((lvl) => {
                      const isSel = riskFilter === lvl;
                      const count =
                        lvl === 'all'
                          ? doc.clauses?.length || 0
                          : doc.clauses?.filter((c) => c.riskLevel === lvl).length || 0;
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
                            {lvl === 'all' ? 'All Risks' : `${lvl} Risk`} ({count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {filteredClauses.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleAllClauses}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {filteredClauses.every((c) => Boolean(collapsedClauses[c.id]))
                        ? 'Expand All'
                        : 'Collapse All'}
                    </button>
                  )}
                  <span className="text-[11px] text-slate-400">
                    {filteredClauses.length} Clauses Listed
                  </span>
                </div>
              </div>

              {/* Clause Cards List */}
              <div className="space-y-3">
                {filteredClauses.map((clause, idx) => {
                  const isHigh = clause.riskLevel === 'high';
                  const isMedium = clause.riskLevel === 'medium';
                  const isExpanded = !collapsedClauses[clause.id];
                  const accentBorder = isHigh
                    ? 'border-l-4 border-l-rose-500'
                    : isMedium
                    ? 'border-l-4 border-l-amber-500'
                    : 'border-l-4 border-l-emerald-500';

                  return (
                    <MotionFadeItem key={clause.id} index={idx}>
                      <Card
                        className={`p-4 transition-all duration-200 hover:shadow-md cursor-pointer ${accentBorder} ${
                          activeClauseId === clause.id ? 'ring-2 ring-indigo-500' : ''
                        }`}
                        onClick={() => handleClauseClick(clause.id)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                                {clause.title}
                              </h3>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium">
                                Page {clause.page}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400">{clause.category}</span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <RiskBadge level={clause.riskLevel} size="sm" />
                            <button
                              type="button"
                              onClick={(e) => toggleClauseExpanded(e, clause.id)}
                              aria-expanded={isExpanded}
                              aria-label={isExpanded ? `Collapse ${clause.title}` : `Expand ${clause.title}`}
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
                          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800">
                            {/* Original Clause Text */}
                            <div>
                              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                Original Clause Text:
                              </span>
                              <p className="mt-1 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200 font-serif italic text-xs leading-relaxed border border-slate-200/60 dark:border-slate-700/60">
                                "{clause.text}"
                              </p>
                            </div>

                            {/* Explanation & Potential Legal Concern */}
                            <div className="mt-3 space-y-1.5 text-xs">
                              <div className="flex items-start gap-1.5">
                                <span className="font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                                  Potential Concern:
                                </span>
                                <span className="text-slate-600 dark:text-slate-300 leading-snug">
                                  {clause.explanation}
                                </span>
                              </div>

                              {/* Suggested Action */}
                              <div className="flex items-start gap-1.5 pt-1 text-slate-700 dark:text-slate-300">
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                  Suggested Action:
                                </span>
                                <span className="text-slate-600 dark:text-slate-400 leading-snug">
                                  {clause.suggestion}
                                </span>
                              </div>
                            </div>

                            {/* Bottom view in document link */}
                            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                              <span className="text-slate-400">Click to locate and flash in viewer</span>
                              <span className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1">
                                <span>Jump to Page {clause.page}</span>
                                <ChevronRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        </ExpandableContent>
                      </Card>
                    </MotionFadeItem>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* TAB 3: PART 6 - MISSING CLAUSES */}
          {activeTab === 'missing' && (
            <motion.div
              key="tab-missing"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Statutory Notice:</strong> Not every contractual safeguard is mandatory in every legal relationship. The items below represent common standard provisions typically present in balanced Indian agreements.
                </p>
              </div>

              {/* Missing Clauses Cards */}
              <div className="space-y-3">
                {filteredMissing.map((mc, idx) => (
                  <MotionFadeItem key={idx} index={idx}>
                    <Card className="p-4 space-y-2.5 hover:border-amber-300 dark:hover:border-amber-700/70 transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                          {mc.name}
                        </h3>
                        <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-slate-700">
                          {mc.importance}
                        </span>
                      </div>

                      <div className="text-xs space-y-1.5">
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                            Why It Matters:
                          </span>
                          <p className="text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5">
                            {mc.whyItMatters}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] text-indigo-900 dark:text-indigo-300">
                          <strong>Drafting Direction:</strong> Introduce clear bilateral definitions or refer to statutory arbitration under the DIAC / MCIA rules.
                        </div>
                      </div>
                    </Card>
                  </MotionFadeItem>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 4: LEGAL CHALLENGES */}
          {activeTab === 'challenges' && (
            <motion.div
              key="tab-challenges"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
                Potential litigation flashpoints and judicial enforceability friction based on High Court & Supreme Court doctrines.
              </div>

              <div className="space-y-3">
                {doc.legalChallenges?.map((ch, i) => (
                  <MotionFadeItem key={i} index={i}>
                    <Card className="p-4 space-y-2 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                          {ch.title}
                        </h3>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 font-semibold">
                            Likelihood: {ch.likelihood}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 font-semibold">
                            Impact: {ch.impact}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {ch.description}
                      </p>
                    </Card>
                  </MotionFadeItem>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 5: INDIAN BARE ACTS */}
          {activeTab === 'indian-law' && (
            <motion.div
              key="tab-indian-law"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-1">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-400" />
                  <span className="font-bold text-xs text-amber-300">
                    Indian Legislative Cross-Examination
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  Clauses audited against the Indian Contract Act 1872, Arbitration & Conciliation Act 1996, and Specific Relief Act 1963.
                </p>
              </div>

              <div className="space-y-3">
                {doc.indianLaw?.map((il, i) => (
                  <MotionFadeItem key={i} index={i}>
                    <Card className="p-4 space-y-2 hover:border-amber-400/60 transition-colors">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-indigo-500" />
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {il.act} — {il.section}
                          </span>
                        </div>
                        <VerifyTag tooltip={il.verifyNote} />
                      </div>

                      <div className="text-xs space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Issue: {il.issue}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {il.explanation}
                        </p>
                      </div>
                    </Card>
                  </MotionFadeItem>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 6: VIEWER (on mobile or single view) */}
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
                analysis={doc}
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

      {/* Floating Ask Lena AI Drawer / Modal */}
      <Modal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        title="Interactive Contract Chatbot"
        maxWidth="max-w-2xl"
      >
        <div className="h-[520px]">
          <ChatPanel
            initialDocId={doc.id}
            embedded={true}
            onCitationClick={(cit) => {
              if (cit.clauseId) {
                setActiveClauseId(cit.clauseId);
              }
              if (cit.page) {
                setTargetViewerPage(cit.page);
              }
              if (cit.clauseId || cit.page) {
                setIsChatOpen(false);
                if (!isSplitView) {
                  setActiveTab('viewer');
                }
                addToast({
                  type: 'info',
                  title: 'Reference Located',
                  message: `Jumping to ${cit.label}`,
                });
              }
            }}
          />
        </div>
      </Modal>
    </div>
  );
}
