import { getApiBaseUrl, getAuthToken } from './authService';

async function sendNotificationRequest(path, method = 'GET') {
  const token = getAuthToken();
  if (!token || typeof token !== 'string' || !token.trim()) {
    return {
      ok: false,
      status: 401,
      message: 'Authentication required. Please sign in again.'
    };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token.trim()}`
      }
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (response.ok) {
      return { ok: true, status: response.status, data };
    }

    return {
      ok: false,
      status: response.status,
      message: (data && data.message) ? data.message : `Notification request failed (HTTP ${response.status}).`
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'Unable to load notifications. Please ensure the backend server is running.'
    };
  }
}

export function fetchNotifications() {
  return sendNotificationRequest('/notifications', 'GET');
}

export function fetchUnreadNotificationCount() {
  return sendNotificationRequest('/notifications/unread-count', 'GET');
}

export function markNotificationAsRead(notificationId) {
  if (!notificationId || typeof notificationId !== 'string') {
    return Promise.resolve({ ok: false, status: 400, message: 'Invalid notification ID.' });
  }
  return sendNotificationRequest(`/notifications/${encodeURIComponent(notificationId.trim())}/read`, 'PATCH');
}

export function markAllNotificationsAsRead() {
  return sendNotificationRequest('/notifications/read-all', 'PATCH');
}
