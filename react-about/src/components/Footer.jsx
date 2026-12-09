import React from 'react';

/**
 * Footer Component
 * Demonstrates: Functional component, JSX, branding, and team member attribution.
 */
function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="footer-container">
        <div className="footer-top">
          <div className="footer-brand">
            <div className="footer-logo-row">
              <img
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuBGFtNIlnifd3ROl4aQCxf11PeKIhg9fOrPNhn2KiKFuRLCXTz8MSxFyVCwoGel-t3cOnsFiGNn6549hJ2Ms9zdGl9_K1KkFrNjI_qUWCUiN3ty0ksedeFQARi-5iuN5QqmSmSBn_eT4BAaQOFSLVV2KpC05cgyE1zeTzj3aMMO1kOyCYMMlpFvriVi1392S2MDHmUTcgSsYWQq_g4T_m_0IKsfp9BMSB75xO1CZB5N7jCPIXffjdK7"
                alt="FoodBridge Logo"
                className="footer-logo"
              />
              <span className="footer-brand-name">FoodBridge</span>
            </div>
            <p className="footer-desc">
              FoodBridge is a surplus food rescue platform connecting restaurants, caterers,
              and donors directly with non-profits to eliminate waste and nourish communities.
            </p>
          </div>

          <div className="footer-team">
            <h4 className="footer-heading">Project Team</h4>
            <div className="team-chips">
              <span className="team-chip">
                <span className="material-symbols-outlined team-icon">badge</span>
                Shubhdeep
              </span>
              <span className="team-chip">
                <span className="material-symbols-outlined team-icon">badge</span>
                Akhil
              </span>
              <span className="team-chip">
                <span className="material-symbols-outlined team-icon">badge</span>
                Arsh
              </span>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copy">
            &copy; {currentYear} FoodBridge Inc. All rights reserved.
          </p>
          <p className="footer-badge">
            FoodBridge CA2 React Milestone
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
