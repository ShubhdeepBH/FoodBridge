import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AuthShell, RoleSelectorTabs } from '../components/AuthFormLayout';
import { getCurrentUser, isLoggedIn, registerAccount } from '../services/authService';
import { getDashboardPageForRole, getPageHref, navigateToPage } from '../utils/navigation';

export default function RegisterPage({ onNavigate, onRedirect }) {
  const { logout } = useAuth();
  const [selectedRole, setSelectedRole] = useState('donor');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredUser, setRegisteredUser] = useState(null);

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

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

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setErrorMessage('Please enter your name or organization name.');
      nameRef.current?.focus();
      return;
    }
    if (!trimmedEmail) {
      setErrorMessage('Please enter your email address.');
      emailRef.current?.focus();
      return;
    }
    if (emailRef.current && typeof emailRef.current.checkValidity === 'function' && !emailRef.current.checkValidity()) {
      setErrorMessage('Please provide a valid email address.');
      emailRef.current.focus();
      return;
    }
    if (!password) {
      setErrorMessage('Please enter a password.');
      passwordRef.current?.focus();
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const roleToSend = selectedRole === 'ngo' ? 'ngo' : 'donor';
      const result = await registerAccount({
        name: trimmedName,
        email: trimmedEmail,
        password,
        role: roleToSend,
        phone,
        address
      });

      if (result.ok && result.user) {
        setRegisteredUser(result.user);
        setName('');
        setEmail('');
        setPassword('');
        setPhone('');
        setAddress('');
        return;
      }

      setErrorMessage(result.message || 'Registration failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Join FoodBridge"
      subtitle="Connect surplus food with those who need it most."
      onNavigate={onNavigate}
    >
      {!registeredUser ? (
        <div id="registerFormContainer">
          <RoleSelectorTabs
            selectedRole={selectedRole}
            onSelectRole={setSelectedRole}
            ariaLabel="Registration Role Selector"
            controlsId="registerForm"
          />

          {errorMessage && (
            <div className="login-error-container visible" id="registerErrorBanner" role="alert">
              <span className="material-symbols-outlined" aria-hidden="true">
                info
              </span>
              <span id="errorMessageText">{errorMessage}</span>
            </div>
          )}

          <form className="login-form" id="registerForm" onSubmit={handleSubmit} noValidate>
            <div className="login-input-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="registerName">
                  Full Name / Organization
                </label>
              </div>
              <div className="login-input-wrapper">
                <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                  person
                </span>
                <input
                  ref={nameRef}
                  className="login-input"
                  id="registerName"
                  type="text"
                  placeholder="e.g. Raj Hotel or Hope Foundation"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-input-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="registerEmail">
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
                  id="registerEmail"
                  type="email"
                  placeholder="name@organization.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-input-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="registerPassword">
                  Password (min. 6 characters)
                </label>
              </div>
              <div className="login-input-wrapper">
                <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                  lock
                </span>
                <input
                  ref={passwordRef}
                  className="login-input"
                  id="registerPassword"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="login-input-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="registerPhone">
                  Phone Number (Optional)
                </label>
              </div>
              <div className="login-input-wrapper">
                <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                  call
                </span>
                <input
                  className="login-input"
                  id="registerPhone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="login-input-group">
              <div className="login-label-row">
                <label className="login-label" htmlFor="registerAddress">
                  Address / Location (Optional)
                </label>
              </div>
              <div className="login-input-wrapper">
                <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
                  location_on
                </span>
                <input
                  className="login-input"
                  id="registerAddress"
                  type="text"
                  placeholder="e.g. 12 Station Road, Mumbai"
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            </div>

            <button
              className="login-submit-btn"
              id="registerSubmitBtn"
              type="submit"
              disabled={submitting}
            >
              <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
              <span className="material-symbols-outlined" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <div className="login-footer-text">
            <span>Already have an account?</span>{' '}
            <a
              href={getPageHref('login')}
              onClick={(e) => {
                if (typeof onNavigate === 'function') {
                  e.preventDefault();
                  navigateToPage('login', { onSpaNavigate: onNavigate });
                }
              }}
            >
              Sign In
            </a>
          </div>
        </div>
      ) : (
        <div className="login-success-card visible" id="successCardContainer">
          <div className="success-icon-box">
            <span className="material-symbols-outlined" aria-hidden="true">
              check_circle
            </span>
          </div>
          <h2 className="success-title">Account Created!</h2>
          <div className="success-welcome" id="successWelcomeMsg">
            {`Welcome, ${registeredUser.name}!`}
          </div>

          <div className="success-details">
            <div>
              Email: <strong id="successUserEmail">{registeredUser.email}</strong>
            </div>
            <div>
              Role:{' '}
              <strong id="successUserRole" style={{ textTransform: 'capitalize' }}>
                {registeredUser.role}
              </strong>
            </div>
            <div style={{ marginTop: 'var(--space-3)', color: 'var(--color-primary-deep)' }}>
              Your account has been registered successfully. You can now sign in with your credentials to access your dashboard.
            </div>
          </div>

          <div className="success-btn-row">
            <a
              className="btn btn--primary"
              href={getPageHref('login')}
              onClick={(e) => {
                if (typeof onNavigate === 'function') {
                  e.preventDefault();
                  navigateToPage('login', { onSpaNavigate: onNavigate });
                }
              }}
              style={{ width: '100%', justifyContent: 'center', textDecoration: 'none' }}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                login
              </span>
              <span>Proceed to Sign In</span>
            </a>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
