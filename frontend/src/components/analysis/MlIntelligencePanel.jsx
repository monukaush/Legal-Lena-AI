import React, { useState } from 'react';
import {
  Cpu,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Info,
  Shield,
  FileSearch,
  Layers,
} from 'lucide-react';
import Card, { CardHeader, CardTitle } from '../ui/Card';

function formatPercent(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return `${Math.round(value * 100)}%`;
}

const RISK_STYLE_MAP = {
  'High Risk':
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
  'Medium Risk':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  'Low Risk':
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
};

/**
 * Displays Phase 9 scikit-learn ML screening results separately from Google Gemini findings.
 * Never presents ML predictions as legal conclusions or hides unvalidated model states.
 */
export default function MlIntelligencePanel({ ml }) {
  const [showClauses, setShowClauses] = useState(false);

  if (!ml || !ml.status) return null;

  const doc = ml.documentClassification;
  const risk = ml.riskPrediction;
  const clauses = Array.isArray(ml.clauseClassifications) ? ml.clauseClassifications : [];
  const meta = ml.modelMetadata || {};
  const isUnavailable = ml.status === 'model_unavailable' || ml.status === 'skipped';
  const hasValidationWarning =
    doc?.production_validated === false ||
    risk?.production_validated === false ||
    (meta.models_used && Object.keys(meta.models_used).length > 0 && !meta.all_models_validated);

  const riskBadgeClass =
    RISK_STYLE_MAP[risk?.risk_level] ||
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <Card className="p-4 sm:p-5 border-slate-200/90 dark:border-slate-800 space-y-4">
      <CardHeader className="p-0 pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 border border-cyan-200/70 dark:border-cyan-800/60 shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-sm font-bold text-slate-900 dark:text-white truncate">
              ML Screening (scikit-learn)
            </CardTitle>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Independent statistical classification — separate from Google Gemini analysis
            </p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
          {ml.statusLabel || ml.status}
        </span>
      </CardHeader>

      {isUnavailable ? (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Trained scikit-learn model artifacts are not yet installed on the backend. Gemini
            analysis remains unaffected. Supply a labelled, licensed dataset and run the Phase 9
            training scripts to enable local ML screening.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {hasValidationWarning && (
            <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                These ML artifacts are marked as <strong>not yet validated</strong> against a
                production legal dataset. Treat outputs strictly as preliminary indicators.
              </p>
            </div>
          )}

          {/* Document Type & Preliminary Risk Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <FileSearch className="w-3.5 h-3.5 text-cyan-500" />
                <span>Predicted Document Type</span>
              </div>
              {doc?.available ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {doc.predicted_category}
                  </span>
                  <span className="shrink-0 text-[11px] font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                    {formatPercent(doc.confidence)}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">Model unavailable</p>
              )}
              {doc?.is_uncertain && (
                <p className="text-[10px] text-amber-600 dark:text-amber-400">
                  Low confidence (below {formatPercent(doc.confidence_threshold)})
                </p>
              )}
              {doc?.model_name && (
                <p className="text-[10px] text-slate-400 font-mono">
                  {doc.model_name} {doc.model_version ? `v${doc.model_version}` : ''}
                </p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Shield className="w-3.5 h-3.5 text-indigo-500" />
                <span>Preliminary ML Risk Indicator</span>
              </div>
              {risk?.available ? (
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${riskBadgeClass}`}
                  >
                    {risk.risk_level}
                  </span>
                  <span className="shrink-0 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                    {formatPercent(risk.confidence)}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">Model unavailable</p>
              )}
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Screening indicator only — never a legal conclusion or finding of illegality.
              </p>
            </div>
          </div>

          {/* Expandable Clause Categories */}
          {clauses.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowClauses((prev) => !prev)}
                className="w-full px-3.5 py-2.5 bg-slate-50/80 dark:bg-slate-900/60 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-cyan-500" />
                  ML Clause Categories ({clauses.length})
                </span>
                {showClauses ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {showClauses && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {clauses.map((clause, idx) => (
                    <div key={`${clause.clause_index ?? idx}`} className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                          {clause.predicted_category}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatPercent(clause.confidence)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {clause.original_text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
