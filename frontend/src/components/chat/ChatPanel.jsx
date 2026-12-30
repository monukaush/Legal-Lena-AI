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
  Plus,
  AlertCircle,
  MessageSquare,
  FileText,
  Loader2,
  History,
  X,
} from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useDocuments } from '../../context/DocumentsContext';
import { useToast } from '../../context/ToastContext';
import { fetchAnalyses } from '../../services/analysisService';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import SourceReferences from './SourceReferences';
import { cn } from '../../utils/cn';

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString();
}

export default function ChatPanel({
  initialDocId,
  onCitationClick,
  className = '',
  embedded = false,
}) {
  const { documents } = useDocuments();
  const {
    conversations,
    activeConversation,
    setActiveConversation,
    selectedDocId,
    setSelectedDocId,
    loadingConversations,
    loadingMessages,
    isSending,
    chatError,
    clearError,
    selectConversation,
    startNewConversation,
    sendMessage,
    deleteConversation,
    defaultSuggestions,
  } = useChat();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);
  const [navigatingCitation, setNavigatingCitation] = useState(false);
  const messagesEndRef = useRef(null);

  // Sync initial document selection when mounting or when initialDocId changes.
  useEffect(() => {
    if (initialDocId) {
      const idStr = String(initialDocId);
      setSelectedDocId(idStr);
      // When embedded in AnalysisPage, switch to existing conversation for that doc if available.
      if (embedded) {
        const match = conversations.find((c) => String(c.documentId) === idStr);
        if (match && activeConversation?.id !== match.id) {
          selectConversation(match.id);
        } else if (!match && activeConversation && String(activeConversation.documentId) !== idStr) {
          setActiveConversation(null);
        }
      }
    } else if (!selectedDocId && documents.length > 0) {
      const readyDoc = documents.find((d) => d.extractionStatus === 'completed') || documents[0];
      setSelectedDocId(String(readyDoc.id));
    }
  }, [initialDocId, documents.length, embedded]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeDocument = useMemo(() => {
    const targetId = activeConversation?.documentId || selectedDocId;
    return documents.find((d) => String(d.id) === String(targetId)) || null;
  }, [documents, activeConversation, selectedDocId]);

  const messages = activeConversation?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleDocumentChange = (newDocId) => {
    const idStr = String(newDocId);
    setSelectedDocId(idStr);
    // Start fresh view scoped to the selected document until user picks or sends a message.
    if (activeConversation && String(activeConversation.documentId) !== idStr) {
      setActiveConversation(null);
    }
    clearError();
  };

  const handleNewConversation = async () => {
    const targetDocId = selectedDocId || activeConversation?.documentId;
    if (!targetDocId) return;
    try {
      await startNewConversation(targetDocId);
      setShowSidebarMobile(false);
    } catch {
      // Error surfaced through chatError banner
    }
  };

  const handleSelectConversation = async (convId) => {
    await selectConversation(convId);
    setShowSidebarMobile(false);
  };

  const handleSend = async (textToSend) => {
    const text = (textToSend ?? inputText).trim();
    const targetDocId = selectedDocId || activeConversation?.documentId;
    if (!text || !targetDocId || isSending) return;

    setInputText('');
    await sendMessage(text, { documentId: targetDocId });
  };

  const handleCopyMessage = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    addToast({ type: 'success', message: 'Response copied to clipboard.' });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteConversation = async (convId, e) => {
    if (e) e.stopPropagation();
    if (!convId) return;
    if (!window.confirm('Delete this conversation and all its messages permanently?')) {
      return;
    }
    try {
      await deleteConversation(convId);
      addToast({ type: 'info', message: 'Conversation deleted.' });
    } catch (err) {
      addToast({ type: 'error', message: err?.message || 'Failed to delete conversation.' });
    }
  };

  const handleDefaultCitationClick = async (cit) => {
    if (onCitationClick) {
      onCitationClick(cit);
      return;
    }
    const docId = cit.documentId ?? cit.docId;
    if (!docId || navigatingCitation) return;

    setNavigatingCitation(true);
    try {
      const res = await fetchAnalyses({ document_id: docId, page_size: 1 });
      const latestAnalysis = res?.results?.[0];
      if (latestAnalysis?.id) {
        const pageQuery = cit.page ? `?page=${cit.page}` : '';
        navigate(`/analysis/${latestAnalysis.id}${pageQuery}`);
      } else {
        addToast({
          type: 'info',
          message: 'Run AI Analysis on this document to open the interactive PDF page viewer.',
        });
        navigate('/analysis');
      }
    } catch {
      addToast({
        type: 'error',
        message: 'Could not open the document viewer for that reference.',
      });
    } finally {
      setNavigatingCitation(false);
    }
  };

  const conversationListContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
          <History className="w-3.5 h-3.5 text-indigo-500" />
          <span>Conversations</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleNewConversation}
            disabled={!selectedDocId || isSending}
            className="h-7 px-2 text-[11px] rounded-lg"
            title="New conversation"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            <span>New</span>
          </Button>
          {showSidebarMobile && (
            <button
              type="button"
              onClick={() => setShowSidebarMobile(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close history"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loadingConversations ? (
          <div className="flex items-center justify-center py-8 text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
            <span>Loading history...</span>
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-4 text-center text-[11px] text-slate-400 space-y-1">
            <MessageSquare className="w-5 h-5 mx-auto opacity-50" />
            <p>No saved conversations yet.</p>
            <p>Select a document and ask a question to begin.</p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = activeConversation?.id === conv.id;
            return (
              <div
                key={conv.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectConversation(conv.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectConversation(conv.id);
                  }
                }}
                className={cn(
                  'group flex items-start justify-between gap-2 p-2.5 rounded-xl border text-left cursor-pointer transition-colors',
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-100'
                    : 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[11px] font-semibold truncate">{conv.title}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                    <FileText className="w-3 h-3 shrink-0" />
                    <span className="truncate">{conv.documentName}</span>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {conv.messageCount || 0} msg{(conv.messageCount || 0) === 1 ? '' : 's'}
                    {conv.updatedAt ? ` • ${formatRelativeTime(conv.updatedAt)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(conv.id, e)}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-all"
                  title="Delete conversation"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const extractionReady = !activeDocument || activeDocument.extractionStatus === 'completed';

  return (
    <div
      className={cn(
        'flex h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs relative',
        className
      )}
    >
      {/* Desktop Conversation History Sidebar */}
      {!embedded && (
        <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60">
          {conversationListContent}
        </aside>
      )}

      {/* Mobile Conversation History Drawer */}
      {!embedded && showSidebarMobile && (
        <div className="lg:hidden absolute inset-0 z-30 flex">
          <div className="w-72 max-w-[85%] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-xl h-full">
            {conversationListContent}
          </div>
          <button
            type="button"
            className="flex-1 bg-slate-900/40"
            onClick={() => setShowSidebarMobile(false)}
            aria-label="Close conversation history drawer"
          />
        </div>
      )}

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Header */}
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {!embedded && (
                <button
                  type="button"
                  onClick={() => setShowSidebarMobile(true)}
                  className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Conversation History"
                  aria-label="Open conversation history"
                >
                  <History className="w-4 h-4" />
                </button>
              )}
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
                <Bot className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                  <span className="truncate">
                    {activeConversation?.title && activeConversation.title !== 'New Conversation'
                      ? activeConversation.title
                      : 'Ask Lena AI'}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                    RAG • Gemini
                  </span>
                </h3>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {activeDocument
                    ? `Grounded in ${activeDocument.fileName}`
                    : 'Select an uploaded document to ask grounded questions'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!embedded && documents.length > 0 && (
                <select
                  value={activeConversation?.documentId || selectedDocId}
                  onChange={(e) => handleDocumentChange(e.target.value)}
                  className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 max-w-[200px] sm:max-w-[240px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  aria-label="Select document for chat"
                >
                  {documents.map((doc) => (
                    <option key={doc.id} value={String(doc.id)}>
                      {doc.fileName}
                      {doc.extractionStatus !== 'completed' ? ` (${doc.extractionStatus})` : ''}
                    </option>
                  ))}
                </select>
              )}

              {activeConversation && (
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(activeConversation.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Delete Conversation"
                  aria-label="Delete Conversation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {documents.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No documents available"
              description="Upload a PDF, DOCX, or TXT legal document to start asking grounded AI questions."
              actionLabel="Upload Contract"
              onAction={() => navigate('/upload')}
              className="my-8"
            />
          ) : !activeDocument ? (
            <EmptyState
              icon={MessageSquare}
              title="Select a document"
              description="Choose an uploaded agreement from the dropdown above to begin a RAG-powered legal Q&A session."
              className="my-8"
            />
          ) : loadingMessages ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
              <span>Loading conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-lg mx-auto my-8 text-center space-y-3 p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30">
              <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <Bot className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Ask about {activeDocument.fileName}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  I retrieve relevant sections using Gemini semantic embeddings and answer strictly from the document with verified page references.
                </p>
              </div>
              {!extractionReady && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                  This document&apos;s extraction status is <strong>{activeDocument.extractionStatus}</strong>. Text extraction must complete before Q&amp;A.
                </div>
              )}
              <p className="text-[10px] text-slate-400">
                Preliminary explanation only — not a substitute for professional legal advice.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isAssistant = msg.role === 'assistant' || msg.sender === 'lena';
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex items-start gap-2.5 max-w-[92%]',
                    isAssistant ? 'mr-auto' : 'ml-auto flex-row-reverse'
                  )}
                >
                  <div
                    className={cn(
                      'w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white text-[10px] font-bold shadow-xs',
                      isAssistant ? 'bg-indigo-600' : 'bg-slate-800 dark:bg-slate-700'
                    )}
                  >
                    {isAssistant ? (
                      <Bot className="w-4 h-4 text-amber-300" />
                    ) : (
                      <User className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div
                    className={cn(
                      'p-3.5 rounded-2xl space-y-2 border text-xs leading-relaxed min-w-0',
                      isAssistant
                        ? 'bg-slate-50 dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-tl-xs'
                        : 'bg-indigo-600 text-white border-indigo-700 rounded-tr-xs'
                    )}
                  >
                    <p className="whitespace-pre-line break-words">{msg.content || msg.text}</p>

                    {isAssistant && (
                      <SourceReferences
                        sources={msg.sources || msg.citations}
                        onCitationClick={handleDefaultCitationClick}
                      />
                    )}

                    {isAssistant && (
                      <div className="flex items-center justify-between gap-3 pt-1 text-[10px] text-slate-400">
                        <span>Preliminary explanation — not legal advice</span>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content || msg.text)}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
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
            })
          )}

          {isSending && (
            <div className="flex items-center gap-2 text-slate-400 text-xs pl-9">
              <div className="flex gap-1 py-2 px-3 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.4s]" />
              </div>
              <span className="text-[11px] text-slate-400">
                Retrieving document context &amp; generating answer...
              </span>
            </div>
          )}

          {chatError && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="break-words">{chatError}</span>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="text-[11px] font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Questions */}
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
                disabled={!activeDocument || !extractionReady || isSending}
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
            disabled={!activeDocument || !extractionReady || isSending}
            onChange={(e) => setInputText(e.target.value)}
            maxLength={2000}
            placeholder={
              activeDocument
                ? `Ask a question about ${activeDocument.fileName}...`
                : 'Select a document to start chatting...'
            }
            className="flex-1 text-xs py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!inputText.trim() || isSending || !activeDocument || !extractionReady}
            className="rounded-xl px-3 py-2"
            aria-label="Send message"
          >
            <Send className="w-3.5 h-3.5" />
          </Button>
        </form>
      </div>
    </div>
  );
}
