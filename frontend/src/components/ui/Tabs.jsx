import React from 'react';
import { cn } from '../../utils/cn';

export function TabsList({ children, className = '' }) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full',
        className
      )}
    >
      {children}
    </div>
  );
}

export function TabButton({ active, onClick, children, badge, icon, className = '' }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-slate-400',
        active
          ? 'bg-white text-slate-900 shadow-xs font-semibold dark:bg-slate-900 dark:text-white'
          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
        className
      )}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
      {badge !== undefined && (
        <span
          className={cn(
            'px-1.5 py-0.2 rounded-full text-[10px] font-bold',
            active
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-200'
              : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
