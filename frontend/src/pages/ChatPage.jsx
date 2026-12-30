import React from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import ChatPanel from '../components/chat/ChatPanel';
import { useDocuments } from '../context/DocumentsContext';
import { ArrowRight, FileText } from 'lucide-react';

export default function ChatPage() {
  const [searchParams] = useSearchParams();
  const initialDocId = searchParams.get('docId') || '';
  const { documents } = useDocuments();

  return (
    <div className="space-y-4 max-w-6xl mx-auto h-[calc(100vh-9.5rem)] flex flex-col">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
            <span>AI Legal Chatbot</span>
            <span className="text-xs px-2 py-0.5 rounded-full font-normal bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              Live RAG • Google Gemini
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ask questions about your uploaded legal documents with semantic retrieval, verified source excerpts, and page references.
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-4">
          <Link
            to="/documents"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Documents</span>
          </Link>
          {documents.length > 0 && (
            <Link
              to="/analysis"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              <span>AI Analysis</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ChatPanel initialDocId={initialDocId} />
      </div>
    </div>
  );
}
