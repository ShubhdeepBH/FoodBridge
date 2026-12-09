import React from 'react';

/**
 * FeatureCard Component
 * Demonstrates: Component Reusability and Props passing (icon, title, description, badge).
 *
 * @param {Object} props
 * @param {string} props.icon - Google Material Symbols icon identifier
 * @param {string} props.title - Title of the feature card
 * @param {string} props.description - Explanation of the feature
 * @param {string} props.badge - Category or status chip label
 */
function FeatureCard({ icon, title, description, badge }) {
  return (
    <div className="feature-card">
      <div className="feature-card-top">
        <div className="feature-icon-bubble">
          <span className="material-symbols-outlined feature-icon">{icon}</span>
        </div>
        {badge && <span className="feature-badge">{badge}</span>}
      </div>
      <h3 className="feature-card-title">{title}</h3>
      <p className="feature-card-desc">{description}</p>
    </div>
  );
}

export default FeatureCard;
