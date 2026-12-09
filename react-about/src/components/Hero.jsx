import React from 'react';

/**
 * Hero Component
 * Demonstrates: Functional component, JSX, clean hero section with visual imagery and badges.
 */
function Hero() {
  return (
    <section className="hero-section" id="about">
      <div className="hero-container">
        <div className="hero-content">
          <div className="hero-badge">
            <span className="material-symbols-outlined badge-icon">eco</span>
            <span>Food Rescue Initiative</span>
          </div>
          <h1 className="hero-title">
            Reducing Food Waste, Feeding Communities.
          </h1>
          <p className="hero-description">
            FoodBridge connects local restaurants, bakeries, and donors with surplus food
            directly to verified NGOs and community shelters. Together, we fight hunger,
            support local neighborhoods, and divert quality food away from landfills.
          </p>
          <div className="hero-actions">
            <a href="#mission" className="btn btn-primary">
              Our Mission
              <span className="material-symbols-outlined btn-icon">arrow_downward</span>
            </a>
            <a href="#features" className="btn btn-secondary">
              How It Works
            </a>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-image-wrapper">
            <img
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuBMkpl4CwDdbtNNZSttASfdKrCsM3yX6ck5VMTIC-1RGVsjzMLpF3qRM-vWAvh6AHhoeXC3QQESI4hi28LJZgrJcHGgzaittwwsAenib6Sp6uaIPwatX1V89XabwKjzkksIDrE-9YdkvYsB7FHpDbrie_Y6yfQeqVRG-s1x-RUf9QA0f_avEQM2nk4Kpm7YskBO_9TkyiA6DE_tb30l5F7Wh7WQMyTVnedTJYGODvLMgQ0JEZOBmQ7K"
              alt="Fresh produce packed for community food rescue"
              className="hero-image"
            />
            <div className="hero-floating-card">
              <span className="material-symbols-outlined floating-card-icon">volunteer_activism</span>
              <div>
                <strong className="floating-card-title">10,000+ Meals</strong>
                <p className="floating-card-sub">Rescued & Delivered</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Hero;
