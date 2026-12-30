import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  CHAT_SUGGESTED_QUESTIONS,
  fetchConversations as fetchConversationsApi,
  createConversation as createConversationApi,
  fetchConversationById as fetchConversationByIdApi,
  deleteConversationById as deleteConversationByIdApi,
  sendConversationMessage as sendConversationMessageApi,
} from '../services/chatService';
import { useAuth } from './AuthContext';

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const { isAuthenticated, initializing } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState(null);

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) {
      setConversations([]);
      setActiveConversation(null);
      return [];
    }
    setLoadingConversations(true);
    try {
      const list = await fetchConversationsApi();
      setConversations(list);
      return list;
    } catch (err) {
      setChatError(err?.message || 'Unable to load conversation history.');
      return [];
    } finally {
      setLoadingConversations(false);
    }
  }, [isAuthenticated]);

  // Reset and load real PostgreSQL conversations whenever auth state changes.
  useEffect(() => {
    if (initializing) return;
    if (!isAuthenticated) {
      setConversations([]);
      setActiveConversation(null);
      setSelectedDocId('');
      setChatError(null);
      return;
    }
    loadConversations();
  }, [isAuthenticated, initializing, loadConversations]);

  const selectConversation = useCallback(async (conversationId) => {
    if (!conversationId) {
      setActiveConversation(null);
      return null;
    }
    setChatError(null);
    setLoadingMessages(true);
    try {
      const detail = await fetchConversationByIdApi(conversationId);
      setActiveConversation(detail);
      if (detail?.documentId) {
        setSelectedDocId(detail.documentId);
      }
      return detail;
    } catch (err) {
      setChatError(err?.message || 'Unable to load conversation messages.');
      return null;
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const startNewConversation = useCallback(async (docId, title = '') => {
    const targetDocId = docId || selectedDocId;
    if (!targetDocId) {
      setChatError('Please select a document to start a conversation.');
      return null;
    }
    setChatError(null);
    setLoadingMessages(true);
    try {
      const created = await createConversationApi({ documentId: targetDocId, title });
      if (created) {
        setActiveConversation(created);
        setSelectedDocId(created.documentId || String(targetDocId));
        setConversations((prev) => [
          created,
          ...prev.filter((c) => c.id !== created.id),
        ]);
      }
      return created;
    } catch (err) {
      setChatError(err?.message || 'Unable to start a new conversation.');
      throw err;
    } finally {
      setLoadingMessages(false);
    }
  }, [selectedDocId]);

  const sendMessage = useCallback(
    async (question, { documentId = null } = {}) => {
      const cleanQuestion = (question || '').trim();
      if (!cleanQuestion || isSending) return null;

      setChatError(null);

      let targetConversation = activeConversation;
      const effectiveDocId = documentId || selectedDocId;

      // Auto-create a conversation when the user sends their first message with a selected document.
      if (
        !targetConversation ||
        (effectiveDocId && String(targetConversation.documentId) !== String(effectiveDocId))
      ) {
        if (!effectiveDocId) {
          setChatError('Please select a document before sending a question.');
          return null;
        }
        try {
          targetConversation = await startNewConversation(effectiveDocId);
        } catch {
          return null;
        }
      }

      if (!targetConversation) return null;

      const tempUserMsg = {
        id: `temp-user-${Date.now()}`,
        role: 'user',
        sender: 'user',
        content: cleanQuestion,
        text: cleanQuestion,
        sources: [],
        citations: [],
        createdAt: new Date().toISOString(),
        timestamp: new Date().toISOString(),
        pending: true,
      };

      setActiveConversation((prev) => {
        if (!prev || prev.id !== targetConversation.id) return prev;
        return {
          ...prev,
          messages: [...(prev.messages || []), tempUserMsg],
        };
      });

      setIsSending(true);
      try {
        const result = await sendConversationMessageApi(targetConversation.id, cleanQuestion);

        setActiveConversation((prev) => {
          if (!prev || prev.id !== targetConversation.id) return prev;
          const withoutTemp = (prev.messages || []).filter((m) => m.id !== tempUserMsg.id);
          const nextMessages = [
            ...withoutTemp,
            ...(result.userMessage ? [result.userMessage] : []),
            ...(result.assistantMessage ? [result.assistantMessage] : []),
          ];
          return {
            ...prev,
            title: result.conversationTitle || prev.title,
            messageCount: nextMessages.length,
            messages: nextMessages,
            updatedAt: new Date().toISOString(),
          };
        });

        setConversations((prev) => {
          const updatedList = prev.map((c) => {
            if (c.id !== targetConversation.id) return c;
            return {
              ...c,
              title: result.conversationTitle || c.title,
              messageCount: (c.messageCount || 0) + 2,
              updatedAt: new Date().toISOString(),
            };
          });
          updatedList.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
          return updatedList;
        });

        return result;
      } catch (err) {
        // Remove the optimistic pending user bubble on failure so DB state stays truthful.
        setActiveConversation((prev) => {
          if (!prev || prev.id !== targetConversation.id) return prev;
          return {
            ...prev,
            messages: (prev.messages || []).filter((m) => m.id !== tempUserMsg.id),
          };
        });
        setChatError(err?.message || 'Unable to generate a response right now. Please try again.');
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [activeConversation, isSending, selectedDocId, startNewConversation]
  );

  const deleteConversation = useCallback(
    async (conversationId) => {
      if (!conversationId) return false;
      setChatError(null);
      try {
        await deleteConversationByIdApi(conversationId);
        setConversations((prev) => prev.filter((c) => c.id !== String(conversationId)));
        setActiveConversation((prev) =>
          prev && prev.id === String(conversationId) ? null : prev
        );
        return true;
      } catch (err) {
        setChatError(err?.message || 'Failed to delete conversation.');
        throw err;
      }
    },
    []
  );

  const clearError = useCallback(() => setChatError(null), []);

  return (
    <ChatContext.Provider
      value={{
        conversations,
        activeConversation,
        setActiveConversation,
        selectedDocId,
        setSelectedDocId,
        loadingConversations,
        loadingMessages,
        isSending,
        isTyping: isSending,
        chatError,
        clearError,
        loadConversations,
        selectConversation,
        startNewConversation,
        sendMessage,
        deleteConversation,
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
