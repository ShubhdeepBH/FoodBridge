import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import AppLayout from '../components/AppLayout';
import DonationCard from '../components/DonationCard';
import ProtectedRoute from '../components/ProtectedRoute';
import {
  EmptyState,
  ErrorRetryBanner,
  LoadingState,
  OfflineUnavailableState
} from '../components/FeedbackState';
import { fetchLiveDonations, getDonationId, isExpiringSoon } from '../services/donationsService';
import { getDashboardPageForRole } from '../utils/navigation';

const CATEGORY_TABS = [
  { key: 'all', id: 'btnFilterAll', label: 'All', icon: 'tune' },
  { key: 'bakery', id: 'btnFilterBakery', label: 'Bakery' },
  { key: 'produce', id: 'btnFilterProduce', label: 'Produce' },
  { key: 'prepared', id: 'btnFilterPrepared', label: 'Prepared Meals' },
  { key: 'dairy', id: 'btnFilterDairy', label: 'Dairy & Eggs' }
];

export function AvailableDonationsContent({ onNavigate }) {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [cachedFallback, setCachedFallback] = useState([]);
  const [isOfflineView, setIsOfflineView] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    setIsOfflineView(false);
    setCachedFallback([]);

    const result = await fetchLiveDonations();
    if (result && result.ok) {
      setDonations(Array.isArray(result.donations) ? result.donations : []);
    } else {
      setDonations([]);
      setErrorMessage(
        (result && result.message) ||
          'Unable to connect to the backend server. Please make sure it is running and click Retry.'
      );
      setCachedFallback(
        result && result.hasCache && Array.isArray(result.cachedDonations)
          ? result.cachedDonations
          : []
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDonations();
  }, [loadDonations]);

  const availableCached = useMemo(() => {
    return cachedFallback.filter((don) => don && don.status === 'available');
  }, [cachedFallback]);

  const filteredList = useMemo(() => {
    let list = (Array.isArray(donations) ? donations : []).filter(
      (don) => don && don.status === 'available'
    );

    if (selectedCategory !== 'all') {
      list = list.filter((don) => don.category === selectedCategory);
    }

    const q = searchQuery.toLowerCase().trim();
    if (q) {
      list = list.filter((don) => {
        const title = (don.title || '').toLowerCase();
        const category = (don.category || '').toLowerCase();
        const location = (don.pickupLocation || '').toLowerCase();
        const donorName = (don.donorName || '').toLowerCase();
        return (
          title.includes(q) ||
          category.includes(q) ||
          location.includes(q) ||
          donorName.includes(q)
        );
      });
    }

    return [...list].sort((a, b) => new Date(a.expiry) - new Date(b.expiry));
  }, [donations, selectedCategory, searchQuery]);

  const urgentCount = useMemo(() => {
    return filteredList.filter((don) => isExpiringSoon(don)).length;
  }, [filteredList]);

  const showUnavailable = !loading && Boolean(errorMessage) && !isOfflineView;

  const enterOfflineCacheMode = () => {
    setIsOfflineView(true);
    setDonations(cachedFallback);
    setErrorMessage('');
  };

  const backTargetPage = user?.role ? getDashboardPageForRole(user.role) : 'home';

  const stickySearchBar = (
    <div className="sticky-search-wrapper">
      <div className="login-input-wrapper">
        <span className="material-symbols-outlined login-input-icon" aria-hidden="true">
          search
        </span>
        <input
          className="login-input"
          id="searchInput"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search food, categories, or donor..."
          aria-label="Search listings"
        />
      </div>

      <div className="filter-chips-scroll" role="tablist" aria-label="Category Filters">
        {CATEGORY_TABS.map((tab) => {
          const active = selectedCategory === tab.key;
          return (
            <button
              key={tab.key}
              className={`filter-pill${active ? ' filter-pill--active' : ''}`}
              id={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedCategory(tab.key)}
            >
              {tab.icon && (
                <span className="material-symbols-outlined" aria-hidden="true">
                  {tab.icon}
                </span>
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <AppLayout
      title="Browse Listings"
      activeNav="browse"
      showBackButton
      backTargetPage={backTargetPage}
      backAriaLabel="Go Back"
      stickyHeader={stickySearchBar}
      showBottomNav={user?.role === 'ngo'}
      onNavigate={onNavigate}
    >
      {errorMessage && !isOfflineView && (
        <div style={{ marginTop: 'var(--space-2)' }}>
          <ErrorRetryBanner
            id="catalogStatusBanner"
            iconId="catalogStatusIcon"
            textId="catalogStatusText"
            retryBtnId="catalogBannerRetryBtn"
            icon="error"
            message={errorMessage}
            onRetry={loadDonations}
          />
        </div>
      )}

      {isOfflineView && (
        <div style={{ marginTop: 'var(--space-2)' }}>
          <ErrorRetryBanner
            id="catalogStatusBanner"
            iconId="catalogStatusIcon"
            textId="catalogStatusText"
            retryBtnId="catalogBannerRetryBtn"
            icon="offline_bolt"
            variant="offline"
            message="Offline Cache: Showing previously saved browser listings (not live server data)."
            onRetry={loadDonations}
          />
        </div>
      )}

      {!showUnavailable && urgentCount > 0 && (
        <div
          className="db-notice-banner"
          id="urgentNoticeBanner"
          style={{ marginTop: 'var(--space-2)' }}
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            info
          </span>
          <span id="urgentNoticeText">
            {`${urgentCount} donation${urgentCount > 1 ? 's' : ''} near you expire${urgentCount > 1 ? '' : 's'} in less than 2 hours.`}
          </span>
        </div>
      )}

      <section
        className="db-list-feed"
        id="availableDonationsFeed"
        style={{ marginTop: 'var(--space-2)' }}
      >
        {loading ? (
          <LoadingState label="Loading available donations..." />
        ) : showUnavailable ? (
          <OfflineUnavailableState
            id="catalogErrorState"
            title="Live Donations Unavailable"
            message={errorMessage}
            onRetry={loadDonations}
            retryBtnId="catalogRetryBtn"
            hasCache={availableCached.length > 0}
            onViewCache={enterOfflineCacheMode}
            viewCacheBtnId="catalogViewCacheBtn"
            viewCacheLabel="View Cached Offline Listings"
          />
        ) : filteredList.length === 0 ? (
          <EmptyState
            icon="inventory_2"
            title="No Donations Found"
            body="There are no available listings matching your filters or search. Please try checking back later."
          />
        ) : (
          filteredList.map((don) => (
            <DonationCard
              key={getDonationId(don) || don.title}
              donation={don}
              variant="catalog"
              isOfflineView={isOfflineView}
              onNavigate={onNavigate}
            />
          ))
        )}
      </section>
    </AppLayout>
  );
}

export default function AvailableDonationsPage({ onNavigate }) {
  return (
    <ProtectedRoute onNavigate={onNavigate}>
      <AvailableDonationsContent onNavigate={onNavigate} />
    </ProtectedRoute>
  );
}
