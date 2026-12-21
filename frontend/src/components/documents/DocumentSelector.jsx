import React, { useState } from 'react';
import { FileText, Check, Search, ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn';
import RiskBadge from '../ui/RiskBadge';

/**
 * Reusable Document Selector supporting both single-document and multi-document selection.
 */
export default function DocumentSelector({
  documents = [],
  selectedIds = [],
  onChange,
  multiple = false,
  label,
  placeholder = 'Select document(s)...',
  className = '',
  excludeId = null,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const availableDocs = documents.filter((d) => !excludeId || d.id !== excludeId);
  const filteredDocs = availableDocs.filter(
    (d) =>
      d.fileName.toLowerCase().includes(query.toLowerCase()) ||
      (d.documentType || '').toLowerCase().includes(query.toLowerCase())
  );

  const selectedDocs = availableDocs.filter((d) => selectedIds.includes(d.id));

  const handleToggle = (docId) => {
    if (!multiple) {
      onChange([docId]);
      setOpen(false);
      return;
    }

    if (selectedIds.includes(docId)) {
      onChange(selectedIds.filter((id) => id !== docId));
    } else {
      onChange([...selectedIds, docId]);
    }
  };

  return (
    <div className={cn('relative', className)}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          {label}
        </label>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="truncate font-medium">
            {selectedDocs.length === 0
              ? placeholder
              : multiple
              ? `${selectedDocs.length} document${selectedDocs.length > 1 ? 's' : ''} selected`
              : selectedDocs[0].fileName}
          </span>
        </div>
        <ChevronDown className={cn('w-4 h-4 text-slate-400 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            {/* Search & Quick Multi Controls */}
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter documents..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              {multiple && availableDocs.length > 1 && (
                <div className="flex items-center justify-between text-[11px] px-1">
                  <button
                    type="button"
                    onClick={() => onChange(availableDocs.map((d) => d.id))}
                    className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
                  >
                    Select All ({availableDocs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Clear Selection
                  </button>
                </div>
              )}
            </div>

            {/* Document List */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredDocs.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No matching documents found.
                </div>
              ) : (
                filteredDocs.map((doc) => {
                  const isSelected = selectedIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleToggle(doc.id)}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors',
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'w-4 h-4 rounded flex items-center justify-center shrink-0 border',
                            isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          )}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {doc.fileName}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {doc.documentType} • {doc.pageCount || 1} pages
                            {doc.requiresOcr ? ' • OCR Required' : ''}
                          </p>
                        </div>
                      </div>
                      <RiskBadge level={doc.riskScore?.level || 'low'} size="sm" showIcon={false} />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
