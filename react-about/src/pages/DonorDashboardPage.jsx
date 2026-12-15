import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import AppLayout from '../components/AppLayout';
import DonationCard from '../components/DonationCard';
import NotificationPanel from '../components/NotificationPanel';
import ProtectedRoute from '../components/ProtectedRoute';
import {
  EmptyState,
  ErrorRetryBanner,
  LoadingState,
  OfflineUnavailableState
} from '../components/FeedbackState';
import {
  extractEntityId,
  fetchLiveDonations,
  formatFriendlyExpiry,
  getDonationId,
  isLiveMongoId,
  updateDonationStatusById
} from '../services/donationsService';
import { getPageHref, navigateToPage } from '../utils/navigation';

export function DonorDashboardContent({ onNavigate }) {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [actionBanner, setActionBanner] = useState(null);
  const [cachedFallback, setCachedFallback] = useState([]);
  const [isOfflineView, setIsOfflineView] = useState(false);
  const [busyActionKey, setBusyActionKey] = useState('');
  const [notifRefreshTick, setNotifRefreshTick] = useState(0);

  const loadData = useCallback(async () => {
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
          'Unable to connect to the backend server. Ensure the API server is running on port 5000 and click Retry.'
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
    loadData();
  }, [loadData]);

  const donorId = user?.id || user?._id || '';

  const myDonations = useMemo(() => {
    return (Array.isArray(donations) ? donations : []).filter((don) => {
      if (!don) return false;
      const dId = don.donorId || extractEntityId(don.donor);
      return dId !== null && dId !== undefined && String(dId) === String(donorId);
    });
  }, [donations, donorId]);

  const activeItems = useMemo(() => {
    return myDonations.filter((don) => don && don.status !== 'completed' && don.status !== 'cancelled');
  }, [myDonations]);

  const activeCount = useMemo(() => {
    return myDonations.filter((don) => don && (don.status === 'available' || don.status === 'requested')).length;
  }, [myDonations]);

  const showUnavailable = !loading && Boolean(errorMessage) && !isOfflineView;

  const handleStatusUpdate = async (donationId, targetStatus) => {
    setActionBanner(null);
    setBusyActionKey(`${donationId}:${targetStatus}`);
    const result = await updateDonationStatusById(String(donationId), targetStatus);
    if (result && result.ok) {
      setActionBanner({
        variant: 'success',
        message: result.message || `Donation marked as ${targetStatus}.`
      });
      await loadData();
      setNotifRefreshTick((n) => n + 1);
    } else {
      setActionBanner({
        variant: 'error',
        message: (result && result.message) || 'Failed to update donation status.'
      });
    }
    setBusyActionKey('');
  };

  const enterOfflineCacheMode = () => {
    setIsOfflineView(true);
    setDonations(cachedFallback);
    setErrorMessage('');
    setActionBanner({
      variant: 'offline',
      icon: 'offline_bolt',
      message: 'Offline Cache: Showing previously saved browser data (not live server data; read-only).'
    });
  };

  const greetingName = user?.name ? `Welcome back, ${user.name}!` : 'Welcome back!';

  return (
    <AppLayout title="Donor Dashboard" activeNav="dashboard" onNavigate={onNavigate}>
      <section className="db-welcome-card">
        <h1 className="db-welcome-card__title" id="userGreeting">
          {greetingName}
        </h1>
        <p className="db-welcome-card__subtitle">Your surplus is making a difference today.</p>
        <a
          className="db-welcome-card__btn"
          href={getPageHref('donate-food')}
          onClick={(e) => {
            if (typeof onNavigate === 'function') {
              e.preventDefault();
              navigateToPage('donate-food', { onSpaNavigate: onNavigate });
            }
          }}
        >
          <span className="material-symbols-outlined" aria-hidden="true">
            volunteer_activism
          </span>
          <span>Donate Now</span>
        </a>
        <span className="material-symbols-outlined db-welcome-card__bg-icon" aria-hidden="true">
          volunteer_activism
        </span>
      </section>

      {errorMessage && !isOfflineView && (
        <ErrorRetryBanner
          id="dashboardErrorBanner"
          iconId="dashboardErrorIcon"
          textId="dashboardErrorText"
          retryBtnId="dashboardRetryBtn"
          icon="cloud_off"
          message={errorMessage}
          onRetry={loadData}
        />
      )}

      {actionBanner && (
        <ErrorRetryBanner
          id="dashboardActionBanner"
          icon={actionBanner.icon || (actionBanner.variant === 'error' ? 'error' : 'info')}
          variant={actionBanner.variant}
          message={actionBanner.message}
        />
      )}

      <section className="db-stats-grid" aria-label="Donation statistics">
        <div
          className="stat-card stat-card--compact"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        >
          <div className="stat-card__icon" style={{ background: 'var(--color-surface-low)' }}>
            <span className="material-symbols-outlined" aria-hidden="true">
              inventory_2
            </span>
          </div>
          <div>
            <strong id="statDonorTotal">{showUnavailable ? '—' : myDonations.length}</strong>
            <span style={{ fontSize: '11px' }}>Total Listings</span>
          </div>
        </div>

        <div
          className="stat-card stat-card--compact"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        >
          <div className="stat-card__icon" style={{ background: 'var(--color-primary-soft)' }}>
            <span
              className="material-symbols-outlined"
              style={{ color: 'var(--color-primary)' }}
              aria-hidden="true"
            >
              local_mall
            </span>
          </div>
          <div>
            <strong id="statDonorActive" style={{ color: 'var(--color-primary)' }}>
              {showUnavailable ? '—' : activeCount}
            </strong>
            <span style={{ fontSize: '11px' }}>Active Listings</span>
          </div>
        </div>

        <div
          className="stat-card stat-card--compact db-stat-card--full"
          style={{ background: 'var(--color-primary-deep)', color: '#ffffff', border: 0 }}
        >
          <div
            className="stat-card__icon"
            style={{ background: 'rgba(255,255,255,0.15)', color: '#ffffff' }}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              eco
            </span>
          </div>
          <div>
            <strong id="statDonorImpact" style={{ color: '#ffffff', fontSize: '18px' }}>
              {showUnavailable ? '—' : 'Not tracked'}
            </strong>
            <span
              style={{
                fontSize: '11px',
                color: 'rgba(255,255,255,0.85)',
                textTransform: 'uppercase',
                fontWeight: 700
              }}
            >
              Meals Provided (Impact Tracking Planned)
            </span>
          </div>
        </div>
      </section>

      <section>
        <div className="db-section-header">
          <h2 className="db-section-title">Active Donations</h2>
          <a
            className="db-section-link"
            href={getPageHref('available-donations')}
            onClick={(e) => {
              if (typeof onNavigate === 'function') {
                e.preventDefault();
                navigateToPage('available-donations', { onSpaNavigate: onNavigate });
              }
            }}
          >
            <span>View All</span>
            <span className="material-symbols-outlined" aria-hidden="true">
              chevron_right
            </span>
          </a>
        </div>

        <div className="db-list-feed" id="activeDonationsList">
          {loading ? (
            <LoadingState label="Loading donor listings..." />
          ) : showUnavailable ? (
            <OfflineUnavailableState
              title="Live Dashboard Data Unavailable"
              message={errorMessage}
              onRetry={loadData}
              retryBtnId="dashboardFeedRetryBtn"
              hasCache={cachedFallback.length > 0}
              onViewCache={enterOfflineCacheMode}
              viewCacheBtnId="dashboardShowCacheBtn"
              viewCacheLabel="View Cached Offline Data"
            />
          ) : activeItems.length === 0 ? (
            <EmptyState
              icon="inventory_2"
              title="No Active Listings"
              body="You haven't listed any surplus food yet. Let's list some food and feed the community."
            />
          ) : (
            activeItems.map((item) => {
              const itemId = getDonationId(item);
              const isLiveMongo = isLiveMongoId(itemId);
              const expiryText = formatFriendlyExpiry(item, 'Expiring soon');
              const claimedNote =
                item.status === 'requested' && item.claimedByName
                  ? ` • Claimed by ${item.claimedByName}`
                  : '';

              const actions = [];
              if (!isOfflineView && isLiveMongo && item.status === 'requested') {
                actions.push({
                  key: 'complete',
                  label: busyActionKey === `${itemId}:completed` ? 'Completing...' : 'Complete',
                  className: 'btn-donor-complete',
                  disabled: busyActionKey !== '',
                  style: {
                    background: 'var(--color-primary-soft)',
                    color: 'var(--color-primary-deep)'
                  },
                  onClick: () => handleStatusUpdate(itemId, 'completed')
                });
              }
              if (
                !isOfflineView &&
                isLiveMongo &&
                (item.status === 'available' || item.status === 'requested')
              ) {
                actions.push({
                  key: 'cancel',
                  label: busyActionKey === `${itemId}:cancelled` ? 'Cancelling...' : 'Cancel',
                  className: 'btn-donor-cancel',
                  disabled: busyActionKey !== '',
                  style: {
                    background: 'var(--color-red-soft)',
                    color: 'var(--color-red-deep)'
                  },
                  onClick: () => handleStatusUpdate(itemId, 'cancelled')
                });
              }

              return (
                <DonationCard
                  key={itemId || item.title}
                  donation={item}
                  variant="dashboard"
                  placeholderIcon="local_dining"
                  metaLine={`${item.quantity || ''} • ${expiryText}${claimedNote}`}
                  isOfflineView={isOfflineView}
                  actions={actions}
                  onNavigate={onNavigate}
                />
              );
            })
          )}
        </div>
      </section>

      <NotificationPanel refreshTrigger={notifRefreshTick} onNavigate={onNavigate} />
    </AppLayout>
  );
}

export default function DonorDashboardPage({ onNavigate }) {
  return (
    <ProtectedRoute allowedRoles="donor" onNavigate={onNavigate}>
      <DonorDashboardContent onNavigate={onNavigate} />
    </ProtectedRoute>
  );
}
