import React from 'react';
import { AlertCircle, Scale } from 'lucide-react';
import { cn } from '../../utils/cn';

export default function DisclaimerBanner({ className = '', variant = 'footer' }) {
  if (variant === 'top-bar') {
    return (
      <div
        className={cn(
          'w-full bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/40 flex items-center justify-center gap-2 select-none',
          className
        )}
      >
        <Scale className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          <strong>Legal Disclaimer:</strong> Legal Lena AI (Demo Mode) provides informational screening indicators, not legal advice or final legal judgments. Verify all findings with a qualified advocate.
        </span>
      </div>
    );
  }

  return (
    <footer
      className={cn(
        'w-full border-t border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/70 backdrop-blur-xs py-3 px-4 text-center',
        className
      )}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>
            <strong>Legal Lena AI</strong> provides demo screening indicators, not legal advice. Verify with a qualified advocate.
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-400">
          <span>Indian Jurisprudence Reference Mode</span>
          <span>•</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Frontend Demo (IndexedDB Local Storage)</span>
        </div>
      </div>
    </footer>
  );
}
