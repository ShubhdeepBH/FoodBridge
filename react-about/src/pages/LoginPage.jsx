import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AuthShell, RoleSelectorTabs } from '../components/AuthFormLayout';
import { getCurrentUser, isLoggedIn, loginWithCredentials } from '../services/authService';
import { getDashboardPageForRole, getPageHref, navigateToPage } from '../utils/navigation';

export default function LoginPage({ onNavigate, onRedirect }) {
  const { setAuthenticatedSession, logout } = useAuth();
  const [selectedTab, setSelectedTab] = useState('donor');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef(null);

  useEffect(() => {
    if (isLoggedIn()) {
      const user = getCurrentUser();
      if (user && user.role) {
        const target = getDashboardPageForRole(user.role);
        if (typeof onRedirect === 'function') {
          onRedirect(target);
        } else {
          navigateToPage(target, { replace: true, onSpaNavigate: onNavigate });
        }
        return;
      }
    }
    logout();
  }, [logout, onNavigate, onRedirect]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.trim() === '') {
      setErrorMessage('Please fill out both email and password fields.');
      return;
    }

    if (emailRef.current && typeof emailRef.current.checkValidity === 'function' && !emailRef.current.checkValidity()) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginWithCredentials({ email: trimmedEmail, password });
      if (result.ok) {
        setAuthenticatedSession(result.user, result.token);
        const target = getDashboardPageForRole(result.user.role);
        if (typeof onRedirect === 'function') {
          onRedirect(target);
        } else {
          navigateToPage(target, { replace: true, onSpaNavigate: onNavigate });
        }
        return;
      }
      setErrorMessage(result.message || 'Invalid email or password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="FoodBridge"
      subtitle="Connecting surplus to those who need it most."
      onNavigate={onNavigate}
    >
      <div id="loginFormContainer">
        <RoleSelectorTabs
          selectedRole={selectedTab}
          onSelectRole={setSelectedTab}
          ariaLabel="Sign-in Role Selector"
          controlsId="loginForm"
        />

        {errorMessage && (
          <div className="login-error-container visible" id="loginErrorBanner" role="alert">
            <span className="material-symbols-outlined" aria-hidden="true">
              info
            </span>
            <span id="errorMessageText">{errorMessage}</span>
          </div>
        )}

        <form className="login-form" id="loginForm" onSubmit={handleSubmit} noValidate>
          <div className="login-input-group">
            <div className="login-label-row">
              <label className="login-label" htmlFor="loginEmail">
                Email Address
              </label>
            </div>
            <div className="login-input-wrapper">
              <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                mail
              </span>
              <input
                ref={emailRef}
                className="login-input"
                id="loginEmail"
                type="email"
                placeholder="name@organization.com"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="login-input-group">
            <div className="login-label-row">
              <label className="login-label" htmlFor="loginPassword">
                Password
              </label>
            </div>
            <div className="login-input-wrapper">
              <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                lock
              </span>
              <input
                className="login-input"
                id="loginPassword"
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button className="login-submit-btn" id="loginSubmitBtn" type="submit" disabled={submitting}>
            <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            <span className="material-symbols-outlined" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </form>

        <div className="login-footer-text">
          <span>New to FoodBridge?</span>{' '}
          <a
            href={getPageHref('register')}
            onClick={(e) => {
              if (typeof onNavigate === 'function') {
                e.preventDefault();
                navigateToPage('register', { onSpaNavigate: onNavigate });
              }
            }}
          >
            Create an Account
          </a>
        </div>
      </div>
    </AuthShell>
  );
}
