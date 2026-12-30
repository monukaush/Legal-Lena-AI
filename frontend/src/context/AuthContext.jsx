import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  changeUserPassword,
  confirmPasswordReset,
  fetchProfile,
  getSavedUser,
  hasStoredSession,
  loginUser,
  logoutUser,
  persistUser,
  registerUser,
  requestPasswordReset as requestPasswordResetApi,
  resendVerificationEmail,
  updateUserProfile,
  verifyEmailAddress,
} from '../services/authService';
import { AUTH_EXPIRED_EVENT, clearAuthTokens } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (hasStoredSession() ? getSavedUser() : null));
  const [initializing, setInitializing] = useState(() => hasStoredSession());
  const [loading, setLoading] = useState(false);

  // Hydrate authenticated user profile from Django backend on reload.
  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      if (!hasStoredSession()) {
        if (active) {
          setUser(null);
          setInitializing(false);
        }
        return;
      }

      try {
        const profile = await fetchProfile();
        if (active) {
          setUser(profile);
        }
      } catch {
        // Refresh token failed or expired -> clear session gracefully.
        clearAuthTokens();
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    hydrateSession();
    return () => {
      active = false;
    };
  }, []);

  // Listen for session expiration emitted by the single-flight refresh handler.
  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setInitializing(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, []);

  const login = useCallback(async (email, password, rememberMe = true) => {
    setLoading(true);
    try {
      const loggedUser = await loginUser({ email, password, rememberMe });
      setUser(loggedUser);
      return loggedUser;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (payload) => {
    setLoading(true);
    try {
      return await registerUser(payload);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await fetchProfile();
    setUser(profile);
    return profile;
  }, []);

  const updateProfile = useCallback(async (updates, options = {}) => {
    const result = await updateUserProfile(updates, options);
    setUser(result.user);
    persistUser(result.user);
    return result;
  }, []);

  const changePassword = useCallback(async (payload) => {
    const result = await changeUserPassword(payload);
    // Backend invalidates all existing JWTs upon password change.
    clearAuthTokens();
    setUser(null);
    return result;
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    return requestPasswordResetApi(email);
  }, []);

  const resetPassword = useCallback(async (payload) => {
    return confirmPasswordReset(payload);
  }, []);

  const verifyEmail = useCallback(async (payload) => {
    const result = await verifyEmailAddress(payload);
    if (hasStoredSession()) {
      try {
        const updatedProfile = await fetchProfile();
        setUser(updatedProfile);
      } catch {
        // Ignore if user is verifying while logged out.
      }
    }
    return result;
  }, []);

  const resendVerification = useCallback(async (email = '') => {
    return resendVerificationEmail(email);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && hasStoredSession()),
        loading,
        initializing,
        login,
        register,
        signup: register,
        logout,
        refreshProfile,
        updateProfile,
        changePassword,
        requestPasswordReset,
        resetPassword,
        verifyEmail,
        resendVerification,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
