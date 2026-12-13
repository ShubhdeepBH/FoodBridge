/**
 * FoodBridge NGO Request History Controller
 *
 * Fetches and renders donations claimed by the logged-in NGO via GET /api/donations/my-requests,
 * supports status filtering, and allows authorized status transitions (completed / cancelled).
 */

(function () {
  "use strict";

  let allRequests = [];
  let selectedFilter = "all"; // all, requested, completed, cancelled
  let requestsErrorMessage = null;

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
   * Formats friendly expiry countdown or timestamp.
   * @param {Object} item
   * @returns {string}
   */
  function formatExpiryDisplay(item) {
    if (item && item.expiry) {
      const expiryDate = new Date(item.expiry);
      if (!Number.isNaN(expiryDate.getTime())) {
        const diff = expiryDate - new Date();
        if (diff <= 0) {
          return "Expired";
        }
        const hours = Math.floor(diff / (1000 * 60 * 60));
        if (hours > 24) {
          return `Expires in ${Math.floor(hours / 24)} days`;
        }
        if (hours > 0) {
          return `Expires in ${hours}h`;
        }
        const mins = Math.floor(diff / (1000 * 60));
        return `Expires in ${mins} mins`;
      }
    }
    return (item && item.expiryText) ? item.expiryText : "Check details";
  }

  /**
   * Displays inline feedback banner for status updates or load errors.
   * @param {string} message
   * @param {boolean} isError
   */
  function showFeedback(message, isError) {
    const banner = document.getElementById("requestsFeedbackBanner");
    const textEl = document.getElementById("requestsFeedbackText");
    if (!banner || !textEl) return;

    textEl.textContent = message;
    banner.style.display = "flex";
    if (isError) {
      banner.style.background = "var(--color-red-soft)";
      banner.style.color = "var(--color-red-deep)";
      banner.style.borderColor = "rgba(186, 26, 26, 0.2)";
    } else {
      banner.style.background = "var(--color-primary-soft)";
      banner.style.color = "var(--color-primary-deep)";
      banner.style.borderColor = "rgba(0, 107, 44, 0.2)";
    }
  }

  function hideFeedback() {
    const banner = document.getElementById("requestsFeedbackBanner");
    if (banner) {
      banner.style.display = "none";
    }
  }

  /**
   * Handles Mark Completed / Cancel Request actions via PATCH /api/donations/:id/status.
   * @param {string} donationId
   * @param {string} newStatus
   * @param {HTMLButtonElement} btnEl
   */
  async function handleStatusAction(donationId, newStatus, btnEl) {
    hideFeedback();
    if (!donationId || typeof updateDonationStatusById !== "function") {
      showFeedback("Status update helper is unavailable.", true);
      return;
    }

    const originalText = btnEl ? btnEl.textContent : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = newStatus === "completed" ? "Completing..." : "Cancelling...";
    }

    const result = await updateDonationStatusById(donationId, newStatus);
    if (result && result.ok) {
      showFeedback(result.message || `Donation marked as ${newStatus}.`, false);
      await loadMyRequests(true);
    } else {
      showFeedback((result && result.message) || "Failed to update donation status.", true);
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = originalText;
      }
    }
  }

  function renderRequestsError(message) {
    const container = document.getElementById("myRequestsFeed");
    if (!container) return;
    container.innerHTML = `
      <div class="empty-state" id="myRequestsErrorState" role="alert">
        <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">cloud_off</span>
        <h3 class="empty-state__title">Could Not Load Requests</h3>
        <p class="empty-state__body">${escapeHtml(message || "Please make sure the backend server is running and try again.")}</p>
        <button type="button" class="btn btn--primary" id="myRequestsRetryBtn" style="margin-top: var(--space-3);">Retry</button>
      </div>
    `;
    const retryBtn = document.getElementById("myRequestsRetryBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        loadMyRequests(false);
      });
    }
  }

  /**
   * Renders the filtered NGO requests list into #myRequestsFeed.
   */
  function renderRequests() {
    const container = document.getElementById("myRequestsFeed");
    if (!container) return;

    if (requestsErrorMessage) {
      renderRequestsError(requestsErrorMessage);
      return;
    }

    const statusConfig = {
      requested: { className: "status-chip--requested", label: "Requested" },
      completed: { className: "status-chip--urgent", label: "Completed" },
      cancelled: { className: "status-chip--error", label: "Cancelled" },
      available: { className: "status-chip--available", label: "Available" }
    };

    const filtered = allRequests.filter(function (item) {
      if (!item) return false;
      if (selectedFilter === "all") return true;
      return String(item.status || "").toLowerCase().trim() === selectedFilter;
    });

    container.innerHTML = "";

    if (filtered.length === 0) {
      const emptyTitle = selectedFilter === "all"
        ? "No Claimed Donations Yet"
        : `No ${selectedFilter.charAt(0).toUpperCase() + selectedFilter.slice(1)} Requests`;
      const emptyBody = selectedFilter === "all"
        ? "Browse available surplus food listings and claim donations for your community."
        : "There are no requests matching this status filter right now.";

      container.innerHTML = `
        <div class="empty-state">
          <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">handshake</span>
          <h3 class="empty-state__title">${escapeHtml(emptyTitle)}</h3>
          <p class="empty-state__body">${escapeHtml(emptyBody)}</p>
          <a class="btn btn--primary" href="available-donations.html" style="margin-top: var(--space-2);">
            <span>Browse Available Food</span>
          </a>
        </div>
      `;
      return;
    }

    filtered.forEach(function (item) {
      const card = document.createElement("div");
      card.className = "db-item-card";
      card.style.cursor = "pointer";

      const itemId = item.id || item._id;
      card.addEventListener("click", function () {
        if (itemId) {
          window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
        }
      });

      const statusKey = String(item.status || "requested").toLowerCase().trim();
      const statusMeta = Object.prototype.hasOwnProperty.call(statusConfig, statusKey)
        ? statusConfig[statusKey]
        : { className: "status-chip--requested", label: escapeHtml(item.status || "Requested") };

      const expiryText = formatExpiryDisplay(item);
      const donorLabel = item.donorName || "Local Donor";
      const locationLabel = item.pickupLocation ? ` • ${item.pickupLocation}` : "";

      const isRequested = statusKey === "requested";

      card.innerHTML = `
        <div class="db-item-card__media">
          ${!item.imageUrl ? '<span class="material-symbols-outlined db-item-card__media--placeholder">restaurant</span>' : ''}
        </div>
        <div class="db-item-card__body">
          <div>
            <h3 class="db-item-card__title">${escapeHtml(item.title || "Untitled Donation")}</h3>
            <p class="db-item-card__meta">${escapeHtml(item.quantity || "")} • ${escapeHtml(expiryText)}</p>
            <p class="db-item-card__meta" style="margin-top: 2px;">From: ${escapeHtml(donorLabel)}${escapeHtml(locationLabel)}</p>
          </div>
          <div class="db-item-card__footer" style="flex-wrap: wrap; gap: 8px;">
            <span class="status-chip ${statusMeta.className}">${statusMeta.label}</span>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              ${isRequested ? `
                <button type="button" class="db-item-card__action-btn btn-mark-complete" style="background: var(--color-primary-soft); color: var(--color-primary-deep);">
                  Mark Completed
                </button>
                <button type="button" class="db-item-card__action-btn btn-cancel-request" style="background: var(--color-red-soft); color: var(--color-red-deep);">
                  Cancel
                </button>
              ` : ''}
              <button type="button" class="db-item-card__action-btn btn-view-details">
                Details
                <span class="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
          </div>
        </div>
      `;

      // Wire action buttons safely without inline strings
      const completeBtn = card.querySelector(".btn-mark-complete");
      if (completeBtn && itemId) {
        completeBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          handleStatusAction(itemId, "completed", completeBtn);
        });
      }

      const cancelBtn = card.querySelector(".btn-cancel-request");
      if (cancelBtn && itemId) {
        cancelBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          handleStatusAction(itemId, "cancelled", cancelBtn);
        });
      }

      const detailsBtn = card.querySelector(".btn-view-details");
      if (detailsBtn && itemId) {
        detailsBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
        });
      }

      // Safely validate and apply background image via DOM API
      if (item.imageUrl && typeof item.imageUrl === "string") {
        try {
          const parsedUrl = new URL(item.imageUrl.trim());
          if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
            const mediaEl = card.querySelector(".db-item-card__media");
            if (mediaEl) {
              mediaEl.style.backgroundImage = `url("${parsedUrl.href}")`;
            }
          }
        } catch (urlErr) {
          // Invalid URL - leave background unset
        }
      }

      container.appendChild(card);
    });
  }

  /**
   * Loads claimed requests for the authenticated NGO from the backend.
   * @param {boolean} [keepFeedback]
   */
  async function loadMyRequests(keepFeedback) {
    requestsErrorMessage = null;
    if (!keepFeedback) {
      hideFeedback();
    }

    const container = document.getElementById("myRequestsFeed");
    if (container) {
      container.innerHTML = `
        <div class="loading-state">
          <span class="loading-state__dot"></span>
          <span class="loading-state__dot"></span>
          <span class="loading-state__dot"></span>
        </div>
      `;
    }

    if (typeof fetchMyRequests !== "function") {
      requestsErrorMessage = "Unable to initialize requests helper. Please refresh the page.";
      renderRequestsError(requestsErrorMessage);
      return;
    }

    const result = await fetchMyRequests();
    if (result && result.ok) {
      allRequests = Array.isArray(result.donations) ? result.donations : [];
      renderRequests();
    } else {
      allRequests = [];
      requestsErrorMessage = (result && result.message) || "Failed to load your requests. Please make sure the backend server is running and click Retry.";
      showFeedback(requestsErrorMessage, true);
      renderRequestsError(requestsErrorMessage);
    }
  }

  function initMyRequests() {
    if (typeof requireAuthSession === "function") {
      if (!requireAuthSession("ngo")) return;
    } else {
      const currentUser = typeof getCurrentUser === "function" ? getCurrentUser() : null;
      const authToken = typeof getAuthToken === "function"
        ? getAuthToken()
        : (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("authToken") : null);
      if (!currentUser || typeof authToken !== "string" || !authToken.trim()) {
        if (typeof logoutUser === "function") logoutUser();
        if (typeof window !== "undefined" && window.location && typeof window.location.replace === "function") {
          window.location.replace("login.html");
        }
        return;
      }
      if (currentUser.role !== "ngo") {
        if (typeof window !== "undefined" && window.location && typeof window.location.replace === "function") {
          window.location.replace(currentUser.role + "-dashboard.html");
        }
        return;
      }
    }

    const filterMap = {
      all: document.getElementById("btnFilterReqAll"),
      requested: document.getElementById("btnFilterReqRequested"),
      completed: document.getElementById("btnFilterReqCompleted"),
      cancelled: document.getElementById("btnFilterReqCancelled")
    };

    Object.keys(filterMap).forEach(function (key) {
      const btn = filterMap[key];
      if (!btn) return;
      btn.addEventListener("click", function () {
        Object.keys(filterMap).forEach(function (k) {
          if (filterMap[k]) {
            filterMap[k].classList.remove("filter-pill--active");
            filterMap[k].setAttribute("aria-selected", "false");
          }
        });
        btn.classList.add("filter-pill--active");
        btn.setAttribute("aria-selected", "true");
        selectedFilter = key;
        renderRequests();
      });
    });

    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function (e) {
        e.preventDefault();
        if (typeof logoutUser === "function") {
          logoutUser();
        }
        window.location.replace("index.html");
      });
    }

    loadMyRequests(false);
  }

  if (typeof window !== "undefined") {
    window.initMyRequests = initMyRequests;
    window.loadMyRequests = loadMyRequests;
    window.renderRequests = renderRequests;
  }
  if (typeof global !== "undefined") {
    global.initMyRequests = initMyRequests;
    global.loadMyRequests = loadMyRequests;
    global.renderRequests = renderRequests;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initMyRequests);
    } else {
      initMyRequests();
    }
  }
})();
