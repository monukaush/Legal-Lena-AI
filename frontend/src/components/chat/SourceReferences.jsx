import React from 'react';
import { FileText, ExternalLink } from 'lucide-react';

/**
 * Displays verified source references (document name, page number, and verbatim excerpt)
 * returned by the backend RAG pipeline. Clicking a reference navigates directly to the page.
 */
export default function SourceReferences({ sources = [], citations = [], onCitationClick }) {
  const items = Array.isArray(sources) && sources.length > 0 ? sources : citations;
  if (!items || items.length === 0) return null;

  return (
    <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
        Verified Source References ({items.length})
      </span>

      <div className="space-y-1.5">
        {items.map((src, idx) => {
          const docId = src.documentId ?? src.docId ?? null;
          const docName = src.documentName ?? src.docName ?? 'Document';
          const page = src.pageNumber ?? src.page ?? null;
          const excerpt = src.excerpt || '';
          const label = page ? `${docName} • Page ${page}` : docName;

          return (
            <div
              key={`${docId || 'doc'}-${page || 'p'}-${idx}`}
              className="rounded-lg border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/35 p-2 space-y-1"
            >
              <button
                type="button"
                onClick={() =>
                  onCitationClick &&
                  onCitationClick({
                    docId,
                    documentId: docId,
                    docName,
                    documentName: docName,
                    page,
                    pageNumber: page,
                    excerpt,
                    label,
                  })
                }
                className="w-full flex items-center justify-between gap-2 text-left group"
                title={page ? `Open ${docName} at page ${page}` : `Open ${docName}`}
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 group-hover:underline truncate">
                  <FileText className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                <ExternalLink className="w-3 h-3 text-indigo-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 shrink-0" />
              </button>

              {excerpt && (
                <blockquote className="text-[11px] italic text-slate-600 dark:text-slate-300 border-l-2 border-indigo-300 dark:border-indigo-700 pl-2 leading-relaxed">
                  &ldquo;{excerpt}&rdquo;
                </blockquote>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
