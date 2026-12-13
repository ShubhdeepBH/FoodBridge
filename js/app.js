/**
 * FoodBridge App Controller - Homepage & Shell Initializer
 *
 * Connects the homepage "Available Now" feed to the backend Express/MongoDB API,
 * manages responsive layouts, card interactions, and empty/fallback states.
 */

(function () {
  "use strict";

  const appState = {
    initializedAt: new Date().toISOString(),
    currentView: "landing",
  };

  /**
   * Safe mapping for category badges on donation cards.
   */
  const categoryLabels = {
    bakery: "Bakery",
    produce: "Produce",
    prepared: "Prepared",
    dairy: "Dairy",
    meals: "Meals"
  };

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

  function initAppShell() {
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.dataset.app = "foodbridge";
      document.documentElement.dataset.view = appState.currentView;
    }
  }

  /**
   * Constructs and returns a donation card DOM element matching the homepage design.
   * @param {Object} don - Normalized donation record
   * @returns {HTMLElement}
   */
  function createDonationCard(don) {
    const card = document.createElement("article");
    card.className = "donation-card";

    const donId = don ? (don.id || don._id) : null;
    if (donId) {
      card.style.cursor = "pointer";
      card.addEventListener("click", function () {
        window.location.href = "donation-details.html?id=" + encodeURIComponent(donId);
      });
    }

    const catKey = don && don.category ? String(don.category).toLowerCase().trim() : "";
    const categoryText = Object.prototype.hasOwnProperty.call(categoryLabels, catKey)
      ? categoryLabels[catKey]
      : (don && don.category ? escapeHtml(don.category) : "Other");

    const locationText = (don && (don.pickupLocation || don.donorName))
      ? (don.pickupLocation || don.donorName)
      : "Local Donor";

    // Format friendly expiry display text
    let expiryDisplay = "";
    if (don && don.expiry) {
      const timeDiff = new Date(don.expiry) - new Date();
      if (timeDiff > 0) {
        const hours = Math.floor(timeDiff / (1000 * 60 * 60));
        if (hours > 24) {
          const days = Math.floor(hours / 24);
          expiryDisplay = `Exp: in ${days}d`;
        } else if (hours > 0) {
          expiryDisplay = `Exp: in ${hours}h`;
        } else {
          const mins = Math.floor(timeDiff / (1000 * 60));
          expiryDisplay = `Exp: in ${mins}m`;
        }
      } else {
        expiryDisplay = "Expired";
      }
    }
    if (!expiryDisplay && don && don.expiryText) {
      expiryDisplay = don.expiryText;
    }
    if (!expiryDisplay) {
      expiryDisplay = "Exp: Soon";
    }

    const titleText = (don && don.title) ? don.title : "Untitled Donation";

    card.innerHTML = `
      <div
        class="donation-card__image"
        role="img"
        aria-label="${escapeHtml(titleText)}"
      >
        <span>${categoryText}</span>
      </div>
      <div class="donation-card__body">
        <h3>${escapeHtml(titleText)}</h3>
        <p>
          <span class="material-symbols-outlined" aria-hidden="true">location_on</span>
          ${escapeHtml(locationText)}
        </p>
        <div class="donation-card__footer">
          <span class="expiry-chip">${escapeHtml(expiryDisplay)}</span>
          <button type="button" aria-label="View ${escapeHtml(titleText)}">
            <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </button>
        </div>
      </div>
    `;

    // Attach click handler to the arrow button with stopPropagation
    const arrowBtn = card.querySelector(".donation-card__footer button");
    if (arrowBtn && donId) {
      arrowBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        window.location.href = "donation-details.html?id=" + encodeURIComponent(donId);
      });
    }

    // Safely apply background image via DOM API (only http/https allowed)
    if (don && don.imageUrl && typeof don.imageUrl === "string") {
      try {
        const parsedUrl = new URL(don.imageUrl.trim());
        if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
          const imageEl = card.querySelector(".donation-card__image");
          if (imageEl) {
            imageEl.style.backgroundImage = `url("${parsedUrl.href}")`;
          }
        }
      } catch (urlErr) {
        // Invalid URL - leave background unset
      }
    }

    return card;
  }

  /**
   * Strips private pickup/donor/claimant fields before rendering cached records on the public homepage.
   * @param {Object} don
   * @returns {Object}
   */
  function redactHomepageCachedDonation(don) {
    if (!don || typeof don !== "object" || Array.isArray(don)) return null;
    const sanitized = { ...don };
    delete sanitized.pickupLocation;
    delete sanitized.pickupInstructions;
    delete sanitized.claimedBy;
    delete sanitized.claimedById;
    delete sanitized.claimedByName;
    delete sanitized.claimedAt;
    delete sanitized.completedAt;
    delete sanitized.cancelledAt;
    delete sanitized.donor;
    delete sanitized.donorId;
    return sanitized;
  }

  /**
   * Renders an explicit unavailable state with retry guidance when the live API fails,
   * optionally allowing the user to view previously cached browser data clearly labeled as offline.
   *
   * @param {HTMLElement} scrollContainer
   * @param {string} errorMessage
   * @param {Array} [cachedDonations]
   */
  function renderHomepageUnavailableState(scrollContainer, errorMessage, cachedDonations) {
    const safeMsg = escapeHtml(errorMessage || "Unable to load live donations from the server. Please ensure the backend API is running and retry.");
    const cachedAvailable = Array.isArray(cachedDonations)
      ? cachedDonations
          .filter(function (don) { return don && don.status === "available"; })
          .slice(0, 6)
          .map(redactHomepageCachedDonation)
          .filter(Boolean)
      : [];

    scrollContainer.innerHTML = `
      <div class="empty-state" id="homepageErrorState" role="alert" style="margin: 0 var(--page-margin); width: 100%;">
        <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">cloud_off</span>
        <h3 class="empty-state__title">Live Donations Unavailable</h3>
        <p class="empty-state__body">${safeMsg}</p>
        <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: var(--space-3);">
          <button type="button" class="btn btn--primary" id="homepageRetryBtn">Retry</button>
          ${cachedAvailable.length > 0 ? '<button type="button" class="db-item-card__action-btn" id="homepageShowCacheBtn" style="padding: 10px 14px;">View Cached Offline Data</button>' : ''}
        </div>
      </div>
    `;

    const retryBtn = document.getElementById("homepageRetryBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        initAvailableNow();
      });
    }

    const showCacheBtn = document.getElementById("homepageShowCacheBtn");
    if (showCacheBtn && cachedAvailable.length > 0) {
      showCacheBtn.addEventListener("click", function () {
        renderHomepageCacheNotice(scrollContainer, cachedAvailable);
      });
    }
  }

  /**
   * Renders previously cached listings only after explicit selection and clearly labeled as offline data.
   * @param {HTMLElement} scrollContainer
   * @param {Array} cachedAvailable
   */
  function renderHomepageCacheNotice(scrollContainer, cachedAvailable) {
    scrollContainer.innerHTML = "";

    const wrapper = document.createElement("div");
    wrapper.style.width = "100%";
    wrapper.innerHTML = `
      <div class="db-notice-banner" id="homepageOfflineBanner" role="status" style="margin: 0 var(--page-margin) var(--space-3); background: var(--color-red-soft); color: var(--color-red-deep); border-color: rgba(186, 26, 26, 0.2); justify-content: space-between; flex-wrap: wrap; gap: 8px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="material-symbols-outlined" aria-hidden="true">offline_bolt</span>
          <span>Offline Cache: Showing previously saved browser data (not live server data).</span>
        </div>
        <button type="button" class="db-item-card__action-btn" id="homepageCacheRetryBtn">Retry Live</button>
      </div>
    `;
    scrollContainer.appendChild(wrapper);

    const cacheRetryBtn = document.getElementById("homepageCacheRetryBtn");
    if (cacheRetryBtn) {
      cacheRetryBtn.addEventListener("click", function () {
        initAvailableNow();
      });
    }

    cachedAvailable.forEach(function (don) {
      const safeDon = redactHomepageCachedDonation(don);
      if (safeDon) {
        scrollContainer.appendChild(createDonationCard(safeDon));
      }
    });

    const spacer = document.createElement("div");
    spacer.className = "donation-scroll__spacer";
    spacer.setAttribute("aria-hidden", "true");
    scrollContainer.appendChild(spacer);
  }

  /**
   * Initializes the "Available Now" feed on the homepage.
   */
  async function initAvailableNow() {
    if (typeof document === "undefined") return;

    const scrollContainer = document.getElementById("homepageDonationsFeed") ||
      document.querySelector(".available-section .donation-scroll");
    if (!scrollContainer) return;

    scrollContainer.innerHTML = `
      <div class="loading-state" id="homepageLoadingState" style="padding: var(--space-6) var(--page-margin); width: 100%; justify-content: center;">
        <span class="loading-state__dot"></span>
        <span class="loading-state__dot"></span>
        <span class="loading-state__dot"></span>
      </div>
    `;

    let liveResult = null;
    try {
      if (typeof fetchLiveDonations === "function") {
        liveResult = await fetchLiveDonations();
      } else {
        liveResult = {
          ok: false,
          status: 0,
          message: "Donation service helper is unavailable. Please refresh the page.",
          donations: [],
          hasCache: false,
          cachedDonations: []
        };
      }
    } catch (err) {
      console.error("Homepage error fetching donations:", err);
      liveResult = {
        ok: false,
        status: 0,
        message: "Unable to connect to the FoodBridge backend server. Please try again.",
        donations: [],
        hasCache: false,
        cachedDonations: []
      };
    }

    if (!liveResult || !liveResult.ok) {
      renderHomepageUnavailableState(
        scrollContainer,
        liveResult && liveResult.message,
        liveResult && liveResult.cachedDonations
      );
      return;
    }

    const allDonations = Array.isArray(liveResult.donations) ? liveResult.donations : [];

    // Filter for available donations only, capped at a sensible limit for the homepage
    const availableItems = allDonations
      .filter(function (don) {
        return don && don.status === "available";
      })
      .slice(0, 6);

    scrollContainer.innerHTML = "";

    if (availableItems.length === 0) {
      // Successful API response with 0 available items: show empty state
      scrollContainer.innerHTML = `
        <div class="empty-state" style="margin: 0 var(--page-margin); width: 100%;">
          <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">inventory_2</span>
          <h3 class="empty-state__title">No Donations Available Right Now</h3>
          <p class="empty-state__body">Check back soon or post surplus food to help the community.</p>
        </div>
      `;
      return;
    }

    availableItems.forEach(function (don) {
      scrollContainer.appendChild(createDonationCard(don));
    });

    const spacer = document.createElement("div");
    spacer.className = "donation-scroll__spacer";
    spacer.setAttribute("aria-hidden", "true");
    scrollContainer.appendChild(spacer);
  }

  async function init() {
    initAppShell();
    await initAvailableNow();
  }

  // Expose methods for testing and external consumers
  if (typeof window !== "undefined") {
    window.initAvailableNow = initAvailableNow;
    window.createDonationCard = createDonationCard;
  }
  if (typeof global !== "undefined") {
    global.initAvailableNow = initAvailableNow;
    global.createDonationCard = createDonationCard;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }
})();
