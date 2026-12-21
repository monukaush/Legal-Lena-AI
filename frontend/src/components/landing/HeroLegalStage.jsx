import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Sparkles,
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  Scale,
  RotateCcw,
  ArrowUpRight,
  Cpu,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { AnimatedNumber } from '../motion/MotionPrimitives';
import RiskBadge from '../ui/RiskBadge';

const STAGES = [
  { id: 0, short: 'PDF Load', label: '1. Legal PDF Enters' },
  { id: 1, short: 'AI Scan', label: '2. AI Clause Scan' },
  { id: 2, short: 'Clauses', label: '3. Clause Highlighting' },
  { id: 3, short: 'Risks', label: '4. Risk Indicators' },
  { id: 4, short: 'Score Card', label: '5. Risk Assessment' },
  { id: 5, short: 'Dashboard', label: '6. Analysis Dashboard' },
];

// Timings (ms) between automatic progression steps
const STAGE_DURATIONS = [1100, 1700, 1300, 1300, 1600];

const CLAUSE_ROWS = [
  {
    id: 'cl-03',
    code: 'Clause 3',
    title: 'Remuneration & Statutory TDS',
    excerpt: 'Aggregate CTC INR 32,00,000 p.a. subject to Sec. 192 TDS & EPF Act.',
    risk: 'low',
    badgeLabel: 'Low Risk',
    act: 'Income Tax Act Sec. 192',
  },
  {
    id: 'cl-09',
    code: 'Clause 9',
    title: '24-Month Non-Compete Across India',
    excerpt: 'Post-termination restraint across FinTech & payments domain for 24 months.',
    risk: 'high',
    badgeLabel: 'High Risk',
    act: 'ICA 1872 Sec. 27',
  },
  {
    id: 'cl-14',
    code: 'Clause 14',
    title: 'Unilateral Sole Arbitrator',
    excerpt: 'Employer retains exclusive privilege to nominate sole arbitrator.',
    risk: 'medium',
    badgeLabel: 'Medium Risk',
    act: 'ACA 1996 Sec. 12(5)',
  },
];

/**
 * Premium 3D-styled Legal AI hero visualization demonstrating the 6-step
 * Legal Lena AI workflow using GPU-friendly CSS 3D transforms, purple holographic
 * accents, and gold legal highlights.
 */
