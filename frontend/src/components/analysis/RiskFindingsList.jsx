import React from 'react';
import { motion } from 'motion/react';
import { ShieldAlert, AlertTriangle, ShieldCheck, ChevronRight } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Reusable Risk Findings list/sidebar used inside DocumentViewer and Analysis views.
 * Clicking a finding navigates directly to its referenced page.
 */
export default function RiskFindingsList({
  clauses = [],
  activeClauseId = null,
  onSelectClause,
  isDemoAnalysis = false,
  compact = false,
  className = '',
}) {
  if (!clauses || clauses.length === 0) {
    return (
      <div className={cn('p-4 text-center text-xs text-slate-400', className)}>
        No clause risk findings available for this document.
      </div>
    );
  }

  return (
    <div className={cn('space-y-2', className)}>
      {isDemoAnalysis && (
        <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
          DEMO ANALYSIS FINDINGS — Click a finding to jump to its page
        </div>
      )}

      {clauses.map((clause, idx) => {
        const isSelected = activeClauseId === clause.id;
        const level = (clause.riskLevel || 'low').toLowerCase();
        const Icon =
          level === 'high' ? ShieldAlert : level === 'medium' ? AlertTriangle : ShieldCheck;

        return (
          <motion.button
            key={clause.id}
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: Math.min(idx, 8) * 0.035 }}
            onClick={() => onSelectClause && onSelectClause(clause)}
            className={cn(
              'relative w-full text-left p-2.5 rounded-xl border transition-all text-xs space-y-1 overflow-hidden',
              isSelected
                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-1 ring-indigo-500 shadow-xs'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700'
            )}
          >
            {isSelected && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute left-0 top-0 bottom-0 w-1',
                  level === 'high'
                    ? 'bg-rose-500'
                    : level === 'medium'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                )}
              />
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Icon
                  className={cn(
                    'w-3.5 h-3.5 shrink-0',
                    level === 'high'
                      ? 'text-rose-500'
                      : level === 'medium'
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  )}
                />
                <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                  {clause.title}
                </span>
              </div>
              <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
                {clause.page ? `p.${clause.page}` : 'N/A'}
              </span>
            </div>

            {!compact && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                {clause.explanation}
              </p>
            )}

            <div className="flex items-center justify-between text-[10px] pt-0.5">
              <span className="text-slate-400 uppercase font-semibold">{level} risk</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-semibold inline-flex items-center gap-0.5">
                {clause.page ? `Go to Page ${clause.page}` : 'No page ref'}
                <ChevronRight className="w-3 h-3" />
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
