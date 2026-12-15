import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  getAuthToken,
  getCurrentUser,
  isLoggedIn,
  logoutUser,
  saveCurrentUser
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children, initialSession = null }) {
  const readStoredSession = () => {
    if (initialSession) return initialSession;
    const valid = isLoggedIn();
    if (!valid) {
      return { user: null, token: null };
    }
    return {
      user: getCurrentUser(),
      token: getAuthToken()
    };
  };

  const [session, setSession] = useState(readStoredSession);

  const refreshSession = useCallback(() => {
    const valid = isLoggedIn();
    if (!valid) {
      setSession({ user: null, token: null });
      return { user: null, token: null };
    }
    const next = {
      user: getCurrentUser(),
      token: getAuthToken()
    };
    setSession(next);
    return next;
  }, []);

  const setAuthenticatedSession = useCallback((user, token) => {
    saveCurrentUser(user, token);
    const next = {
      user: getCurrentUser() || user,
      token: getAuthToken() || token
    };
    setSession(next);
    return next;
  }, []);

  const logout = useCallback(() => {
    logoutUser();
    setSession({ user: null, token: null });
  }, []);

  const value = useMemo(() => {
    const validNow = Boolean(session.user && session.token);
    return {
      user: validNow ? session.user : null,
      token: validNow ? session.token : null,
      isAuthenticated: validNow,
      refreshSession,
      setAuthenticatedSession,
      logout
    };
  }, [session, refreshSession, setAuthenticatedSession, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
