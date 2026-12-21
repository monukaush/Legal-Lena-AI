import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Copy,
  Check,
  Trash2,
  X,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useDocuments } from '../../context/DocumentsContext';
import { useToast } from '../../context/ToastContext';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import DocumentSelector from '../documents/DocumentSelector';
import SourceReferences from './SourceReferences';
import { cn } from '../../utils/cn';

export default function ChatPanel({
  initialDocId,
  onCitationClick,
  className = '',
  embedded = false,
}) {
  const { documents } = useDocuments();
  const {
    selectedDocIds,
    setSelectedDocIds,
    getMessagesForDoc,
    sendMessage,
    clearChat,
    isTyping,
    chatError,
    clearError,
    defaultSuggestions,
  } = useChat();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const messagesEndRef = useRef(null);

  // Sync initial selection when mounting or when initialDocId changes
  useEffect(() => {
    if (initialDocId) {
      setSelectedDocIds([initialDocId]);
    } else if (selectedDocIds.length === 0 && documents.length > 0) {
      setSelectedDocIds([documents[0].id]);
    }
  }, [initialDocId, documents.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep selectedDocIds valid if documents are deleted
  const activeDocIds = useMemo(
    () => selectedDocIds.filter((id) => documents.some((d) => d.id === id)),
    [selectedDocIds, documents]
  );

  const selectedDocs = useMemo(
    () => documents.filter((d) => activeDocIds.includes(d.id)),
    [documents, activeDocIds]
  );

  const messages = getMessagesForDoc(activeDocIds);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isTyping]);

  const handleSend = async (textToSend) => {
    const text = (textToSend ?? inputText).trim();
    if (!text || activeDocIds.length === 0 || isTyping) return;

    setInputText('');
    await sendMessage(activeDocIds, text, selectedDocs);
  };

  const handleCopyMessage = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    addToast({ type: 'success', message: 'Response copied to clipboard.' });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClear = () => {
    if (activeDocIds.length === 0) return;
    if (window.confirm('Clear conversation history for the selected document(s)?')) {
      clearChat(activeDocIds);
      addToast({ type: 'info', message: 'Conversation cleared.' });
    }
  };

  const handleDefaultCitationClick = (cit) => {
    if (onCitationClick) {
      onCitationClick(cit);
      return;
    }
    if (cit.docId) {
      navigate(`/analysis/${cit.docId}${cit.page ? `?page=${cit.page}` : ''}`);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs',
        className
      )}
    >
      {/* Header with Multi-Document Selector & Clear Button */}
      <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-xs">
              <Bot className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                <span>Ask Lena Assistant</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  Demo Keyword Q&amp;A (RAG-Ready)
                </span>
              </h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Searches extracted document text &amp; demo screening notes (no live LLM connected)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!embedded && documents.length > 0 && (
              <div className="w-56 sm:w-64">
                <DocumentSelector
                  documents={documents}
                  selectedIds={activeDocIds}
                  onChange={setSelectedDocIds}
                  multiple={true}
                  placeholder="Select 1 or more documents..."
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleClear}
              disabled={activeDocIds.length === 0}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              title="Clear Chat History"
              aria-label="Clear Chat History"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selected Documents Chips */}
        {selectedDocs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Active Scope ({selectedDocs.length}):
            </span>
            {selectedDocs.map((doc) => (
              <span
                key={doc.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70"
              >
                <span className="truncate max-w-[160px]">{doc.fileName}</span>
                {!embedded && selectedDocs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds(activeDocIds.filter((id) => id !== doc.id))}
                    className="hover:text-rose-500"
                    aria-label={`Remove ${doc.fileName} from chat`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Messages Area / Empty State */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {documents.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No documents available"
            description="Upload at least one PDF, DOCX, or TXT agreement to start querying documents."
            actionLabel="Upload Contract"
            onAction={() => navigate('/upload')}
            className="my-8"
          />
        ) : activeDocIds.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No documents selected"
            description="Select one or more documents from the selector above to begin asking questions."
            actionLabel="Select First Document"
            onAction={() => documents[0] && setSelectedDocIds([documents[0].id])}
            className="my-8"
          />
        ) : (
          <>
            {messages.map((msg) => {
              const isLena = msg.sender === 'lena';
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex items-start gap-2.5 max-w-[92%]',
                    isLena ? 'mr-auto' : 'ml-auto flex-row-reverse'
                  )}
                >
                  <div
                    className={cn(
                      'w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white text-[10px] font-bold shadow-xs',
                      isLena ? 'bg-indigo-600' : 'bg-slate-800 dark:bg-slate-700'
                    )}
                  >
                    {isLena ? (
                      <Bot className="w-4 h-4 text-amber-300" />
                    ) : (
                      <User className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div
                    className={cn(
                      'p-3.5 rounded-2xl space-y-2 border text-xs leading-relaxed',
                      isLena
                        ? 'bg-slate-50 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-tl-xs'
                        : 'bg-indigo-600 text-white border-indigo-700 rounded-tr-xs'
                    )}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>

                    {isLena && (
                      <SourceReferences
                        citations={msg.citations}
                        onCitationClick={handleDefaultCitationClick}
                      />
                    )}

                    {isLena && (
                      <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                        <span>Demo screening reference — verify with original text</span>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span className="text-emerald-500">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-center gap-2 text-slate-400 text-xs pl-9">
                <div className="flex gap-1 py-2 px-3 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.4s]" />
                </div>
                <span className="text-[11px] text-slate-400">
                  Searching {selectedDocs.length} selected document{selectedDocs.length > 1 ? 's' : ''}...
                </span>
              </div>
            )}

            {chatError && (
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
                <button
                  type="button"
                  onClick={clearError}
                  className="text-[11px] font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Suggested Questions Pills */}
      <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1 mb-1.5 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-500" />
          <span>Suggested Questions:</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {defaultSuggestions.map((q, i) => (
            <button
              key={i}
              type="button"
              disabled={activeDocIds.length === 0 || isTyping}
              onClick={() => handleSend(q)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 disabled:opacity-50 whitespace-nowrap transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputText}
          disabled={activeDocIds.length === 0}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            selectedDocs.length > 1
              ? `Ask across ${selectedDocs.length} selected documents...`
              : `Ask about ${selectedDocs[0]?.fileName || 'this agreement'}...`
          }
          className="flex-1 text-xs py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={!inputText.trim() || isTyping || activeDocIds.length === 0}
          className="rounded-xl px-3 py-2"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" />
        </Button>
      </form>
    </div>
  );
}
