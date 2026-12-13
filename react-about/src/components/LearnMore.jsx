import React, { useState } from 'react';

/**
 * LearnMore Component
 * Demonstrates:
 * 1. React useState Hook for managing local component state
 * 2. Event handling with onClick
 * 3. Conditional rendering in JSX ({showDetails && ...})
 */
function LearnMore() {
  // useState hook: holds boolean state whether additional details are visible
  const [showDetails, setShowDetails] = useState(false);

  // Event handler function that toggles state between true and false
  const handleToggle = () => {
    setShowDetails(!showDetails);
  };

  return (
    <section className="learn-more-section">
      <div className="section-container">
        <div className="learn-more-card">
          <div className="learn-more-header">
            <div className="learn-more-icon-box">
              <span className="material-symbols-outlined learn-more-icon">info</span>
            </div>
            <div>
              <h3 className="learn-more-title">Want to Know More About the FoodBridge Process?</h3>
              <p className="learn-more-subtitle">
                Click below to see how our platform coordinates food rescues from start to finish.
              </p>
            </div>
          </div>

          <div className="learn-more-action">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleToggle}
              aria-expanded={showDetails}
            >
              <span>{showDetails ? 'Show Less' : 'Learn More'}</span>
              <span className="material-symbols-outlined btn-icon">
                {showDetails ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
              </span>
            </button>
          </div>

          {/* Conditional rendering using React state */}
          {showDetails && (
            <div className="learn-more-expanded-content">
              <div className="learn-more-step">
                <span className="step-badge">Step 1</span>
                <h4>Donor Submits Surplus</h4>
                <p>Restaurants and grocers input meal items, portions, and safe pickup hours in seconds.</p>
              </div>
              <div className="learn-more-step">
                <span className="step-badge">Step 2</span>
                <h4>Claim &amp; Lifecycle Notifications</h4>
                <p>NGOs browse live listings in MongoDB and claim donations; claim, completion, and cancellation notifications update when dashboards load or refresh.</p>
              </div>
              <div className="learn-more-step">
                <span className="step-badge">Step 3</span>
                <h4>Community Distribution</h4>
                <p>Volunteers collect the food safely and distribute it to shelters and local families.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default LearnMore;
