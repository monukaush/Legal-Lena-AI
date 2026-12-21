import React, { useState } from 'react';
import { ShieldCheck, Info } from 'lucide-react';
import { cn } from '../../utils/cn';

export default function VerifyTag({
  text = 'Verify',
  tooltip = 'AI-generated reference. Confirm against the official bare act.',
  className = '',
}) {
  const [show, setShow] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        onClick={() => setShow(!show)}
        aria-label={tooltip}
        className={cn(
          'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase',
          'bg-amber-500/10 text-amber-700 border border-amber-500/30 dark:bg-amber-400/10 dark:text-amber-300 dark:border-amber-400/30',
          'hover:bg-amber-500/20 dark:hover:bg-amber-400/20 transition-colors cursor-help focus:outline-none focus:ring-1 focus:ring-amber-500',
          className
        )}
      >
        <ShieldCheck className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
        <span>{text}</span>
      </button>

      {show && (
        <div
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-50 w-56 p-2 text-xs text-left leading-tight text-white bg-slate-900 dark:bg-slate-800 rounded-md shadow-lg border border-slate-700 animate-in fade-in zoom-in-95 pointer-events-none"
        >
          <div className="flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-slate-200">{tooltip}</p>
          </div>
          {/* Tooltip caret */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900 dark:border-t-slate-800" />
        </div>
      )}
    </span>
  );
}
