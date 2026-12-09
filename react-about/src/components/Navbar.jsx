import React from 'react';

/**
 * Navbar Component
 * Demonstrates: Functional component, JSX, semantic markup, and dynamic link generation.
 */
function Navbar() {
  // Returns to the main FoodBridge homepage (relative path from dist or dev port)
  const homeUrl = typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:5500/index.html'
    : '../../index.html';

  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="navbar-brand">
          <img
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuBGFtNIlnifd3ROl4aQCxf11PeKIhg9fOrPNhn2KiKFuRLCXTz8MSxFyVCwoGel-t3cOnsFiGNn6549hJ2Ms9zdGl9_K1KkFrNjI_qUWCUiN3ty0ksedeFQARi-5iuN5QqmSmSBn_eT4BAaQOFSLVV2KpC05cgyE1zeTzj3aMMO1kOyCYMMlpFvriVi1392S2MDHmUTcgSsYWQq_g4T_m_0IKsfp9BMSB75xO1CZB5N7jCPIXffjdK7"
            alt="FoodBridge Logo"
            className="navbar-logo"
          />
          <span className="navbar-title">FoodBridge</span>
        </div>
        <nav className="navbar-nav">
          <a href={homeUrl} className="nav-link">
            <span className="material-symbols-outlined nav-icon">arrow_back</span>
            Home
          </a>
          <a href="#about" className="nav-link nav-link-active">
            About
          </a>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;
