import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead
} from '../services/notificationsService';
import { extractEntityId } from '../services/donationsService';
import { getPageHref, navigateToPage } from '../utils/navigation';
import { EmptyState, ErrorRetryBanner, LoadingState } from './FeedbackState';
import StatusBadge from './StatusBadge';

function getNotificationIcon(type) {
  if (type === 'donation_claimed') return 'handshake';
  if (type === 'donation_completed') return 'task_alt';
  if (type === 'donation_cancelled') return 'cancel';
  return 'notifications';
}

function formatNotificationDate(createdAt) {
  if (!createdAt) return 'Just now';
  const dt = new Date(createdAt);
  if (Number.isNaN(dt.getTime())) return 'Just now';
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function NotificationPanel({
  refreshTrigger = 0,
  onUnreadCountChange,
  onNavigate
}) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const onUnreadRef = useRef(onUnreadCountChange);
  onUnreadRef.current = onUnreadCountChange;

  const syncUnread = useCallback((count) => {
    const safe = Number.isFinite(Number(count)) ? Number(count) : 0;
    setUnreadCount(safe);
    if (typeof onUnreadRef.current === 'function') {
      onUnreadRef.current(safe);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    const [listRes, countRes] = await Promise.all([
      fetchNotifications(),
      fetchUnreadNotificationCount()
    ]);

    if (!listRes.ok) {
      setErrorMessage(listRes.message || 'Could not load notifications.');
      setNotifications([]);
      syncUnread(0);
      setLoading(false);
      return;
    }

    const items = Array.isArray(listRes.data) ? listRes.data : [];
    setNotifications(items);
    const count =
      countRes && countRes.ok && countRes.data && typeof countRes.data.unreadCount === 'number'
        ? countRes.data.unreadCount
        : items.filter((n) => n && !n.read).length;
    syncUnread(count);
    setLoading(false);
  }, [syncUnread]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshTrigger]);

  const handleMarkRead = async (notifId) => {
    if (!notifId) return;
    setBusyId(notifId);
    setErrorMessage('');
    const res = await markNotificationAsRead(String(notifId));
    if (res && res.ok) {
      await loadAll();
    } else {
      setErrorMessage((res && res.message) || 'Failed to mark notification as read.');
    }
    setBusyId(null);
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setErrorMessage('');
    const res = await markAllNotificationsAsRead();
    if (res && res.ok) {
      await loadAll();
    } else {
      setErrorMessage((res && res.message) || 'Failed to mark all notifications as read.');
    }
    setMarkingAll(false);
  };

  return (
    <section id="notificationsSection" aria-label="Notifications">
      <div className="db-section-header" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <h2 className="db-section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          Notifications
          <StatusBadge
            id="notificationsUnreadCount"
            status={unreadCount > 0 ? 'requested' : 'available'}
            label={String(unreadCount)}
          />
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="db-item-card__action-btn"
            id="refreshNotificationsBtn"
            disabled={loading}
            onClick={loadAll}
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              refresh
            </span>
            Refresh
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              className="db-item-card__action-btn"
              id="markAllReadBtn"
              disabled={markingAll}
              onClick={handleMarkAllRead}
              style={{ background: 'var(--color-primary-soft)', color: 'var(--color-primary-deep)' }}
            >
              {markingAll ? 'Updating...' : 'Mark All Read'}
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <ErrorRetryBanner
            id="notificationsErrorBanner"
            textId="notificationsErrorText"
            message={errorMessage}
            onRetry={loadAll}
          />
        </div>
      )}

      <div className="db-list-feed" id="notificationsFeed">
        {loading ? (
          <LoadingState label="Loading notifications..." />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon="notifications_none"
            title={errorMessage ? 'Notifications Unavailable' : 'No Notifications Yet'}
            body={
              errorMessage
                ? errorMessage
                : 'Updates when donations are claimed, completed, or cancelled will appear here.'
            }
          />
        ) : (
          notifications.map((notif, idx) => {
            if (!notif) return null;
            const notifId = String(notif._id || notif.id || idx);
            const relatedId = extractEntityId(notif.relatedDonation);
            const isSaving = busyId === notifId;

            return (
              <div
                key={notifId}
                className="db-item-card"
                style={
                  !notif.read
                    ? { borderLeft: '4px solid var(--color-primary)' }
                    : { opacity: 0.85 }
                }
              >
                <div className="db-item-card__body" style={{ width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <span
                      className="material-symbols-outlined"
                      style={{ color: 'var(--color-primary)', marginTop: '2px' }}
                      aria-hidden="true"
                    >
                      {getNotificationIcon(notif.type)}
                    </span>
                    <div style={{ flex: 1 }}>
                      <p
                        className="db-item-card__title"
                        style={{
                          whiteSpace: 'normal',
                          fontSize: '14px',
                          fontWeight: notif.read ? 500 : 700
                        }}
                      >
                        {notif.message || ''}
                      </p>
                      <p className="db-item-card__meta" style={{ marginTop: '4px' }}>
                        {formatNotificationDate(notif.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div
                    className="db-item-card__footer"
                    style={{ flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}
                  >
                    <StatusBadge
                      status={notif.read ? 'read' : 'unread'}
                      label={notif.read ? 'Read' : 'Unread'}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      {!notif.read && (
                        <button
                          type="button"
                          className="db-item-card__action-btn btn-notif-read"
                          disabled={isSaving}
                          onClick={() => handleMarkRead(notifId)}
                          style={{
                            background: 'var(--color-primary-soft)',
                            color: 'var(--color-primary-deep)'
                          }}
                        >
                          {isSaving ? 'Saving...' : 'Mark Read'}
                        </button>
                      )}
                      {relatedId && (
                        <a
                          className="db-item-card__action-btn btn-notif-link"
                          href={getPageHref('donation-details', { id: relatedId })}
                          onClick={(e) => {
                            if (typeof onNavigate === 'function') {
                              e.preventDefault();
                              navigateToPage('donation-details', {
                                query: { id: relatedId },
                                onSpaNavigate: onNavigate
                              });
                            }
                          }}
                          style={{ textDecoration: 'none' }}
                        >
                          View Donation
                          <span className="material-symbols-outlined" aria-hidden="true">
                            chevron_right
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
