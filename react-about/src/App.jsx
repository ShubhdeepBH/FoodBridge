import React from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Mission from './components/Mission';
import FeatureCard from './components/FeatureCard';
import LearnMore from './components/LearnMore';
import Footer from './components/Footer';
import './App.css';

/**
 * Main App Component for FoodBridge About Us Page
 * Demonstrates:
 * - Functional Components composition
 * - Props passing to reusable components (FeatureCard)
 * - Clear, beginner-friendly component hierarchy
 */
function App() {
  return (
    <div className="about-app">
      {/* 1. Navigation Bar with FoodBridge logo, Home, and About links */}
      <Navbar />

      <main className="about-main">
        {/* 2. Hero Section with heading, description, and visual illustration */}
        <Hero />

        {/* 3. Our Mission Section explaining the donor-to-NGO rescue mission */}
        <Mission />

        {/* 4. Three Feature Cards (reusable component rendered with props) */}
        <section className="features-section" id="features">
          <div className="section-container">
            <div className="section-header">
              <span className="section-tag">Platform Features</span>
              <h2 className="section-title">How FoodBridge Helps</h2>
              <p className="section-subtitle">
                Three core pillars enable our community to fight food insecurity and environmental waste.
              </p>
            </div>

            <div className="features-grid">
              {/* Feature Card 1 */}
              <FeatureCard
                icon="volunteer_activism"
                badge="Donors"
                title="Donate Food"
                description="Restaurants, bakeries, and grocers can list surplus food in seconds with clear quantities, dietary tags, and pickup time windows."
              />

              {/* Feature Card 2 */}
              <FeatureCard
                icon="handshake"
                badge="Partners"
                title="Connect with NGOs"
                description="Verified charities, soup kitchens, and local shelters browse active donations on a live feed and claim items immediately."
              />

              {/* Feature Card 3 */}
              <FeatureCard
                icon="eco"
                badge="Impact"
                title="Reduce Food Waste"
                description="Edible surplus is diverted from landfills into nutritious meals, cutting greenhouse gas emissions while feeding hungry communities."
              />
            </div>
          </div>
        </section>

        {/* 5. Simple Interactive Section powered by React useState */}
        <LearnMore />
      </main>

      {/* 6. Footer with branding, description, and team members (Shubhdeep, Akhil, Arsh) */}
      <Footer />
    </div>
  );
}

export default App;
