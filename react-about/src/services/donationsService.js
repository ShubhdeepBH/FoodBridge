import '../../../js/auth.js';
import '../../../js/donations.js';

const getGlobalScope = () => (typeof window !== 'undefined' ? window : globalThis);

export function normalizeDonation(doc) {
  return getGlobalScope().normalizeDonation(doc);
}

export function getCachedDonationsOnly() {
  return getGlobalScope().getCachedDonationsOnly();
}

export function fetchLiveDonations() {
  return getGlobalScope().fetchLiveDonations();
}

export function fetchLiveDonationById(id) {
  return getGlobalScope().fetchLiveDonationById(id);
}

export function claimDonationById(id) {
  return getGlobalScope().claimDonationById(id);
}

export function fetchMyRequests() {
  return getGlobalScope().fetchMyRequests();
}

export function updateDonationStatusById(id, status) {
  return getGlobalScope().updateDonationStatusById(id, status);
}

export function extractEntityId(ref, fallback) {
  if (ref !== undefined && ref !== null) {
    if (typeof ref === 'object') {
      if (ref._id !== undefined && ref._id !== null) return String(ref._id);
      if (ref.id !== undefined && ref.id !== null) return String(ref.id);
    } else {
      return String(ref);
    }
  }
  if (fallback !== undefined && fallback !== null) {
    return String(fallback);
  }
  return null;
}

export function getDonationId(item) {
  if (!item || typeof item !== 'object') return '';
  const raw = item.id || item._id;
  return raw ? String(raw) : '';
}

export function isLiveMongoId(id) {
  return Boolean(id && /^[0-9a-fA-F]{24}$/.test(String(id)));
}

export function getSafeImageUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  try {
    const parsedUrl = new URL(imageUrl.trim());
    if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
      return parsedUrl.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatFriendlyExpiry(item, fallbackText = 'Expiring soon', now = new Date()) {
  if (item && item.expiry) {
    const expiryDate = new Date(item.expiry);
    if (!Number.isNaN(expiryDate.getTime())) {
      const timeDiff = expiryDate - now;
      if (timeDiff <= 0) {
        return 'Expired';
      }
      const hoursLeft = Math.floor(timeDiff / (1000 * 60 * 60));
      if (hoursLeft > 24) {
        return `Expires in ${Math.floor(hoursLeft / 24)} days`;
      }
      if (hoursLeft > 0) {
        return `Expires in ${hoursLeft}h`;
      }
      const minsLeft = Math.floor(timeDiff / (1000 * 60));
      return `Expires in ${minsLeft}m`;
    }
  }
  return (item && item.expiryText) ? item.expiryText : fallbackText;
}

export function formatCatalogExpiry(item, now = new Date()) {
  if (!item || !item.expiry) {
    return { text: 'Expired', isUrgent: false };
  }
  const expiryDate = new Date(item.expiry);
  if (Number.isNaN(expiryDate.getTime())) {
    return { text: 'Expired', isUrgent: false };
  }
  const timeDiff = expiryDate - now;
  const isUrgent = timeDiff > 0 && timeDiff < 2 * 60 * 60 * 1000;
  if (timeDiff <= 0) {
    return { text: 'Expired', isUrgent: false };
  }
  const hrs = Math.floor(timeDiff / (1000 * 60 * 60));
  const mins = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
  if (hrs > 24) {
    return { text: `Expires in ${Math.floor(hrs / 24)} days`, isUrgent };
  }
  if (hrs > 0) {
    return { text: `Expires in ${hrs}h ${mins}m`, isUrgent };
  }
  return { text: `Expires in ${mins}m`, isUrgent };
}

export function isExpiringSoon(item, now = new Date()) {
  if (!item || !item.expiry) return false;
  const expiryDate = new Date(item.expiry);
  if (Number.isNaN(expiryDate.getTime())) return false;
  const diff = expiryDate - now;
  return diff > 0 && diff < 2 * 60 * 60 * 1000;
}
