import React from 'react';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import Mission from '../components/Mission';
import FeatureCard from '../components/FeatureCard';
import LearnMore from '../components/LearnMore';
import Footer from '../components/Footer';

export default function AboutPage({ onNavigate }) {
  return (
    <div className="about-app">
      <Navbar onNavigate={onNavigate} />

      <main className="about-main">
        <Hero />
        <Mission />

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
              <FeatureCard
                icon="volunteer_activism"
                badge="Donors"
                title="Donate Food"
                description="Restaurants, bakeries, and grocers can list surplus food in seconds with clear quantities, dietary tags, and pickup time windows."
              />

              <FeatureCard
                icon="handshake"
                badge="Partners"
                title="Connect with NGOs"
                description="Verified charities, soup kitchens, and local shelters browse active donations on a live feed and claim items immediately."
              />

              <FeatureCard
                icon="eco"
                badge="Impact"
                title="Reduce Food Waste"
                description="Edible surplus is diverted from landfills into nutritious meals, cutting greenhouse gas emissions while feeding hungry communities."
              />
            </div>
          </div>
        </section>

        <LearnMore />
      </main>

      <Footer />
    </div>
  );
}
