/**
 * FoodBridge Notifications Controller
 *
 * Manages fetching, rendering, unread counting, and read-state updates
 * for donor and NGO dashboard notification panels via /api/notifications/*.
 */

(function () {
  "use strict";

  let cachedNotifications = [];

  /**
   * Safely escapes HTML entities to prevent XSS injection.
   * @param {*} value
   * @returns {string}
   */
  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Resolves API_BASE_URL from auth.js or globals.
   * @returns {string}
   */
  function resolveBaseUrl() {
    if (typeof API_BASE_URL !== "undefined") return API_BASE_URL;
    if (typeof window !== "undefined" && window.API_BASE_URL) return window.API_BASE_URL;
    return "http://localhost:5000/api";
  }

  /**
   * Resolves JWT auth token safely.
   * @returns {string|null}
   */
  function resolveToken() {
    if (typeof getAuthToken === "function") return getAuthToken();
    if (typeof sessionStorage !== "undefined") return sessionStorage.getItem("authToken");
    return null;
  }

  /**
   * Performs an authenticated notification API request.
   * @param {string} path
   * @param {string} [method]
   * @returns {Promise<{ok: boolean, status: number, data?: *, message?: string}>}
   */
  async function sendNotificationRequest(path, method) {
    const token = resolveToken();
    if (!token || typeof token !== "string" || !token.trim()) {
      return {
        ok: false,
        status: 401,
        message: "Authentication required. Please sign in again."
      };
    }

    try {
      const response = await fetch(`${resolveBaseUrl()}${path}`, {
        method: method || "GET",
        headers: {
          "Accept": "application/json",
          "Authorization": `Bearer ${token.trim()}`
        }
      });

      let data = null;
      try {
        data = await response.json();
      } catch (parseErr) {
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
    } catch (error) {
      return {
        ok: false,
        status: 0,
        message: "Unable to load notifications. Please ensure the backend server is running."
      };
    }
  }

  async function fetchNotifications() {
    return sendNotificationRequest("/notifications", "GET");
  }

  async function fetchUnreadNotificationCount() {
    return sendNotificationRequest("/notifications/unread-count", "GET");
  }

  async function markNotificationAsRead(notificationId) {
    if (!notificationId || typeof notificationId !== "string") {
      return { ok: false, status: 400, message: "Invalid notification ID." };
    }
    return sendNotificationRequest(`/notifications/${encodeURIComponent(notificationId.trim())}/read`, "PATCH");
  }

  async function markAllNotificationsAsRead() {
    return sendNotificationRequest("/notifications/read-all", "PATCH");
  }

  function showNotificationsError(message) {
    const banner = document.getElementById("notificationsErrorBanner");
    const textEl = document.getElementById("notificationsErrorText");
    if (textEl) textEl.textContent = message;
    if (banner) banner.style.display = "flex";
  }

  function hideNotificationsError() {
    const banner = document.getElementById("notificationsErrorBanner");
    if (banner) banner.style.display = "none";
  }

  function updateUnreadBadges(count) {
    const safeCount = Number.isFinite(Number(count)) ? Number(count) : 0;
    const countBadge = document.getElementById("notificationsUnreadCount");
    if (countBadge) {
      countBadge.textContent = safeCount;
      countBadge.className = safeCount > 0
        ? "status-chip status-chip--requested"
        : "status-chip status-chip--available";
    }

    const markAllBtn = document.getElementById("markAllReadBtn");
    if (markAllBtn) {
      markAllBtn.style.display = safeCount > 0 ? "inline-flex" : "none";
    }

    const bellBadge = document.getElementById("ngoNotificationsUnreadDot");
    if (bellBadge) {
      bellBadge.style.display = safeCount > 0 ? "block" : "none";
    }
  }

  function getNotificationIcon(type) {
    if (type === "donation_claimed") return "handshake";
    if (type === "donation_completed") return "task_alt";
    if (type === "donation_cancelled") return "cancel";
    return "notifications";
  }

  function formatNotificationDate(createdAt) {
    if (!createdAt) return "Just now";
    const dt = new Date(createdAt);
    if (Number.isNaN(dt.getTime())) return "Just now";
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  /**
   * Renders notifications into #notificationsFeed cleanly.
   * @param {Array} notifications
   */
  function renderNotifications(notifications) {
    const feed = document.getElementById("notificationsFeed");
    if (!feed) return;

    feed.innerHTML = "";

    if (!Array.isArray(notifications) || notifications.length === 0) {
      feed.innerHTML = `
        <div class="empty-state">
          <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">notifications_none</span>
          <h3 class="empty-state__title">No Notifications Yet</h3>
          <p class="empty-state__body">Updates when donations are claimed, completed, or cancelled will appear here.</p>
        </div>
      `;
      return;
    }

    notifications.forEach(function (notif) {
      if (!notif) return;
      const card = document.createElement("div");
      card.className = "db-item-card";
      if (!notif.read) {
        card.style.borderLeft = "4px solid var(--color-primary)";
      } else {
        card.style.opacity = "0.85";
      }

      const notifId = notif._id || notif.id;
      const relatedId = notif.relatedDonation && typeof notif.relatedDonation === "object"
        ? (notif.relatedDonation._id || notif.relatedDonation.id)
        : notif.relatedDonation;

      const iconName = getNotificationIcon(notif.type);
      const dateStr = formatNotificationDate(notif.createdAt);
      const chipClass = notif.read ? "status-chip--available" : "status-chip--requested";
      const chipLabel = notif.read ? "Read" : "Unread";

      card.innerHTML = `
        <div class="db-item-card__body" style="width: 100%;">
          <div style="display: flex; align-items: flex-start; gap: 10px;">
            <span class="material-symbols-outlined" style="color: var(--color-primary); margin-top: 2px;" aria-hidden="true">${iconName}</span>
            <div style="flex: 1;">
              <p class="db-item-card__title" style="white-space: normal; font-size: 14px; font-weight: ${notif.read ? '500' : '700'};">
                ${escapeHtml(notif.message || '')}
              </p>
              <p class="db-item-card__meta" style="margin-top: 4px;">${escapeHtml(dateStr)}</p>
            </div>
          </div>
          <div class="db-item-card__footer" style="flex-wrap: wrap; gap: 6px; margin-top: 10px;">
            <span class="status-chip ${chipClass}">${chipLabel}</span>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              ${!notif.read ? `
                <button type="button" class="db-item-card__action-btn btn-notif-read" style="background: var(--color-primary-soft); color: var(--color-primary-deep);">
                  Mark Read
                </button>
              ` : ''}
              ${relatedId ? `
                <a class="db-item-card__action-btn btn-notif-link" href="donation-details.html?id=${encodeURIComponent(String(relatedId))}" style="text-decoration: none;">
                  View Donation
                  <span class="material-symbols-outlined">chevron_right</span>
                </a>
              ` : ''}
            </div>
          </div>
        </div>
      `;

      const markReadBtn = card.querySelector(".btn-notif-read");
      if (markReadBtn && notifId) {
        markReadBtn.addEventListener("click", async function () {
          markReadBtn.disabled = true;
          markReadBtn.textContent = "Saving...";
          const res = await markNotificationAsRead(String(notifId));
          if (res && res.ok) {
            await loadNotifications();
          } else {
            showNotificationsError((res && res.message) || "Failed to mark notification as read.");
            markReadBtn.disabled = false;
            markReadBtn.textContent = "Mark Read";
          }
        });
      }

      feed.appendChild(card);
    });
  }

  /**
   * Loads notifications and unread count from the backend and updates the DOM.
   */
  async function loadNotifications() {
    const feed = document.getElementById("notificationsFeed");
    if (!feed) return;

    hideNotificationsError();
    const refreshBtn = document.getElementById("refreshNotificationsBtn");
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const [listRes, countRes] = await Promise.all([
        fetchNotifications(),
        fetchUnreadNotificationCount()
      ]);

      if (!listRes.ok) {
        const msg = listRes.message || "Could not load notifications.";
        showNotificationsError(msg);
        feed.innerHTML = `
          <div class="empty-state">
            <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">cloud_off</span>
            <h3 class="empty-state__title">Notifications Unavailable</h3>
            <p class="empty-state__body">${escapeHtml(msg)}</p>
          </div>
        `;
        updateUnreadBadges(0);
        return;
      }

      cachedNotifications = Array.isArray(listRes.data) ? listRes.data : [];
      const unreadCount = (countRes && countRes.ok && countRes.data && typeof countRes.data.unreadCount === "number")
        ? countRes.data.unreadCount
        : cachedNotifications.filter(function (n) { return n && !n.read; }).length;

      updateUnreadBadges(unreadCount);
      renderNotifications(cachedNotifications);
    } finally {
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  function initNotifications() {
    const feed = document.getElementById("notificationsFeed");
    if (!feed) return;

    const refreshBtn = document.getElementById("refreshNotificationsBtn");
    if (refreshBtn && !refreshBtn.dataset.boundNotifRefresh) {
      refreshBtn.dataset.boundNotifRefresh = "true";
      refreshBtn.addEventListener("click", function () {
        feed.innerHTML = `
          <div class="loading-state">
            <span class="loading-state__dot"></span>
            <span class="loading-state__dot"></span>
            <span class="loading-state__dot"></span>
          </div>
        `;
        loadNotifications();
      });
    }

    const markAllBtn = document.getElementById("markAllReadBtn");
    if (markAllBtn && !markAllBtn.dataset.boundNotifMarkAll) {
      markAllBtn.dataset.boundNotifMarkAll = "true";
      markAllBtn.addEventListener("click", async function () {
        markAllBtn.disabled = true;
        markAllBtn.textContent = "Updating...";
        const res = await markAllNotificationsAsRead();
        if (res && res.ok) {
          await loadNotifications();
        } else {
          showNotificationsError((res && res.message) || "Failed to mark all notifications as read.");
        }
        markAllBtn.disabled = false;
        markAllBtn.textContent = "Mark All Read";
      });
    }

    const bellBtn = document.getElementById("ngoNotificationsBellBtn");
    if (bellBtn && !bellBtn.dataset.boundBellScroll) {
      bellBtn.dataset.boundBellScroll = "true";
      bellBtn.addEventListener("click", function () {
        const section = document.getElementById("notificationsSection");
        if (section && typeof section.scrollIntoView === "function") {
          section.scrollIntoView({ behavior: "smooth" });
        }
        loadNotifications();
      });
    }

    loadNotifications();
  }

  if (typeof window !== "undefined") {
    window.fetchNotifications = fetchNotifications;
    window.fetchUnreadNotificationCount = fetchUnreadNotificationCount;
    window.markNotificationAsRead = markNotificationAsRead;
    window.markAllNotificationsAsRead = markAllNotificationsAsRead;
    window.loadNotifications = loadNotifications;
    window.renderNotifications = renderNotifications;
    window.initNotifications = initNotifications;
  }
  if (typeof global !== "undefined") {
    global.fetchNotifications = fetchNotifications;
    global.fetchUnreadNotificationCount = fetchUnreadNotificationCount;
    global.markNotificationAsRead = markNotificationAsRead;
    global.markAllNotificationsAsRead = markAllNotificationsAsRead;
    global.loadNotifications = loadNotifications;
    global.renderNotifications = renderNotifications;
    global.initNotifications = initNotifications;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initNotifications);
    } else {
      initNotifications();
    }
  }
})();
