import React from 'react';
import { useAuth } from '../context/AuthContext';
import { getDashboardPageForRole, getPageHref, navigateToPage } from '../utils/navigation';

const BRAND_LOGO_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBGFtNIlnifd3ROl4aQCxf11PeKIhg9fOrPNhn2KiKFuRLCXTz8MSxFyVCwoGel-t3cOnsFiGNn6549hJ2Ms9zdGl9_K1KkFrNjI_qUWCUiN3ty0ksedeFQARi-5iuN5QqmSmSBn_eT4BAaQOFSLVV2KpC05cgyE1zeTzj3aMMO1kOyCYMMlpFvriVi1392S2MDHmUTcgSsYWQq_g4T_m_0IKsfp9BMSB75xO1CZB5N7jCPIXffjdK7';

export default function AppLayout({
  title,
  activeNav = 'dashboard',
  showBackButton = false,
  backTargetPage = null,
  backAriaLabel = 'Go Back',
  showLogout = true,
  headerActions = null,
  stickyHeader = null,
  showBottomNav = true,
  onNavigate,
  children
}) {
  const { user, logout } = useAuth();
  const role = user?.role || null;

  const handleLinkClick = (e, pageKey) => {
    if (typeof onNavigate === 'function') {
      e.preventDefault();
      navigateToPage(pageKey, { onSpaNavigate: onNavigate });
    }
  };

  const handleBack = () => {
    const fallbackTarget = backTargetPage || (role ? getDashboardPageForRole(role) : 'home');
    navigateToPage(fallbackTarget, { onSpaNavigate: onNavigate });
  };

  const handleLogoutClick = () => {
    logout();
    navigateToPage('home', { replace: true, onSpaNavigate: onNavigate });
  };

  const dashboardHref = role ? getPageHref(getDashboardPageForRole(role)) : getPageHref('home');

  return (
    <div className="stitch-page">
      <header className="stitch-header">
        <div className="stitch-header__inner">
          <div className="stitch-header__brand">
            {showBackButton ? (
              <button
                className="details-hero__back-btn"
                type="button"
                aria-label={backAriaLabel}
                onClick={handleBack}
                style={{
                  background: 'var(--color-surface-high)',
                  color: 'var(--color-text)',
                  marginRight: 'var(--space-2)'
                }}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  arrow_back
                </span>
              </button>
            ) : (
              <img className="stitch-header__logo" src={BRAND_LOGO_URL} alt="FoodBridge Logo" />
            )}
            <span className="stitch-header__title" style={{ fontSize: '20px' }}>
              {title}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {headerActions}
            <a
              href={getPageHref('about')}
              onClick={(e) => handleLinkClick(e, 'about')}
              className="db-item-card__action-btn"
              title="About FoodBridge"
              style={{ textDecoration: 'none' }}
            >
              About Us
            </a>
            {showLogout && (
              <button
                className="stitch-profile"
                id="logoutBtn"
                type="button"
                aria-label="Logout"
                title="Logout"
                onClick={handleLogoutClick}
                style={{
                  background: 'var(--color-red-deep)',
                  cursor: 'pointer',
                  border: 0
                }}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  logout
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {stickyHeader}

      <main className="stitch-main" style={stickyHeader ? { paddingTop: 0 } : undefined}>
        <div className="db-container">{children}</div>
        <div className="bottom-spacer" aria-hidden="true"></div>
      </main>

      {showBottomNav && (
        <nav className="stitch-bottom-nav" aria-label="Bottom navigation">
          <a
            className="stitch-bottom-nav__item"
            href={getPageHref('home')}
            onClick={(e) => handleLinkClick(e, 'home')}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              home
            </span>
            <span>Home</span>
          </a>

          <a
            className={`stitch-bottom-nav__item${activeNav === 'dashboard' ? ' stitch-bottom-nav__item--active' : ''}`}
            href={dashboardHref}
            aria-current={activeNav === 'dashboard' ? 'page' : undefined}
            onClick={(e) => handleLinkClick(e, role ? getDashboardPageForRole(role) : 'home')}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              dashboard
            </span>
            <span>Dashboard</span>
          </a>

          {role === 'donor' ? (
            <>
              <a
                className="stitch-bottom-nav__item"
                href={getPageHref('donate-food')}
                onClick={(e) => handleLinkClick(e, 'donate-food')}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  volunteer_activism
                </span>
                <span>Donate</span>
              </a>
              <a
                className={`stitch-bottom-nav__item${activeNav === 'browse' ? ' stitch-bottom-nav__item--active' : ''}`}
                href={getPageHref('available-donations')}
                aria-current={activeNav === 'browse' ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, 'available-donations')}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  search
                </span>
                <span>Browse</span>
              </a>
            </>
          ) : (
            <>
              <a
                className={`stitch-bottom-nav__item${activeNav === 'browse' ? ' stitch-bottom-nav__item--active' : ''}`}
                href={getPageHref('available-donations')}
                aria-current={activeNav === 'browse' ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, 'available-donations')}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  volunteer_activism
                </span>
                <span>Browse</span>
              </a>
              <a
                className={`stitch-bottom-nav__item${activeNav === 'requests' ? ' stitch-bottom-nav__item--active' : ''}`}
                href={getPageHref('my-requests')}
                aria-current={activeNav === 'requests' ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, 'my-requests')}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  handshake
                </span>
                <span>Requests</span>
              </a>
            </>
          )}

          <a
            className={`stitch-bottom-nav__item${activeNav === 'about' ? ' stitch-bottom-nav__item--active' : ''}`}
            href={getPageHref('about')}
            aria-current={activeNav === 'about' ? 'page' : undefined}
            onClick={(e) => handleLinkClick(e, 'about')}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              info
            </span>
            <span>About</span>
          </a>
        </nav>
      )}
    </div>
  );
}
