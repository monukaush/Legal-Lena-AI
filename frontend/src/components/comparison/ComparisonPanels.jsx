import React from 'react';
import {
  PlusCircle,
  MinusCircle,
  Edit3,
  CheckCircle2,
  ShieldAlert,
  FileText,
  ExternalLink,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import Card from '../ui/Card';
import { cn } from '../../utils/cn';

const CHANGE_BADGE = {
  added: {
    label: 'Added',
    card: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/15',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-800',
    icon: PlusCircle,
  },
  removed: {
    label: 'Removed',
    card: 'border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/15',
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300/70 dark:border-rose-800',
    icon: MinusCircle,
  },
  modified: {
    label: 'Modified',
    card: 'border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/15',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300/70 dark:border-amber-800',
    icon: Edit3,
  },
};

const RISK_BADGE = {
  critical: 'bg-rose-600 text-white border-rose-700',
  high: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-800',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  low: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  informational: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
};

function RiskDirectionTag({ direction }) {
  if (direction === 'increased') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
        <TrendingUp className="w-3 h-3" /> Risk Increased
      </span>
    );
  }
  if (direction === 'decreased') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
        <TrendingDown className="w-3 h-3" /> Risk Decreased
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
      <Minus className="w-3 h-3" /> {direction === 'neutral' ? 'Neutral' : 'Review Needed'}
    </span>
  );
}

/**
 * Renders a list of verified difference cards with Document A / Document B evidence navigation.
 */
export function DifferenceCardsList({
  differences = [],
  emptyMessage = 'No differences detected in this category.',
  onEvidenceClick,
}) {
  if (!differences || differences.length === 0) {
    return (
      <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {differences.map((diff) => {
        const meta = CHANGE_BADGE[diff.change_type] || CHANGE_BADGE.modified;
        const Icon = meta.icon;
        const riskCls = RISK_BADGE[diff.risk_level] || RISK_BADGE.informational;

        return (
          <Card key={diff.id} className={cn('p-4 sm:p-5 space-y-3', meta.card)}>
            {/* Top row */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border', meta.badge)}>
                    <Icon className="w-3 h-3" />
                    {meta.label}
                  </span>
                  <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border', riskCls)}>
                    {diff.risk_level}
                  </span>
                  {diff.is_financial_change && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      <IndianRupee className="w-3 h-3" /> Financial
                    </span>
                  )}
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                    {diff.category}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {diff.title}
                </h3>
              </div>
              <RiskDirectionTag direction={diff.risk_direction} />
            </div>

            {/* Explanation */}
            {diff.explanation && (
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {diff.explanation}
              </p>
            )}

            {/* Document A vs Document B Evidence */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              {/* Document A */}
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-rose-200/70 dark:border-rose-900/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-rose-700 dark:text-rose-400 truncate">
                    Document A (Baseline){diff.document_a?.document_name ? ` — ${diff.document_a.document_name}` : ''}
                  </span>
                  {diff.document_a && (
                    <button
                      type="button"
                      onClick={() =>
                        onEvidenceClick &&
                        onEvidenceClick({ side: 'a', evidence: diff.document_a, diff })
                      }
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <FileText className="w-3 h-3" />
                      <span>
                        {diff.document_a.page_number
                          ? `Page ${diff.document_a.page_number}`
                          : 'View Doc A'}
                      </span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
                {diff.document_a ? (
                  <blockquote className="italic text-slate-600 dark:text-slate-300 leading-relaxed border-l-2 border-rose-300 dark:border-rose-700 pl-2">
                    &ldquo;{diff.document_a.excerpt}&rdquo;
                  </blockquote>
                ) : (
                  <p className="text-slate-400 italic">Not present in Document A.</p>
                )}
              </div>

              {/* Document B */}
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-emerald-200/70 dark:border-emerald-900/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 truncate">
                    Document B (Updated){diff.document_b?.document_name ? ` — ${diff.document_b.document_name}` : ''}
                  </span>
                  {diff.document_b && (
                    <button
                      type="button"
                      onClick={() =>
                        onEvidenceClick &&
                        onEvidenceClick({ side: 'b', evidence: diff.document_b, diff })
                      }
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <FileText className="w-3 h-3" />
                      <span>
                        {diff.document_b.page_number
                          ? `Page ${diff.document_b.page_number}`
                          : 'View Doc B'}
                      </span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
                {diff.document_b ? (
                  <blockquote className="italic text-slate-600 dark:text-slate-300 leading-relaxed border-l-2 border-emerald-300 dark:border-emerald-700 pl-2">
                    &ldquo;{diff.document_b.excerpt}&rdquo;
                  </blockquote>
                ) : (
                  <p className="text-slate-400 italic">Not present in Document B.</p>
                )}
              </div>
            </div>

            {/* Metadata row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
              <div>
                <span className="font-bold text-slate-500 dark:text-slate-400 block">Affected Party</span>
                <span className="text-slate-800 dark:text-slate-200">{diff.affected_party || 'Both parties'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 dark:text-slate-400 block">Potential Impact</span>
                <span className="text-slate-700 dark:text-slate-300">{diff.potential_impact || 'Review required'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 dark:text-slate-400 block">Suggested Review Action</span>
                <span className="text-indigo-700 dark:text-indigo-300">{diff.suggestion || 'Verify wording directly'}</span>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * Renders unchanged clause blocks in neutral gray.
 */
export function UnchangedClausesPanel({ unchangedClauses = [] }) {
  if (!unchangedClauses.length) {
    return (
      <Card className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        No identical unchanged clause blocks were matched.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {unchangedClauses.map((item, idx) => (
        <Card
          key={idx}
          className="p-4 border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 space-y-1.5 text-xs"
        >
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 uppercase">
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
              Unchanged Clause #{idx + 1}
            </span>
            <span>
              Doc A {item.doc_a?.page_number ? `p.${item.doc_a.page_number}` : ''} • Doc B{' '}
              {item.doc_b?.page_number ? `p.${item.doc_b.page_number}` : ''}
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.doc_a?.excerpt || item.doc_b?.excerpt}
          </p>
        </Card>
      ))}
    </div>
  );
}

/**
 * Renders disclaimer & risk change summary notice.
 */
export function RiskChangesNotice({ riskSummary = {}, disclaimer = '' }) {
  return (
    <Card className="p-4 border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
          {disclaimer ||
            'Detected changes represent preliminary contractual differences, not confirmed legal violations. Consult a qualified attorney before acting.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5 shrink-0">
        {['critical', 'high', 'medium', 'low', 'informational'].map((lvl) => {
          const count = riskSummary?.[lvl] || 0;
          if (count === 0) return null;
          return (
            <span
              key={lvl}
              className={cn(
                'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border',
                RISK_BADGE[lvl]
              )}
            >
              {lvl}: {count}
            </span>
          );
        })}
      </div>
    </Card>
  );
}
