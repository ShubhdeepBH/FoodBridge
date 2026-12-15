import React from 'react';

export function LoadingState({ label = 'Loading...' }) {
  return (
    <div className="loading-state" role="status" aria-label={label}>
      <span className="loading-state__dot"></span>
      <span className="loading-state__dot"></span>
      <span className="loading-state__dot"></span>
    </div>
  );
}

export function ErrorRetryBanner({
  id = 'statusBanner',
  iconId,
  textId,
  retryBtnId,
  message,
  icon = 'error',
  variant = 'error',
  onRetry,
  retryLabel = 'Retry'
}) {
  if (!message) return null;

  const isInfo = variant === 'info' || variant === 'offline';
  const style = variant === 'success'
    ? {
        display: 'flex',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '8px',
        background: 'var(--color-primary-soft)',
        color: 'var(--color-primary-deep)',
        borderColor: 'rgba(0, 107, 44, 0.2)'
      }
    : isInfo
      ? {
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px'
        }
      : {
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          background: 'var(--color-red-soft)',
          color: 'var(--color-red-deep)',
          borderColor: 'rgba(186, 26, 26, 0.2)'
        };

  return (
    <div className="db-notice-banner" id={id} role="alert" style={style}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span className="material-symbols-outlined" id={iconId} aria-hidden="true">
          {icon}
        </span>
        <span id={textId}>{message}</span>
      </div>
      {typeof onRetry === 'function' && (
        <button
          type="button"
          className="db-item-card__action-btn"
          id={retryBtnId}
          onClick={onRetry}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ id, icon = 'inventory_2', title, body, action = null, role }) {
  return (
    <div className="empty-state" id={id} role={role}>
      <span className="material-symbols-outlined empty-state__icon" aria-hidden="true">
        {icon}
      </span>
      <h3 className="empty-state__title">{title}</h3>
      <p className="empty-state__body">{body}</p>
      {action}
    </div>
  );
}

export function OfflineUnavailableState({
  id,
  title = 'Live Data Unavailable',
  message,
  onRetry,
  retryBtnId,
  hasCache = false,
  onViewCache,
  viewCacheBtnId,
  viewCacheLabel = 'View Cached Offline Data'
}) {
  return (
    <EmptyState
      id={id}
      icon="cloud_off"
      title={title}
      body={message || 'Unable to connect to the backend server. Please make sure it is running and retry.'}
      role="alert"
      action={
        <div
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            justifyContent: 'center',
            marginTop: 'var(--space-3)'
          }}
        >
          {typeof onRetry === 'function' && (
            <button type="button" className="btn btn--primary" id={retryBtnId} onClick={onRetry}>
              Retry
            </button>
          )}
          {hasCache && typeof onViewCache === 'function' && (
            <button
              type="button"
              className="db-item-card__action-btn"
              id={viewCacheBtnId}
              style={{ padding: '10px 14px' }}
              onClick={onViewCache}
            >
              {viewCacheLabel}
            </button>
          )}
        </div>
      }
    />
  );
}
