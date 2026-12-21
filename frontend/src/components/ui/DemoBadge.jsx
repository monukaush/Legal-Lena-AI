import React from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '../../utils/cn';

export default function DemoBadge({ className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold',
        'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
        'dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
        'shadow-sm',
        className
      )}
      title="Text extraction runs locally; risk scoring and legal insights run in Demo Mode until a backend AI API is connected"
    >
      <Sparkles className="w-3 h-3 text-amber-500 animate-pulse" />
      <span>Demo Mode</span>
    </span>
  );
}
