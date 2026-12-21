import React from 'react';
import { BookOpen, FileText } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Reusable Source Document & Page References component for Chat responses.
 */
export default function SourceReferences({ citations = [], onCitationClick }) {
  if (!citations || citations.length === 0) return null;

  return (
    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 space-y-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
        Source Document & Page References:
      </span>
      <div className="flex flex-wrap gap-1.5">
        {citations.map((cit, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onCitationClick && onCitationClick(cit)}
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
              cit.isAct
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20'
                : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
            )}
          >
            {cit.isAct ? (
              <BookOpen className="w-3 h-3 text-amber-500 shrink-0" />
            ) : (
              <FileText className="w-3 h-3 text-indigo-500 shrink-0" />
            )}
            <span className="truncate max-w-[220px]">{cit.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
