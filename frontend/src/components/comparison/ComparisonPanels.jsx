import React from 'react';
import {
  PlusCircle,
  MinusCircle,
  Edit3,
  ShieldAlert,
  AlertTriangle,
  IndianRupee,
  Clock,
  Scale,
} from 'lucide-react';
import Card, { CardHeader, CardTitle } from '../ui/Card';
import { cn } from '../../utils/cn';

/**
 * Render word-level diff highlights (green added, rose deleted).
 */
export function InlineDiffText({ wordDiff = [] }) {
  return (
    <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 font-serif">
      {wordDiff.map((part, idx) => {
        if (part.added) {
          return (
            <ins
              key={idx}
              className="bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-300 px-0.5 rounded no-underline font-semibold"
            >
              {part.value}
            </ins>
          );
        }
        if (part.removed) {
          return (
            <del
              key={idx}
              className="bg-rose-100 text-rose-900 dark:bg-rose-950/80 dark:text-rose-300 px-0.5 rounded line-through"
            >
              {part.value}
            </del>
          );
        }
        return <span key={idx}>{part.value}</span>;
      })}
    </p>
  );
}

/**
 * Reusable panel for Added, Removed, and Modified Clauses.
 */
export function ClauseChangesPanel({
  addedClauses = [],
  removedClauses = [],
  modifiedClauses = [],
}) {
  return (
    <div className="space-y-6">
      {/* Modified Clauses */}
      <Card className="p-5 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-amber-500" />
            <span>Modified Clauses ({modifiedClauses.length})</span>
          </CardTitle>
        </CardHeader>

        {modifiedClauses.length === 0 ? (
          <p className="text-xs text-slate-400">No modified clauses detected between these versions.</p>
        ) : (
          <div className="space-y-4">
            {modifiedClauses.map((item, idx) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/10 space-y-3"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    Modified Provision #{idx + 1}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-mono font-semibold">
                    {item.similarity}% similarity
                  </span>
                </div>

                {/* Inline highlighted diff */}
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                    Highlighted Text Changes (Green = Added, Red = Removed)
                  </span>
                  <InlineDiffText wordDiff={item.wordDiff} />
                </div>

                {/* Side-by-side raw comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40">
                    <span className="font-bold text-rose-700 dark:text-rose-400 block mb-1">
                      Original Agreement:
                    </span>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item.original}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 block mb-1">
                      Updated Agreement:
                    </span>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item.updated}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Added & Removed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Added Clauses */}
        <Card className="p-5 space-y-3 border-emerald-200/70 dark:border-emerald-900/40">
          <CardHeader className="mb-0 pb-3">
            <CardTitle className="text-sm flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <PlusCircle className="w-4 h-4" />
              <span>Added Clauses ({addedClauses.length})</span>
            </CardTitle>
          </CardHeader>

          {addedClauses.length === 0 ? (
            <p className="text-xs text-slate-400">No newly added clauses detected.</p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {addedClauses.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 text-xs text-slate-800 dark:text-slate-200 leading-relaxed"
                >
                  {c.text}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Removed Clauses */}
        <Card className="p-5 space-y-3 border-rose-200/70 dark:border-rose-900/40">
          <CardHeader className="mb-0 pb-3">
            <CardTitle className="text-sm flex items-center gap-2 text-rose-700 dark:text-rose-400">
              <MinusCircle className="w-4 h-4" />
              <span>Removed Clauses ({removedClauses.length})</span>
            </CardTitle>
          </CardHeader>

          {removedClauses.length === 0 ? (
            <p className="text-xs text-slate-400">No removed clauses detected.</p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {removedClauses.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 text-xs text-slate-800 dark:text-slate-200 leading-relaxed"
                >
                  {c.text}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/**
 * Reusable Key Provision Category Comparison (Payment, Termination, Liability & Indemnity).
 */
export function CategoryComparisonPanel({ categoryComparisons }) {
  const categories = [
    { key: 'payment', icon: IndianRupee, color: 'text-amber-500' },
    { key: 'termination', icon: Clock, color: 'text-indigo-500' },
    { key: 'liability', icon: Scale, color: 'text-rose-500' },
  ];

  return (
    <div className="space-y-4">
      {categories.map(({ key, icon: Icon, color }) => {
        const cat = categoryComparisons?.[key];
        if (!cat) return null;

        return (
          <Card key={key} className="p-5 space-y-3">
            <CardHeader className="mb-0 pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Icon className={cn('w-4 h-4', color)} />
                <span>{cat.label}</span>
              </CardTitle>
            </CardHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Original Agreement ({cat.original?.length || 0} matched)
                </span>
                {cat.original?.length > 0 ? (
                  cat.original.map((txt, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      {txt}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    No explicit {cat.label.toLowerCase()} matched in original text.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Updated Agreement ({cat.updated?.length || 0} matched)
                </span>
                {cat.updated?.length > 0 ? (
                  cat.updated.map((txt, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-xl bg-indigo-50/40 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      {txt}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    No explicit {cat.label.toLowerCase()} matched in updated text.
                  </p>
                )}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * Potential Newly Introduced Risks (Explicitly labeled as Demo Functionality).
 */
export function DemoRiskComparisonPanel({ risks = [] }) {
  return (
    <Card className="p-5 space-y-4 border-amber-200/80 dark:border-amber-900/50">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Potential Newly Introduced Risks
          </h3>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
          DEMO RISK COMPARISON — Heuristic Screening Only
        </span>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        This section uses keyword-pattern screening on newly added or modified text as a frontend demo preview. It is not a legal risk determination — verify all changes with qualified counsel.
      </p>

      {risks.length === 0 ? (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
          No keyword-matched risk signals detected in the added or modified text blocks.
        </div>
      ) : (
        <div className="space-y-3">
          {risks.map((risk, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  {risk.title}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-semibold uppercase">
                  {risk.changeType} • {risk.severity}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{risk.note}</p>
              <p className="text-[11px] italic text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-900/60 p-2 rounded border border-slate-200/60 dark:border-slate-800">
                "{risk.excerpt}"
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