export default function HeroLegalStage() {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [stage, setStage] = useState(prefersReducedMotion ? 5 : 0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(!prefersReducedMotion);
  const [runKey, setRunKey] = useState(0);

  // Pause sequence timers when scrolled out of viewport to save resources
  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setInView(entry.isIntersecting);
        });
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Immediately show final dashboard state if user prefers reduced motion
  useEffect(() => {
    if (prefersReducedMotion) {
      setStage(5);
      setIsAutoPlaying(false);
    }
  }, [prefersReducedMotion]);

  // Staged sequence progression
  useEffect(() => {
    if (prefersReducedMotion || !isAutoPlaying || !inView) return undefined;
    if (stage >= 5) {
      setIsAutoPlaying(false);
      return undefined;
    }

    const delay = STAGE_DURATIONS[stage] ?? 1400;
    const timer = setTimeout(() => {
      setStage((prev) => Math.min(5, prev + 1));
    }, delay);

    return () => clearTimeout(timer);
  }, [stage, isAutoPlaying, inView, prefersReducedMotion, runKey]);

  const handleReplay = () => {
    if (prefersReducedMotion) {
      setStage(5);
      return;
    }
    setStage(0);
    setIsAutoPlaying(true);
    setRunKey((k) => k + 1);
  };

  const handleSelectStage = (idx) => {
    setIsAutoPlaying(false);
    setStage(idx);
  };

  const isScanning = stage === 1;
  const clausesHighlighted = stage >= 2;
  const risksVisible = stage >= 3;
  const assessmentVisible = stage >= 4;
  const isDashboardScene = stage >= 5;

  // SVG Risk Gauge calculation (Score 78 matches MOCK_ANALYSES[0])
  const score = 78;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const gaugeOffset = assessmentVisible
    ? circumference - (score / 100) * circumference
    : circumference;

  return (
    <div ref={containerRef} className="pt-6 sm:pt-8 max-w-5xl mx-auto text-left">
      {/* Stage Outer Frame with Navy, Purple Holographic Glow & Gold Trim */}
      <div className="relative rounded-2xl sm:rounded-3xl bg-slate-950/90 border border-indigo-500/30 shadow-[0_24px_80px_-20px_rgba(79,70,229,0.45)] overflow-hidden backdrop-blur-xl">
        {/* Ambient holographic lighting (static when reduced motion) */}
        <div
          className={cn(
            'pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl',
            !prefersReducedMotion && 'animate-lena-glow'
          )}
        />
        <div
          className={cn(
            'pointer-events-none absolute -bottom-24 -right-12 w-80 h-80 rounded-full bg-amber-500/15 blur-3xl',
            !prefersReducedMotion && 'animate-lena-glow'
          )}
        />
        {/* Subtle holographic grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(129,140,248,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(129,140,248,0.6) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        {/* Top Workflow Step Bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-800/90 bg-slate-900/75">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-200">
              {STAGES[stage]?.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="hidden sm:flex items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
              {STAGES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectStage(s.id)}
                  className={cn(
                    'px-2 py-0.5 rounded text-[10px] font-semibold transition-all',
                    stage === s.id
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs'
                      : stage > s.id
                      ? 'text-amber-300/90 hover:text-amber-200'
                      : 'text-slate-500 hover:text-slate-300'
                  )}
                >
                  {s.short}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-slate-800/90 hover:bg-slate-700 text-amber-300 border border-slate-700/80 transition-colors"
              title="Replay Legal AI Analysis Animation"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Replay</span>
            </button>
          </div>
        </div>

        {/* Main Animated 3D Stage */}
        <div className="relative z-10 p-4 sm:p-6 lg:p-8 min-h-[340px] sm:min-h-[360px] flex flex-col justify-center">
          {!isDashboardScene ? (
            /* STAGES 0–4: 3D Floating PDF + AI Scan Beam + Clause Highlights + Risk Badges + Emerging Score Card */
            <div className="perspective-1200 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Left / Center: 3D Legal PDF Document */}
              <div
                className={cn(
                  'transition-all duration-700 ease-out preserve-3d',
                  assessmentVisible ? 'lg:col-span-7' : 'lg:col-span-8 lg:col-start-3'
                )}
              >
                <div
                  className={cn(
                    'relative rounded-2xl bg-gradient-to-br from-slate-900/95 via-slate-900/95 to-indigo-950/90 border p-4 sm:p-5 shadow-2xl transition-all duration-700 ease-out',
                    isScanning
                      ? 'border-purple-400/70 shadow-[0_20px_50px_-15px_rgba(168,85,247,0.45)]'
                      : 'border-slate-700/80 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.9)]',
                    !prefersReducedMotion && 'animate-lena-float'
                  )}
                  style={{
                    transform: prefersReducedMotion
                      ? 'none'
                      : assessmentVisible
                      ? 'rotateY(5deg) rotateX(2deg)'
                      : 'rotateY(-4deg) rotateX(3deg)',
                  }}
                >
                  {/* Gold Top Legal Seal Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 mb-3 border-b border-slate-800/90">
                    <div className="flex items-center gap-2.5 min-w-0 w-full sm:flex-1">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          TechCorp_Senior_Engineer_Employment_Contract.pdf
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          Indian IT Employment Agreement • 6 Pages • Local PDF Layer
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'self-start sm:self-auto shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors whitespace-nowrap',
                        isScanning
                          ? 'bg-purple-500/20 text-purple-200 border-purple-400/50'
                          : clausesHighlighted
                          ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      )}
                    >
                      <Cpu className="w-3 h-3" />
                      <span>
                        {isScanning ? 'AI Scanning...' : clausesHighlighted ? '3 Clauses Flagged' : 'PDF Loaded'}
                      </span>
                    </span>
                  </div>

                  {/* AI Holographic Scanning Line (Active in Stage 1) */}
                  {isScanning && !prefersReducedMotion && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 right-3 h-10 z-20 animate-lena-scan"
                    >
                      <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_14px_rgba(251,191,36,0.95)]" />
                      <div className="h-8 w-full bg-gradient-to-b from-purple-500/25 via-indigo-500/10 to-transparent" />
                    </div>
                  )}

                  {/* Document Clauses */}
                  <div className="space-y-2.5">
                    {CLAUSE_ROWS.map((row, idx) => {
                      const riskStyles =
                        row.risk === 'high'
                          ? {
                              highlight: 'bg-rose-500/12 border-rose-400/50 shadow-[0_0_20px_-8px_rgba(244,63,94,0.5)]',
                              badge: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
                              dot: 'bg-rose-400',
                              Icon: ShieldAlert,
                            }
                          : row.risk === 'medium'
                          ? {
                              highlight: 'bg-amber-500/12 border-amber-400/50 shadow-[0_0_20px_-8px_rgba(245,158,11,0.45)]',
                              badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
                              dot: 'bg-amber-400',
                              Icon: AlertTriangle,
                            }
                          : {
                              highlight: 'bg-emerald-500/10 border-emerald-400/45 shadow-[0_0_20px_-8px_rgba(16,185,129,0.4)]',
                              badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
                              dot: 'bg-emerald-400',
                              Icon: ShieldCheck,
                            };

                      const RiskIcon = riskStyles.Icon;

                      return (
                        <div
                          key={row.id}
                          style={{
                            transitionDelay: prefersReducedMotion ? '0ms' : `${idx * 90}ms`,
                          }}
                          className={cn(
                            'rounded-xl border p-2.5 sm:p-3 transition-all duration-500',
                            clausesHighlighted
                              ? riskStyles.highlight
                              : 'bg-slate-950/60 border-slate-800/80'
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="shrink-0 whitespace-nowrap text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                                {row.code}
                              </span>
                              <span className="text-xs font-semibold text-white truncate">
                                {row.title}
                              </span>
                            </div>

                            {/* Red / Yellow / Green Risk Indicators (Stage 3+) */}
                            <div
                              className={cn(
                                'flex items-center gap-1.5 transition-all duration-500',
                                risksVisible
                                  ? 'opacity-100 translate-x-0 scale-100'
                                  : 'opacity-0 translate-x-3 scale-95 pointer-events-none'
                              )}
                            >
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border',
                                  riskStyles.badge
                                )}
                              >
                                <span className={cn('w-1.5 h-1.5 rounded-full', riskStyles.dot)} />
                                <RiskIcon className="w-3 h-3" />
                                <span>{row.badgeLabel}</span>
                              </span>
                            </div>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <p className="truncate">{row.excerpt}</p>
                            {clausesHighlighted && (
                              <span className="shrink-0 text-[10px] font-mono text-indigo-300 hidden sm:inline">
                                {row.act}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Emerging Animated Risk Assessment Card (Stage 4) */}
              {assessmentVisible && (
                <div className="lg:col-span-5 animate-lena-fade-up">
                  <div className="rounded-2xl bg-gradient-to-b from-slate-900/95 to-indigo-950/95 border border-amber-400/40 p-5 shadow-[0_20px_60px_-15px_rgba(245,158,11,0.3)] space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Risk Assessment</span>
                      </span>
                      <RiskBadge level="high" size="sm" />
                    </div>

                    <div className="flex items-center gap-4">
                      {/* Animated SVG Score Ring */}
                      <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
                        <svg width="88" height="88" className="-rotate-90">
                          <circle
                            cx="44"
                            cy="44"
                            r={radius}
                            strokeWidth="8"
                            stroke="rgba(51,65,85,0.7)"
                            fill="none"
                          />
                          <circle
                            cx="44"
                            cy="44"
                            r={radius}
                            strokeWidth="8"
                            stroke="#f43f5e"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={gaugeOffset}
                            style={{
                              transition: prefersReducedMotion
                                ? 'none'
                                : 'stroke-dashoffset 1s cubic-bezier(0.22, 1, 0.36, 1)',
                              filter: 'drop-shadow(0 0 8px rgba(244,63,94,0.5))',
                            }}
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-xl font-extrabold text-white font-mono">
                            <AnimatedNumber value={score} duration={850} />
                          </span>
                          <span className="text-[9px] text-slate-400 uppercase">/ 100</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <p className="font-bold text-white">High Risk Contract</p>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          2 unenforceable covenants &amp; 1 unilateral arbitration clause detected.
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-mono">
                            1 High
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                            1 Med
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                            1 Low
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800/90 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 text-indigo-300">
                        <Scale className="w-3.5 h-3.5 text-amber-400" />
                        Indian Contract Act 1872
                      </span>
                      <span className="text-amber-300 font-semibold">Compiling Dashboard...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* STAGE 5: Final Professional Legal Analysis Dashboard View */
            <div className="animate-lena-fade-up rounded-2xl bg-slate-950/85 border border-slate-800 p-4 sm:p-6 shadow-2xl space-y-5">
              {/* Top Dashboard Header */}
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3 min-w-0 w-full md:flex-1">
                  <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-amber-400 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h2 className="font-bold text-white text-sm sm:text-base truncate max-w-full">
                        TechCorp_Senior_Engineer_Employment_Contract.pdf
                      </h2>
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" />
                        Analysis Ready
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 break-words">
                      Sample Indian IT Employment Agreement • 6 Pages • Grounded in Indian Bare Acts
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <RiskBadge level="high" size="md" />
                  <div className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-mono font-bold text-rose-300">
                    Score: <AnimatedNumber value={78} duration={650} />/100
                  </div>
                </div>
              </div>

              {/* 3-Column Findings Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-rose-500/30 space-y-1.5 hover:border-rose-400/60 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-rose-300 font-semibold text-[11px] uppercase tracking-wide">
                      Critical Red Flag
                    </span>
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                  </div>
                  <p className="font-bold text-white">24-Month Non-Compete across India</p>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Void ab initio under Section 27, Indian Contract Act 1872.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-amber-500/30 space-y-1.5 hover:border-amber-400/60 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300 font-semibold text-[11px] uppercase tracking-wide">
                      Arbitration Defect
                    </span>
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  </div>
                  <p className="font-bold text-white">Unilateral Sole Arbitrator</p>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    Violates Section 12(5) of ACA 1996 (Perkins Eastman precedent).
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-emerald-500/30 space-y-1.5 hover:border-emerald-400/60 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-300 font-semibold text-[11px] uppercase tracking-wide">
                      Statutory Compliant
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  </div>
                  <p className="font-bold text-white">Remuneration &amp; EPF Deductions</p>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    CTC &amp; TDS aligned with Sec. 192 Income Tax Act &amp; EPF Act 1952.
                  </p>
                </div>
              </div>

              {/* Bottom Dashboard Action Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-[11px]">
                <div className="flex flex-wrap items-center gap-2 text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-300 font-medium">
                    +₹25L Penalty Flagged (Sec. 74)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-indigo-300 font-medium">
                    4 Missing Safeguards Detected
                  </span>
                </div>

                <Link
                  to="/analysis/doc-employment-01"
                  className="inline-flex items-center gap-1 font-semibold text-amber-400 hover:text-amber-300 transition-colors"
                >
                  <span>Open Full Interactive Analysis</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
