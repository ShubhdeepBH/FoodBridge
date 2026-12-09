import React from 'react';

/**
 * Mission Component
 * Demonstrates: Functional component, semantic layout, explaining platform purpose and real-world impact.
 */
function Mission() {
  return (
    <section className="mission-section" id="mission">
      <div className="section-container">
        <div className="section-header">
          <span className="section-tag">Purpose & Impact</span>
          <h2 className="section-title">Our Mission</h2>
          <p className="section-subtitle">
            Every day, tons of fresh, wholesome food go to waste while families in our community face hunger.
            FoodBridge provides a direct bridge between abundance and need.
          </p>
        </div>

        <div className="mission-grid">
          <div className="mission-card">
            <div className="mission-icon-box">
              <span className="material-symbols-outlined mission-icon">handshake</span>
            </div>
            <h3 className="mission-card-title">Connecting Food Donors with NGOs</h3>
            <p className="mission-card-text">
              We empower local restaurants, bakeries, supermarkets, and hotels to quickly list their
              surplus food. Our platform instantly connects them with verified NGOs and volunteer networks
              who can claim the donation and arrange swift collection.
            </p>
          </div>

          <div className="mission-card">
            <div className="mission-icon-box">
              <span className="material-symbols-outlined mission-icon">favorite</span>
            </div>
            <h3 className="mission-card-title">Redirecting Surplus to People in Need</h3>
            <p className="mission-card-text">
              By converting potential food waste into immediate nutrition, surplus meals are redirected
              to community kitchens, homeless shelters, and vulnerable households. Every successful pickup
              brings fresh, healthy food to people who need it most.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Mission;
