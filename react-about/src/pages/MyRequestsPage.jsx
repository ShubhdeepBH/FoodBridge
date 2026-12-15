import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AppLayout from '../components/AppLayout';
import DonationCard from '../components/DonationCard';
import ProtectedRoute from '../components/ProtectedRoute';
import {
  EmptyState,
  ErrorRetryBanner,
  LoadingState,
  OfflineUnavailableState
} from '../components/FeedbackState';
import {
  fetchMyRequests,
  formatFriendlyExpiry,
  getDonationId,
  updateDonationStatusById
} from '../services/donationsService';
import { getPageHref, navigateToPage } from '../utils/navigation';

const REQUEST_FILTER_TABS = [
  { key: 'all', id: 'btnFilterReqAll', label: 'All' },
  { key: 'requested', id: 'btnFilterReqRequested', label: 'Requested' },
  { key: 'completed', id: 'btnFilterReqCompleted', label: 'Completed' },
  { key: 'cancelled', id: 'btnFilterReqCancelled', label: 'Cancelled' }
];

export function MyRequestsContent({ onNavigate }) {
  const [requests, setRequests] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busyActionKey, setBusyActionKey] = useState('');

  const loadRequests = useCallback(async (keepFeedback = false) => {
    setLoading(true);
    setErrorMessage('');
    if (!keepFeedback) {
      setFeedback(null);
    }

    const result = await fetchMyRequests();
    if (result && result.ok) {
      setRequests(Array.isArray(result.donations) ? result.donations : []);
    } else {
      const msg =
        (result && result.message) ||
        'Failed to load your requests. Please make sure the backend server is running and click Retry.';
      setRequests([]);
      setErrorMessage(msg);
      setFeedback({ variant: 'error', message: msg });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRequests(false);
  }, [loadRequests]);

  const filteredRequests = useMemo(() => {
    return (Array.isArray(requests) ? requests : []).filter((item) => {
      if (!item) return false;
      if (selectedFilter === 'all') return true;
      return String(item.status || '').toLowerCase().trim() === selectedFilter;
    });
  }, [requests, selectedFilter]);

  const handleStatusAction = async (donationId, newStatus) => {
    setFeedback(null);
    setBusyActionKey(`${donationId}:${newStatus}`);
    const result = await updateDonationStatusById(String(donationId), newStatus);
    if (result && result.ok) {
      setFeedback({
        variant: 'success',
        message: result.message || `Donation marked as ${newStatus}.`
      });
      await loadRequests(true);
    } else {
      setFeedback({
        variant: 'error',
        message: (result && result.message) || 'Failed to update donation status.'
      });
    }
    setBusyActionKey('');
  };

  const stickyFilterTabs = (
    <div className="sticky-search-wrapper">
      <div className="filter-chips-scroll" role="tablist" aria-label="Request Status Filters">
        {REQUEST_FILTER_TABS.map((tab) => {
          const active = selectedFilter === tab.key;
          return (
            <button
              key={tab.key}
              className={`filter-pill${active ? ' filter-pill--active' : ''}`}
              id={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedFilter(tab.key)}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const emptyTitle =
    selectedFilter === 'all'
      ? 'No Claimed Donations Yet'
      : `No ${selectedFilter.charAt(0).toUpperCase() + selectedFilter.slice(1)} Requests`;
  const emptyBody =
    selectedFilter === 'all'
      ? 'Browse available surplus food listings and claim donations for your community.'
      : 'There are no requests matching this status filter right now.';

  return (
    <AppLayout
      title="My Requests"
      activeNav="requests"
      showBackButton
      backTargetPage="ngo-dashboard"
      backAriaLabel="Back to NGO Dashboard"
      stickyHeader={stickyFilterTabs}
      onNavigate={onNavigate}
    >
      <section style={{ marginTop: 'var(--space-2)' }}>
        <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '14px' }}>
          Track donations claimed by your organization and mark completed pickups.
        </p>
      </section>

      {feedback && (
        <ErrorRetryBanner
          id="requestsFeedbackBanner"
          textId="requestsFeedbackText"
          variant={feedback.variant}
          icon={feedback.variant === 'success' ? 'check_circle' : 'info'}
          message={feedback.message}
        />
      )}

      <section className="db-list-feed" id="myRequestsFeed">
        {loading ? (
          <LoadingState label="Loading claimed requests..." />
        ) : errorMessage ? (
          <OfflineUnavailableState
            id="myRequestsErrorState"
            title="Could Not Load Requests"
            message={errorMessage}
            onRetry={() => loadRequests(false)}
            retryBtnId="myRequestsRetryBtn"
          />
        ) : filteredRequests.length === 0 ? (
          <EmptyState
            icon="handshake"
            title={emptyTitle}
            body={emptyBody}
            action={
              <a
                className="btn btn--primary"
                href={getPageHref('available-donations')}
                onClick={(e) => {
                  if (typeof onNavigate === 'function') {
                    e.preventDefault();
                    navigateToPage('available-donations', { onSpaNavigate: onNavigate });
                  }
                }}
                style={{ marginTop: 'var(--space-2)' }}
              >
                <span>Browse Available Food</span>
              </a>
            }
          />
        ) : (
          filteredRequests.map((item) => {
            const itemId = getDonationId(item);
            const statusKey = String(item.status || 'requested').toLowerCase().trim();
            const isRequested = statusKey === 'requested';
            const expiryText = formatFriendlyExpiry(item, 'Check details');
            const donorLabel = item.donorName || 'Local Donor';
            const locationLabel = item.pickupLocation ? ` • ${item.pickupLocation}` : '';

            const actions = [];
            if (isRequested && itemId) {
              actions.push({
                key: 'complete',
                label: busyActionKey === `${itemId}:completed` ? 'Completing...' : 'Mark Completed',
                className: 'btn-mark-complete',
                disabled: busyActionKey !== '',
                style: {
                  background: 'var(--color-primary-soft)',
                  color: 'var(--color-primary-deep)'
                },
                onClick: () => handleStatusAction(itemId, 'completed')
              });
              actions.push({
                key: 'cancel',
                label: busyActionKey === `${itemId}:cancelled` ? 'Cancelling...' : 'Cancel',
                className: 'btn-cancel-request',
                disabled: busyActionKey !== '',
                style: {
                  background: 'var(--color-red-soft)',
                  color: 'var(--color-red-deep)'
                },
                onClick: () => handleStatusAction(itemId, 'cancelled')
              });
            }

            return (
              <DonationCard
                key={itemId || item.title}
                donation={item}
                variant="dashboard"
                placeholderIcon="restaurant"
                metaLine={`${item.quantity || ''} • ${expiryText}`}
                secondaryMetaLine={`From: ${donorLabel}${locationLabel}`}
                actions={actions}
                onNavigate={onNavigate}
              />
            );
          })
        )}
      </section>
    </AppLayout>
  );
}

export default function MyRequestsPage({ onNavigate }) {
  return (
    <ProtectedRoute allowedRoles="ngo" onNavigate={onNavigate}>
      <MyRequestsContent onNavigate={onNavigate} />
    </ProtectedRoute>
  );
}
