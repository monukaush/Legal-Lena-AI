import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import App from './App';
import './index.css';

import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { DocumentsProvider } from './context/DocumentsContext';
import { ChatProvider } from './context/ChatContext';
import { ToastProvider } from './context/ToastContext';
import { seedInitialDataIfEmpty } from './services/analysisService';

// Initialize mock analyses in LocalStorage on startup
seedInitialDataIfEmpty();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <DocumentsProvider>
            <ChatProvider>
              <ToastProvider>
                <MotionConfig reducedMotion="user">
                  <App />
                </MotionConfig>
              </ToastProvider>
            </ChatProvider>
          </DocumentsProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
