import React from 'react';
import StatusBadge from './StatusBadge';
import {
  formatCatalogExpiry,
  formatFriendlyExpiry,
  getDonationId,
  getSafeImageUrl
} from '../services/donationsService';
import { navigateToPage } from '../utils/navigation';

const CATEGORY_LABELS = {
  bakery: 'Bakery',
  produce: 'Produce',
  prepared: 'Prepared Meal',
  dairy: 'Dairy & Eggs'
};

export default function DonationCard({
  donation,
  variant = 'dashboard',
  metaLine,
  secondaryMetaLine,
  statusLabel,
  placeholderIcon = 'restaurant',
  isOfflineView = false,
  actions = [],
  detailsLabel = 'Details',
  onNavigate
}) {
  const itemId = getDonationId(donation);
  const safeImgUrl = getSafeImageUrl(donation?.imageUrl);
  const statusKey = String(donation?.status || 'available').toLowerCase().trim();

  const openDetails = () => {
    if (!itemId) return;
    navigateToPage('donation-details', { query: { id: itemId }, onSpaNavigate: onNavigate });
  };

  if (variant === 'catalog') {
    const categoryKey = String(donation?.category || '').toLowerCase().trim();
    const categoryText = Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, categoryKey)
      ? CATEGORY_LABELS[categoryKey]
      : (donation?.category || 'Other');
    const expiryInfo = formatCatalogExpiry(donation);
    const chipStyle = expiryInfo.isUrgent
      ? { background: 'rgba(220, 38, 38, 0.1)', color: 'var(--color-red-deep)' }
      : { background: 'rgba(22, 163, 74, 0.1)', color: 'var(--color-primary)' };

    return (
      <article
        className="donation-card"
        style={{ width: '100%', flex: 'none', scrollSnapAlign: 'none', cursor: 'pointer' }}
        onClick={openDetails}
      >
        <div
          className="donation-card__image"
          style={{
            height: '160px',
            backgroundImage: safeImgUrl ? `url("${safeImgUrl}")` : undefined
          }}
        >
          <span
            style={{
              background: 'var(--color-primary)',
              color: '#ffffff',
              borderRadius: '4px',
              fontWeight: 700,
              textTransform: 'uppercase'
            }}
          >
            {categoryText}
          </span>
        </div>

        <div className="donation-card__body">
          <h3 style={{ whiteSpace: 'normal', overflow: 'visible', marginBottom: '4px' }}>
            {donation?.title || ''}
          </h3>
          <p
            style={{
              fontSize: '13px',
              color: 'var(--color-text-muted)',
              marginBottom: '8px',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {donation?.description || ''}
          </p>
          <p>
            <span className="material-symbols-outlined" aria-hidden="true">
              location_on
            </span>
            {donation?.pickupLocation || donation?.donorName || ''}
          </p>
          <div className="donation-card__footer">
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span
                className="expiry-chip"
                style={{ background: 'rgba(22, 163, 74, 0.1)', color: 'var(--color-primary)' }}
              >
                {donation?.quantity || ''}
              </span>
              <span className="expiry-chip" style={chipStyle}>
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: '14px', marginRight: '4px', verticalAlign: 'middle' }}
                  aria-hidden="true"
                >
                  schedule
                </span>
                <span style={{ verticalAlign: 'middle' }}>{expiryInfo.text}</span>
              </span>
            </div>
            <button
              type="button"
              aria-label="View Details"
              onClick={(e) => {
                e.stopPropagation();
                openDetails();
              }}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </article>
    );
  }

  const resolvedMeta = metaLine !== undefined
    ? metaLine
    : `${donation?.quantity || ''} • ${formatFriendlyExpiry(donation)}`;

  return (
    <div className="db-item-card" style={{ cursor: 'pointer' }} onClick={openDetails}>
      <div
        className="db-item-card__media"
        style={{
          backgroundImage: safeImgUrl ? `url("${safeImgUrl}")` : undefined
        }}
      >
        {!safeImgUrl && (
          <span className="material-symbols-outlined db-item-card__media--placeholder">
            {placeholderIcon}
          </span>
        )}
      </div>

      <div className="db-item-card__body">
        <div>
          <h3 className="db-item-card__title">{donation?.title || 'Untitled Donation'}</h3>
          <p className="db-item-card__meta">{resolvedMeta}</p>
          {secondaryMetaLine && (
            <p className="db-item-card__meta" style={{ marginTop: '2px' }}>
              {secondaryMetaLine}
            </p>
          )}
        </div>

        <div className="db-item-card__footer" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <StatusBadge status={statusKey} label={statusLabel} />
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            {!isOfflineView &&
              actions.map((act) => (
                <button
                  key={act.key}
                  type="button"
                  disabled={Boolean(act.disabled)}
                  className={`db-item-card__action-btn ${act.className || ''}`.trim()}
                  style={act.style}
                  onClick={(e) => {
                    e.stopPropagation();
                    act.onClick(donation, itemId);
                  }}
                >
                  {act.label}
                </button>
              ))}

            {isOfflineView && (
              <span
                className="db-item-card__meta"
                style={{ fontSize: '11px', color: 'var(--color-red-deep)', fontWeight: 600 }}
              >
                Read-only (offline)
              </span>
            )}

            <button
              type="button"
              className="db-item-card__action-btn"
              onClick={(e) => {
                e.stopPropagation();
                openDetails();
              }}
            >
              {isOfflineView ? 'View Cached Details' : detailsLabel}
              <span className="material-symbols-outlined" aria-hidden="true">
                chevron_right
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
