import React from 'react';
import { getPageHref, navigateToPage } from '../utils/navigation';

export function RoleSelectorTabs({
  selectedRole = 'donor',
  onSelectRole,
  ariaLabel = 'Role Selector',
  controlsId
}) {
  const isNgo = selectedRole === 'ngo';
  return (
    <div className="login-tabs" role="tablist" aria-label={ariaLabel}>
      <div
        className="login-tab-indicator"
        id="tabIndicator"
        style={{ transform: isNgo ? 'translateX(100%)' : 'translateX(0)' }}
      ></div>
      <button
        className={`login-tab-btn${!isNgo ? ' active' : ''}`}
        id="donorTab"
        type="button"
        role="tab"
        aria-selected={!isNgo}
        aria-controls={controlsId}
        onClick={() => onSelectRole('donor')}
      >
        I am a Donor
      </button>
      <button
        className={`login-tab-btn${isNgo ? ' active' : ''}`}
        id="ngoTab"
        type="button"
        role="tab"
        aria-selected={isNgo}
        aria-controls={controlsId}
        onClick={() => onSelectRole('ngo')}
      >
        I am an NGO
      </button>
    </div>
  );
}

export function AuthShell({ title, subtitle, onNavigate, children }) {
  return (
    <div className="login-page">
      <div className="login-glow-1" aria-hidden="true"></div>
      <div className="login-glow-2" aria-hidden="true"></div>

      <div className="login-wrapper">
        <div className="login-logo-area">
          <div className="login-logo-box">
            <span className="material-symbols-outlined" aria-hidden="true">
              spa
            </span>
          </div>
          <h1 className="login-title">{title}</h1>
          <p className="login-subtitle">{subtitle}</p>
        </div>

        <div className="login-card">
          {children}
          <div style={{ marginTop: 'var(--space-4)', textAlign: 'center', fontSize: '13px', color: 'var(--color-text-muted)' }}>
            <a
              href={getPageHref('home')}
              onClick={(e) => {
                if (typeof onNavigate === 'function') {
                  e.preventDefault();
                  navigateToPage('home', { onSpaNavigate: onNavigate });
                }
              }}
              style={{ marginRight: '12px' }}
            >
              Home
            </a>
            <a
              href={getPageHref('about')}
              onClick={(e) => {
                if (typeof onNavigate === 'function') {
                  e.preventDefault();
                  navigateToPage('about', { onSpaNavigate: onNavigate });
                }
              }}
            >
              About Us
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
