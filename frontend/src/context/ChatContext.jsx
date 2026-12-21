import React, { createContext, useContext, useState, useEffect } from 'react';
import { STORAGE_KEYS } from '../services/apiConfig';
import {
  CHAT_SUGGESTED_QUESTIONS,
  generateMultiDocAnswer,
  futureRagChatProvider,
} from '../services/chatService';

const ChatContext = createContext(null);

export function buildChatThreadKey(docIdsOrId) {
  if (Array.isArray(docIdsOrId)) {
    const clean = [...new Set(docIdsOrId.filter(Boolean))].sort();
    return clean.length > 0 ? clean.join('__') : '';
  }
  return docIdsOrId || '';
}

function buildWelcomeMessage(docCount = 1) {
  return {
    id: 'msg-welcome',
    sender: 'lena',
    timestamp: new Date().toISOString(),
    text:
      docCount > 1
        ? `Demo Q&A Assistant ready across ${docCount} selected documents. Ask me to summarize, compare termination conditions, identify financial risks, or check which document has the highest demo risk score.`
        : 'Demo Q&A Assistant ready. I can search extracted document text (and demo screening notes) with page references. Ask a question below or pick a suggested prompt.',
    citations: [],
    isDemoResponse: true,
  };
}

export function ChatProvider({ children }) {
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [conversations, setConversations] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.chatHistory);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to parse chat history:', e);
    }
    return {};
  });

  const [isTyping, setIsTyping] = useState(false);
  const [chatError, setChatError] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.chatHistory, JSON.stringify(conversations));
    } catch (e) {
      console.warn('Failed to persist chat history:', e);
    }
  }, [conversations]);

  const toggleDocSelection = (docId) => {
    if (!docId) return;
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const selectSingleDoc = (docId) => {
    setSelectedDocIds(docId ? [docId] : []);
  };

  const getMessagesForDoc = (docIdsOrId) => {
    const key = buildChatThreadKey(docIdsOrId);
    if (!key) return [];
    const count = Array.isArray(docIdsOrId) ? docIdsOrId.length : 1;
    return conversations[key] || [buildWelcomeMessage(count)];
  };

  const sendMessage = async (docIdsOrId, userQuestion, selectedDocsOrDoc) => {
    const key = buildChatThreadKey(docIdsOrId);
    if (!key || !userQuestion?.trim()) return;

    const docsList = Array.isArray(selectedDocsOrDoc)
      ? selectedDocsOrDoc.filter(Boolean)
      : selectedDocsOrDoc
      ? [selectedDocsOrDoc]
      : [];

    setChatError(null);

    const userMessage = {
      id: 'usr-msg-' + Date.now(),
      sender: 'user',
      timestamp: new Date().toISOString(),
      text: userQuestion.trim(),
    };

    setConversations((prev) => {
      const existing = prev[key] || [buildWelcomeMessage(docsList.length || 1)];
      return {
        ...prev,
        [key]: [...existing, userMessage],
      };
    });

    setIsTyping(true);

    try {
      // Brief non-blocking demo pause for responsive feedback
      await new Promise((res) => setTimeout(res, 450));

      let response;
      if (futureRagChatProvider.isConfigured()) {
        response = await futureRagChatProvider.query({
          question: userQuestion.trim(),
          documentIds: docsList.map((d) => d.id),
        });
      } else {
        response = await generateMultiDocAnswer(userQuestion, docsList);
      }

      const lenaMessage = {
        id: 'lena-msg-' + Date.now(),
        sender: 'lena',
        timestamp: new Date().toISOString(),
        text: response.text,
        citations: response.citations || [],
        isDemoResponse: response.mode !== 'rag',
      };

      setConversations((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), lenaMessage],
      }));
    } catch (err) {
      console.error('Chat error:', err);
      setChatError(err?.message || 'Unable to generate a response for the selected documents.');
    } finally {
      setIsTyping(false);
    }
  };

  const clearChat = (docIdsOrId) => {
    const key = buildChatThreadKey(docIdsOrId);
    if (!key) return;
    setChatError(null);
    setConversations((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const clearError = () => setChatError(null);

  return (
    <ChatContext.Provider
      value={{
        activeDocId: selectedDocIds[0] || null,
        setActiveDocId: selectSingleDoc,
        selectedDocIds,
        setSelectedDocIds,
        toggleDocSelection,
        selectSingleDoc,
        getMessagesForDoc,
        sendMessage,
        clearChat,
        isTyping,
        chatError,
        clearError,
        defaultSuggestions: CHAT_SUGGESTED_QUESTIONS,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}
