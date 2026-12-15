import React, { useLayoutEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { getCurrentUser, isLoggedIn } from '../services/authService';
import { getDashboardPageForRole, navigateToPage } from '../utils/navigation';

export function evaluateSessionAccess(allowedRoles = null) {
  if (!isLoggedIn()) {
    return { allowed: false, reason: 'unauthenticated', redirectPage: 'login', user: null };
  }
  const user = getCurrentUser();
  if (!user || !user.role) {
    return { allowed: false, reason: 'unauthenticated', redirectPage: 'login', user: null };
  }
  if (allowedRoles) {
    const rolesList = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    if (!rolesList.includes(user.role)) {
      return {
        allowed: false,
        reason: 'role_mismatch',
        redirectPage: getDashboardPageForRole(user.role),
        user
      };
    }
  }
  return { allowed: true, reason: null, redirectPage: null, user };
}

export default function ProtectedRoute({ allowedRoles = null, children, onNavigate, onRedirect }) {
  const { isAuthenticated, user, logout } = useAuth();
  const check = evaluateSessionAccess(allowedRoles);

  const isAuthorized = check.allowed && isAuthenticated && Boolean(user);

  useLayoutEffect(() => {
    if (!check.allowed) {
      if (check.reason === 'unauthenticated') {
        logout();
      }
      if (typeof onRedirect === 'function') {
        onRedirect(check.redirectPage);
      } else {
        navigateToPage(check.redirectPage, { replace: true, onSpaNavigate: onNavigate });
      }
    }
  }, [check.allowed, check.reason, check.redirectPage, logout, onNavigate, onRedirect]);

  if (!isAuthorized) {
    return null;
  }

  return <>{children}</>;
}
