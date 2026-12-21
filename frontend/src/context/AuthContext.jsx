import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  getSavedUser,
  persistUser,
  loginDemo,
  signupDemo,
  getDemoPersona,
  requestPasswordResetDemo,
  updateProfileDemo,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getSavedUser());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    persistUser(user);
  }, [user]);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const loggedUser = await loginDemo(email, password);
      setUser(loggedUser);
      return loggedUser;
    } finally {
      setLoading(false);
    }
  };

  const signup = async (name, email, password, role = 'Founder / Business Lead', organization = '') => {
    setLoading(true);
    try {
      const newUser = await signupDemo({ name, email, password, role, organization });
      setUser(newUser);
      return newUser;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
  };

  const quickDemoLogin = (role = 'Advocate') => {
    setUser(getDemoPersona(role));
  };

  const updateProfile = (updates) => {
    if (!user) return null;
    const updated = updateProfileDemo(user, updates);
    setUser(updated);
    return updated;
  };

  const requestPasswordReset = async (email) => {
    return requestPasswordResetDemo(email);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        loading,
        login,
        signup,
        logout,
        quickDemoLogin,
        updateProfile,
        requestPasswordReset,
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
