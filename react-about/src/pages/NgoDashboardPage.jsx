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
  isExpiringSoon,
  isLiveMongoId,
  updateDonationStatusById
} from '../services/donationsService';

export function NgoDashboardContent({ onNavigate }) {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [actionBanner, setActionBanner] = useState(null);
  const [cachedFallback, setCachedFallback] = useState([]);
  const [isOfflineView, setIsOfflineView] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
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

  const ngoUserId = user?.id || user?._id || '';

  const myClaimedDonations = useMemo(() => {
    if (!ngoUserId) return [];
    return (Array.isArray(donations) ? donations : []).filter((don) => {
      if (!don) return false;
      const cId = don.claimedById || extractEntityId(don.claimedBy);
      return Boolean(cId && String(cId) === String(ngoUserId));
    });
  }, [donations, ngoUserId]);

  const activePickupCount = useMemo(() => {
    return myClaimedDonations.filter((don) => don && don.status === 'requested').length;
  }, [myClaimedDonations]);

  const availableList = useMemo(() => {
    return (Array.isArray(donations) ? donations : []).filter((don) => {
      if (!don) return false;
      if (don.status === 'available') return true;
      if (don.status === 'requested') {
        if (!ngoUserId) return false;
        const cId = don.claimedById || extractEntityId(don.claimedBy);
        return Boolean(cId && String(cId) === String(ngoUserId));
      }
      return false;
    });
  }, [donations, ngoUserId]);

  const urgentCount = useMemo(() => {
    return availableList.filter((don) => isExpiringSoon(don)).length;
  }, [availableList]);

  const showUnavailable = !loading && Boolean(errorMessage) && !isOfflineView;

  const handleMarkCompleted = async (donationId) => {
    setActionBanner(null);
    setBusyId(String(donationId));
    const result = await updateDonationStatusById(String(donationId), 'completed');
    if (result && result.ok) {
      setActionBanner({
        variant: 'success',
        message: result.message || 'Donation marked as completed.'
      });
      await loadData();
      setNotifRefreshTick((n) => n + 1);
    } else {
      setActionBanner({
        variant: 'error',
        message: (result && result.message) || 'Failed to update donation status.'
      });
    }
    setBusyId('');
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

  const handleBellClick = () => {
    if (typeof document !== 'undefined') {
      const section = document.getElementById('notificationsSection');
      if (section && typeof section.scrollIntoView === 'function') {
        section.scrollIntoView({ behavior: 'smooth' });
      }
    }
    setNotifRefreshTick((n) => n + 1);
  };

  const greetingName = user?.name ? `Welcome back, ${user.name}!` : 'Welcome back, NGO!';

  return (
    <AppLayout title="NGO Dashboard" activeNav="dashboard" onNavigate={onNavigate}>
      <section style={{ marginTop: 'var(--space-2)' }}>
        <h1 className="db-section-title" id="userGreeting" style={{ fontSize: '24px' }}>
          {greetingName}
        </h1>
        <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: '15px' }}>
          Your rescue operations are making a difference today.
        </p>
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

      <section className="db-stats-grid" aria-label="NGO stats summary">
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
              local_dining
            </span>
          </div>
          <div>
            <strong id="ngoMealsCount" style={{ fontSize: '15px' }}>
              {showUnavailable ? '—' : 'Not tracked'}
            </strong>
            <span style={{ fontSize: '11px' }}>Meals Received</span>
          </div>
        </div>

        <div
          className="stat-card stat-card--compact"
          style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        >
          <div className="stat-card__icon" style={{ background: 'var(--color-surface-low)' }}>
            <span
              className="material-symbols-outlined"
              style={{ color: 'var(--color-secondary)' }}
              aria-hidden="true"
            >
              groups
            </span>
          </div>
          <div>
            <strong id="ngoPeopleCount" style={{ fontSize: '15px' }}>
              {showUnavailable ? '—' : 'Not tracked'}
            </strong>
            <span style={{ fontSize: '11px' }}>People Served</span>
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
              co2
            </span>
          </div>
          <div>
            <strong id="ngoCo2Count" style={{ color: '#ffffff', fontSize: '18px' }}>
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
              CO2 Saved (Impact Tracking Planned)
            </span>
          </div>
        </div>
      </section>

      <section className="db-chart-card">
        <div className="db-section-header" style={{ margin: 0 }}>
          <h3 className="db-section-title" style={{ fontSize: '16px' }}>
            Monthly Impact
          </h3>
          <span className="status-chip status-chip--available">Not tracked</span>
        </div>
        <p
          style={{
            margin: 'var(--space-3) 0 0',
            color: 'var(--color-text-muted)',
            fontSize: '13px',
            lineHeight: 1.5
          }}
        >
          Monthly meals, people served, and CO2 analytics are not yet tracked in the current donation schema. Active claimed pickups below reflect live backend data.
        </p>
      </section>

      <section>
        <div className="db-section-header">
          <h2
            className="db-section-title"
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            Active Pickups &amp; Feed{' '}
            <span className="status-chip status-chip--available" id="ngoActivePickupsCount">
              {showUnavailable ? '—' : String(activePickupCount)}
            </span>
          </h2>
          <button
            className="stitch-profile"
            id="ngoNotificationsBellBtn"
            type="button"
            aria-label="Notifications"
            onClick={handleBellClick}
            style={{
              position: 'relative',
              background: 'var(--color-surface-high)',
              color: 'var(--color-text)',
              border: 0,
              width: '32px',
              height: '32px',
              cursor: 'pointer'
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
              notifications
            </span>
            {unreadCount > 0 && (
              <span
                id="ngoNotificationsUnreadDot"
                style={{
                  position: 'absolute',
                  top: '4px',
                  right: '4px',
                  width: '8px',
                  height: '8px',
                  borderRadius: '9999px',
                  background: 'var(--color-red-deep)'
                }}
              ></span>
            )}
          </button>
        </div>

        {!showUnavailable && urgentCount > 0 && (
          <div className="db-notice-banner" id="ngoUrgentNoticeBanner" style={{ marginBottom: 'var(--space-4)' }}>
            <span className="material-symbols-outlined" aria-hidden="true">
              info
            </span>
            <span>
              {`${urgentCount} donation${urgentCount > 1 ? 's' : ''} near you expire${urgentCount > 1 ? '' : 's'} in less than 2 hours.`}
            </span>
          </div>
        )}

        <div className="db-list-feed" id="ngoUpcomingPickups">
          {loading ? (
            <LoadingState label="Loading NGO feed..." />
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
          ) : availableList.length === 0 ? (
            <EmptyState
              icon="inventory_2"
              title="No Available Donations"
              body="There are no available surplus food listings at the moment. Check back soon for new donations."
            />
          ) : (
            availableList.map((item) => {
              const itemId = getDonationId(item);
              const isLiveMongo = isLiveMongoId(itemId);
              const claimedId = item.claimedById || extractEntityId(item.claimedBy);
              const isClaimedByMe = Boolean(ngoUserId && claimedId && String(claimedId) === String(ngoUserId));
              const pickupTime = formatFriendlyExpiry(item, 'Expiry not specified');

              const statusLabel =
                item.status === 'requested'
                  ? isClaimedByMe
                    ? 'Claimed by You'
                    : 'Requested'
                  : 'Available';

              const actions = [];
              if (!isOfflineView && isLiveMongo && item.status === 'requested' && isClaimedByMe) {
                actions.push({
                  key: 'complete',
                  label: busyId === itemId ? 'Completing...' : 'Mark Completed',
                  className: 'btn-ngo-complete',
                  disabled: busyId !== '',
                  style: {
                    background: 'var(--color-primary-soft)',
                    color: 'var(--color-primary-deep)'
                  },
                  onClick: () => handleMarkCompleted(itemId)
                });
              }

              return (
                <DonationCard
                  key={itemId || item.title}
                  donation={item}
                  variant="dashboard"
                  placeholderIcon="restaurant"
                  metaLine={`${item.donorName || 'Local Donor'} • ${pickupTime}`}
                  statusLabel={statusLabel}
                  detailsLabel={item.status === 'available' ? 'Claim / Details' : 'Details'}
                  isOfflineView={isOfflineView}
                  actions={actions}
                  onNavigate={onNavigate}
                />
              );
            })
          )}
        </div>
      </section>

      <NotificationPanel
        refreshTrigger={notifRefreshTick}
        onUnreadCountChange={setUnreadCount}
        onNavigate={onNavigate}
      />
    </AppLayout>
  );
}

export default function NgoDashboardPage({ onNavigate }) {
  return (
    <ProtectedRoute allowedRoles="ngo" onNavigate={onNavigate}>
      <NgoDashboardContent onNavigate={onNavigate} />
    </ProtectedRoute>
  );
}
