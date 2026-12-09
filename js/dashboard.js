/**
 * FoodBridge Dashboard Controller
 * 
 * Manages calculations, data binding, and rendering for Donor,
 * NGO, and Admin dashboard interfaces using sessionStorage sessions
 * and the Express/MongoDB backend API data layer.
 */

(function () {
  "use strict";

  // Mock database representing system state for fallback/demonstration
  const demoDonations = [
    {
      id: "don-001",
      donorId: "user-001", // Raj Hotel
      donorName: "Raj Hotel",
      title: "Artisanal Sourdough Loaves",
      quantity: "12 Loaves",
      quantityNum: 12,
      category: "Bakery",
      status: "available", // available, requested, completed
      expiryText: "Expires in 4h",
      imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuCVNkgcbe-ALJIpkCRcF5NNsbp79MmFwr4hfEUbotABmmsToYCjuNEGg_Q0SLG5uMpZcMkXHQlO7wCIJCUgjWNy6YdRLwQxzY4WlUz1Xp-t8iT1muB6aePCC-bCWvnYuzOy42FGh2KftjHLMyCHZG-aSVJCWPfIiceUxdVlp2CxX0svJHS5N7Nvcw99y5QNpZCadkBZqgoo-9fhr7JWQ1_c7rk4VQQSd9COLCe-ks1x_hZhUduGHu8z"
    },
    {
      id: "don-002",
      donorId: "user-001", // Raj Hotel
      donorName: "Raj Hotel",
      title: "Roasted Veg Salad Bowls",
      quantity: "8 Portions",
      quantityNum: 8,
      category: "Produce",
      status: "requested",
      expiryText: "Expires in 8h",
      imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuBNiUiykuXsDWXgA0rmHUugQlFRy5DSxspaTKHKggDsE65ABam6kX5Q2_ouIDeJwfzpTvLz-McmnmaFjzAqqizg1l2W5E0MboWEEJ8vofR4U9B9BwldRi1orYFgBpWLY4ULuC21OgTrY0nwhDIPH7Y-jLVltO25ZGzWHs3rKPOsfqqQKPf3Oe1WRFYD7MjQWj4ntlYSSF4qH773fxF3BDF_K_ahX-okz9iuuAjoY2SGqWdQG5X3-xDw"
    },
    {
      id: "don-003",
      donorId: "user-001", // Raj Hotel
      donorName: "Raj Hotel",
      title: "Paneer Butter Masala & Rice",
      quantity: "25 Portions",
      quantityNum: 25,
      category: "Meals",
      status: "completed",
      expiryText: "Picked up yesterday",
      imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuBMkpl4CwDdbtNNZSttASfdKrCsM3yX6ck5VMTIC-1RGVsjzMLpF3qRM-vWAvh6AHhoeXC3QQESI4hi28LJZgrJcHGgzaittwwsAenib6Sp6uaIPwatX1V89XabwKjzkksIDrE-9YdkvYsB7FHpDbrie_Y6yfQeqVRG-s1x-RUf9QA0f_avEQM2nk4Kpm7YskBO_9TkyiA6DE_tb30l5F7Wh7WQMyTVnedTJYGODvLMgQ0JEZOBmQ7K"
    },
    {
      id: "don-004",
      donorId: "other-donor",
      donorName: "Gourmet Garden",
      title: "Fresh Heirloom Tomatoes",
      quantity: "15 kg",
      quantityNum: 15,
      category: "Produce",
      status: "requested",
      expiryText: "Expires in 45 mins",
      imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuDgz3uiCzLkyxwySsvmbrCMID7IeYrfwxGE78svIS43jJl9tfnFYr4A22mReMQuTg6XIm_93NtxTy3U0necDK2F0ln_lRGF0vQiJ-PspvacBstWLiyOFo-fORW2AjiqM9Bt-eWc6AqRVgU1qG9RPoKK57VFFEFNq30rh0VWpKUVWo7w4I2ctdHyNxjAIgz9VoYIOXy8EDchv_VCol0D5Rwy3agSn9-DmzxRm4YcmQR5CFY0JXqddRTo"
    },
    {
      id: "don-005",
      donorId: "other-donor-2",
      donorName: "Salad Spot",
      title: "Fresh Fruit Salad Cups",
      quantity: "10 Portions",
      quantityNum: 10,
      category: "Produce",
      status: "requested",
      expiryText: "Expires tomorrow 11 AM",
      imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuA7GcB2jgsu7zxUNeN4xIWtvWp3KxwHno9-9P7ez28BE5NURfqCDqPIk_n3eNgezkGDw_vHEnqU7jrhsZdrToKPpJXVK9hGN8iwtBltPUZE_bnFL8E9zrsmc7RGkkYadvPTQy5-XbHfW9FCuDDb8sTig4dO_Bq60XybEKnKGuQCtWyuWYogyKGn5TLirKYQtqUayS4_eKKXsYRJhU4O6tK9B1DYM_K3k7H3kThhWlJGCY7NIVZ4QTte"
    }
  ];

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
   * Safely validates an image URL and sets backgroundImage via DOM API (http/https only).
   * @param {HTMLElement} container
   * @param {string} selector
   * @param {string} imageUrl
   */
  function applySafeBackgroundImage(container, selector, imageUrl) {
    if (!container || !imageUrl || typeof imageUrl !== "string") return;
    try {
      const parsedUrl = new URL(imageUrl.trim());
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        const mediaEl = container.querySelector(selector);
        if (mediaEl) {
          mediaEl.style.backgroundImage = `url("${parsedUrl.href}")`;
        }
      }
    } catch (urlErr) {
      // Invalid URL - leave background unset
    }
  }

  /**
   * Formats friendly expiry text for dashboard cards.
   * @param {Object} item
   * @param {string} fallbackText
   * @returns {string}
   */
  function formatFriendlyExpiry(item, fallbackText) {
    if (item && item.expiry) {
      const expiryDate = new Date(item.expiry);
      if (!Number.isNaN(expiryDate.getTime())) {
        const timeDiff = expiryDate - new Date();
        if (timeDiff > 0) {
          const hoursLeft = Math.floor(timeDiff / (1000 * 60 * 60));
          if (hoursLeft > 24) {
            return `Expires in ${Math.floor(hoursLeft / 24)} days`;
          } else if (hoursLeft > 0) {
            return `Expires in ${hoursLeft}h`;
          } else {
            const minsLeft = Math.floor(timeDiff / (1000 * 60));
            return `Expires in ${minsLeft} mins`;
          }
        }
        return "Expired";
      }
    }
    return (item && item.expiryText) ? item.expiryText : (fallbackText || "Expiring soon");
  }

  /**
   * Updates a donation's status from Donor or NGO dashboards and refreshes the active view.
   * @param {string} donationId
   * @param {string} targetStatus
   * @param {HTMLButtonElement} btnEl
   */
  async function handleDashboardStatusUpdate(donationId, targetStatus, btnEl) {
    if (!donationId || typeof updateDonationStatusById !== "function") {
      alert("Status update service is unavailable. Please refresh.");
      return;
    }

    const originalLabel = btnEl ? btnEl.textContent : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = targetStatus === "completed" ? "Completing..." : "Cancelling...";
    }

    const result = await updateDonationStatusById(donationId, targetStatus);
    if (result && result.ok) {
      await initDashboard();
      if (typeof loadNotifications === "function") {
        await loadNotifications();
      }
    } else {
      alert((result && result.message) || "Failed to update donation status.");
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = originalLabel;
      }
    }
  }

  let adminDonationsCache = [];
  let adminUsersCache = [];
  let adminStatsCache = null;
  let adminStatusFilter = "all";

  /**
   * Sends an authenticated GET request to an admin API endpoint.
   * @param {string} endpointPath
   * @returns {Promise<{ok: boolean, status: number, data?: *, message?: string}>}
   */
  async function fetchAdminEndpoint(endpointPath) {
    const token = (typeof getAuthToken === "function")
      ? getAuthToken()
      : (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("authToken") : null);

    if (!token || typeof token !== "string" || !token.trim()) {
      return {
        ok: false,
        status: 401,
        message: "Admin authentication token missing. Please sign in as an administrator."
      };
    }

    const baseUrl = (typeof API_BASE_URL !== "undefined")
      ? API_BASE_URL
      : (typeof window !== "undefined" && window.API_BASE_URL)
        ? window.API_BASE_URL
        : "http://localhost:5000/api";

    try {
      const response = await fetch(`${baseUrl}${endpointPath}`, {
        method: "GET",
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
        message: (data && data.message) ? data.message : `Admin request failed (HTTP ${response.status}).`
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        message: "Unable to connect to the backend server. Please make sure it is running."
      };
    }
  }

  function showAdminError(message) {
    const banner = document.getElementById("adminErrorBanner");
    const textEl = document.getElementById("adminErrorText");
    if (textEl) textEl.textContent = message;
    if (banner) banner.style.display = "flex";
  }

  function hideAdminError() {
    const banner = document.getElementById("adminErrorBanner");
    if (banner) banner.style.display = "none";
  }

  function renderAdminFailureState(message) {
    const tableBody = document.getElementById("adminRecentTableBody");
    if (tableBody) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align: center; color: var(--color-red-deep); padding: var(--space-5);">
            ${escapeHtml(message)}
          </td>
        </tr>
      `;
    }
    const donorsList = document.getElementById("adminDonorsGrid");
    const ngosList = document.getElementById("adminNgosGrid");
    const emptyMarkup = `
      <div class="empty-state">
        <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">cloud_off</span>
        <h3 class="empty-state__title">Unavailable</h3>
        <p class="empty-state__body">${escapeHtml(message)}</p>
      </div>
    `;
    if (donorsList) donorsList.innerHTML = emptyMarkup;
    if (ngosList) ngosList.innerHTML = emptyMarkup;
  }

  function bindAdminFilterButtons() {
    const filterMap = {
      all: document.getElementById("adminFilterAll"),
      available: document.getElementById("adminFilterAvailable"),
      requested: document.getElementById("adminFilterRequested"),
      completed: document.getElementById("adminFilterCompleted"),
      cancelled: document.getElementById("adminFilterCancelled")
    };

    Object.keys(filterMap).forEach(function (statusKey) {
      const btn = filterMap[statusKey];
      if (!btn || btn.dataset.boundAdminFilter) return;
      btn.dataset.boundAdminFilter = "true";

      btn.addEventListener("click", function () {
        Object.keys(filterMap).forEach(function (k) {
          if (filterMap[k]) {
            filterMap[k].classList.remove("filter-pill--active");
            filterMap[k].setAttribute("aria-selected", "false");
          }
        });
        btn.classList.add("filter-pill--active");
        btn.setAttribute("aria-selected", "true");
        adminStatusFilter = statusKey;
        renderAdminDashboard(adminDonationsCache, adminUsersCache, adminStatsCache, adminStatusFilter);
      });
    });
  }

  /**
   * Initializes the active dashboard layout based on global DOM identifiers.
   * Asynchronously fetches live backend donations (and admin oversight data) with appropriate fallbacks.
   */
  async function initDashboard() {
    // Setup logout handler
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn && !logoutBtn.dataset.boundLogout) {
      logoutBtn.dataset.boundLogout = "true";
      logoutBtn.addEventListener("click", handleLogoutClick);
    }

    // Determine page-specific rendering
    const isDonor = document.getElementById("donorDashboardBody") !== null;
    const isNgo = document.getElementById("ngoDashboardBody") !== null;
    const isAdmin = document.getElementById("adminDashboardBody") !== null;

    if (typeof getCurrentUser === "function") {
      const currentUser = getCurrentUser();
      
      if (currentUser) {
        // Set greetings
        const greetingElement = document.getElementById("userGreeting");
        if (greetingElement && currentUser.name) {
          greetingElement.textContent = "Welcome back, " + currentUser.name + "!";
        }

        if (isAdmin) {
          hideAdminError();
          bindAdminFilterButtons();

          if (currentUser.role !== "admin") {
            const msg = "Access denied. Admin privileges required.";
            showAdminError(msg);
            renderAdminFailureState(msg);
            return;
          }

          const [statsRes, usersRes, donationsRes] = await Promise.all([
            fetchAdminEndpoint("/admin/stats"),
            fetchAdminEndpoint("/admin/users"),
            fetchAdminEndpoint("/admin/donations")
          ]);

          const failedRes = !statsRes.ok ? statsRes : (!usersRes.ok ? usersRes : (!donationsRes.ok ? donationsRes : null));
          if (failedRes) {
            const errMsg = failedRes.message || "Failed to load admin oversight data.";
            showAdminError(errMsg);
            renderAdminFailureState(errMsg);
            return;
          }

          adminStatsCache = statsRes.data;
          adminUsersCache = Array.isArray(usersRes.data) ? usersRes.data : [];
          adminDonationsCache = Array.isArray(donationsRes.data)
            ? donationsRes.data.map(function (d) {
              return (typeof normalizeDonation === "function") ? normalizeDonation(d) : d;
            })
            : [];

          renderAdminDashboard(adminDonationsCache, adminUsersCache, adminStatsCache, adminStatusFilter);
          return;
        }

        // Fetch fresh donations from backend API for Donor / NGO dashboards with cache fallback
        let allDonations = [];
        try {
          if (typeof fetchDonations === "function") {
            const live = await fetchDonations();
            allDonations = Array.isArray(live) ? live : [];
          } else if (typeof getDonations === "function") {
            allDonations = getDonations();
          } else {
            allDonations = demoDonations;
          }
        } catch (err) {
          console.error("Dashboard error fetching live donations, falling back to cache:", err);
          allDonations = (typeof getDonations === "function") ? getDonations() : demoDonations;
        }

        if (isDonor) {
          renderDonorDashboard(currentUser.id, allDonations);
        } else if (isNgo) {
          renderNgoDashboard(allDonations, currentUser.id);
        }
      }
    }
  }

  /**
   * Render statistics and listings feed for Donors
   * @param {string} donorId
   * @param {Array} [donationsList]
   */
  function renderDonorDashboard(donorId, donationsList) {
    // 1. Retrieve donations from provided list, localStorage, or fallback to demoDonations
    const allDonations = Array.isArray(donationsList)
      ? donationsList
      : ((typeof getDonations === "function") ? getDonations() : demoDonations);

    // Filter donations for current donor (matching donorId string or nested donor._id)
    const myDonations = allDonations.filter(function (don) {
      if (!don) return false;
      const dId = don.donorId || (don.donor && (don.donor._id || don.donor.id || don.donor));
      return dId !== undefined && dId !== null && String(dId) === String(donorId);
    });

    // 2. Compute statistics using Array methods
    const totalCount = myDonations.length;
    
    const activeCount = myDonations.filter(function (don) {
      return don && (don.status === "available" || don.status === "requested");
    }).length;

    // Sum up portions using reduce for completed actions to generate score
    const completedList = myDonations.filter(function (don) {
      return don && don.status === "completed";
    });
    const completedPortions = completedList.reduce(function (accumulator, currentItem) {
      const portionNum = currentItem.quantityNum || parseInt(currentItem.quantity, 10) || 0;
      return accumulator + portionNum;
    }, 0);

    const allPortions = myDonations.reduce(function (accumulator, currentItem) {
      const portionNum = currentItem.quantityNum || parseInt(currentItem.quantity, 10) || 0;
      return accumulator + portionNum;
    }, 0);

    const impactScore = completedPortions > 0
      ? (completedPortions * 10)
      : (allPortions > 0 ? (allPortions * 10) : 0);

    // 3. Render statistics to DOM
    const statTotal = document.getElementById("statDonorTotal");
    const statActive = document.getElementById("statDonorActive");
    const statImpact = document.getElementById("statDonorImpact");

    if (statTotal) statTotal.textContent = totalCount;
    if (statActive) statActive.textContent = activeCount;
    if (statImpact) statImpact.textContent = impactScore;

    // 4. Populate active list
    const activeDonationsList = document.getElementById("activeDonationsList");
    if (activeDonationsList) {
      activeDonationsList.innerHTML = "";

      const activeItems = myDonations.filter(function (don) {
        return don && don.status !== "completed" && don.status !== "cancelled";
      });

      if (activeItems.length === 0) {
        activeDonationsList.innerHTML = `
          <div class="empty-state">
            <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">inventory_2</span>
            <h3 class="empty-state__title">No Active Listings</h3>
            <p class="empty-state__body">You haven't listed any surplus food yet. Let's list some food and feed the community.</p>
          </div>
        `;
      } else {
        activeItems.forEach(function (item) {
          const card = document.createElement("div");
          card.className = "db-item-card";
          
          let statusBadgeClass = "status-chip--available";
          let statusLabel = "Available";

          if (item.status === "requested") {
            statusBadgeClass = "status-chip--requested";
            statusLabel = "Requested";
          }

          card.style.cursor = "pointer";
          const itemId = item.id || item._id;
          card.addEventListener("click", function () {
            if (itemId) {
              window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
            }
          });

          // Determine friendly expiry display text
          const expiryText = formatFriendlyExpiry(item, "Expiring soon");
          const isLiveMongo = Boolean(itemId && /^[0-9a-fA-F]{24}$/.test(String(itemId)));
          const claimedNote = (item.status === "requested" && item.claimedByName)
            ? ` • Claimed by ${item.claimedByName}`
            : "";

          card.innerHTML = `
            <div class="db-item-card__media">
              ${!item.imageUrl ? '<span class="material-symbols-outlined db-item-card__media--placeholder">local_dining</span>' : ''}
            </div>
            <div class="db-item-card__body">
              <div>
                <h3 class="db-item-card__title">${escapeHtml(item.title || '')}</h3>
                <p class="db-item-card__meta">${escapeHtml(item.quantity || '')} • ${escapeHtml(expiryText)}${escapeHtml(claimedNote)}</p>
              </div>
              <div class="db-item-card__footer" style="flex-wrap: wrap; gap: 6px;">
                <span class="status-chip ${statusBadgeClass}">${statusLabel}</span>
                <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                  ${(isLiveMongo && item.status === "requested") ? `
                    <button type="button" class="db-item-card__action-btn btn-donor-complete" style="background: var(--color-primary-soft); color: var(--color-primary-deep);">
                      Complete
                    </button>
                  ` : ''}
                  ${(isLiveMongo && (item.status === "available" || item.status === "requested")) ? `
                    <button type="button" class="db-item-card__action-btn btn-donor-cancel" style="background: var(--color-red-soft); color: var(--color-red-deep);">
                      Cancel
                    </button>
                  ` : ''}
                  <button type="button" class="db-item-card__action-btn btn-donor-details">
                    Details
                    <span class="material-symbols-outlined">chevron_right</span>
                  </button>
                </div>
              </div>
            </div>
          `;

          const donorCompleteBtn = card.querySelector(".btn-donor-complete");
          if (donorCompleteBtn && itemId) {
            donorCompleteBtn.addEventListener("click", function (e) {
              e.stopPropagation();
              handleDashboardStatusUpdate(String(itemId), "completed", donorCompleteBtn);
            });
          }

          const donorCancelBtn = card.querySelector(".btn-donor-cancel");
          if (donorCancelBtn && itemId) {
            donorCancelBtn.addEventListener("click", function (e) {
              e.stopPropagation();
              handleDashboardStatusUpdate(String(itemId), "cancelled", donorCancelBtn);
            });
          }

          const donorDetailsBtn = card.querySelector(".btn-donor-details");
          if (donorDetailsBtn && itemId) {
            donorDetailsBtn.addEventListener("click", function (e) {
              e.stopPropagation();
              window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
            });
          }

          applySafeBackgroundImage(card, ".db-item-card__media", item.imageUrl);

          activeDonationsList.appendChild(card);
        });
      }
    }
  }

  /**
   * Render statistics and available/claimed donations feed for NGOs
   * @param {Array} [donationsList]
   * @param {string} [ngoUserId]
   */
  function renderNgoDashboard(donationsList, ngoUserId) {
    // 1. Retrieve donations from provided list, localStorage, or fallback to demoDonations
    const allDonations = Array.isArray(donationsList)
      ? donationsList
      : ((typeof getDonations === "function") ? getDonations() : demoDonations);

    // Show available donations plus requested items claimed by the current NGO (if ngoUserId provided)
    const availableList = allDonations.filter(function (don) {
      if (!don) return false;
      if (don.status === "available") return true;
      if (don.status === "requested") {
        if (!ngoUserId) return true;
        const cId = don.claimedById || (don.claimedBy && (don.claimedBy._id || don.claimedBy.id || don.claimedBy));
        return Boolean(cId && String(cId) === String(ngoUserId));
      }
      return false;
    });

    const activePickupCount = availableList.length;
    const totalMealsReceived = 1245; // baseline representation (claiming history not yet in backend)
    const co2SavedKg = 3.2; // in tons/kilo

    // Render counts
    const countMeals = document.getElementById("ngoMealsCount");
    const countPeople = document.getElementById("ngoPeopleCount");
    const countCo2 = document.getElementById("ngoCo2Count");
    const countPickups = document.getElementById("ngoActivePickupsCount");

    if (countMeals) countMeals.textContent = totalMealsReceived.toLocaleString();
    if (countPeople) countPeople.textContent = "850";
    if (countCo2) countCo2.textContent = co2SavedKg + "k";
    if (countPickups) countPickups.textContent = activePickupCount;

    // Check for urgent banner in ngo-dashboard.html
    const noticeBanner = document.querySelector(".db-notice-banner");
    if (noticeBanner) {
      const now = new Date();
      const urgentCount = availableList.filter(function (don) {
        if (!don || !don.expiry) return false;
        const timeDiff = new Date(don.expiry) - now;
        return timeDiff > 0 && timeDiff < 2 * 60 * 60 * 1000;
      }).length;

      if (urgentCount > 0) {
        const textSpan = noticeBanner.querySelector("span:not(.material-symbols-outlined)") || noticeBanner.lastElementChild;
        if (textSpan) {
          textSpan.textContent = urgentCount + " donation" + (urgentCount > 1 ? "s" : "") + " near you expire" + (urgentCount > 1 ? "" : "s") + " in less than 2 hours.";
        }
        noticeBanner.style.display = "flex";
      } else {
        noticeBanner.style.display = "none";
      }
    }

    // 2. Render pickup cards feed
    const pickupsContainer = document.getElementById("ngoUpcomingPickups");
    if (pickupsContainer) {
      pickupsContainer.innerHTML = "";

      if (availableList.length === 0) {
        pickupsContainer.innerHTML = `
          <div class="empty-state">
            <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">inventory_2</span>
            <h3 class="empty-state__title">No Available Donations</h3>
            <p class="empty-state__body">There are no available surplus food listings at the moment. Check back soon for new donations.</p>
          </div>
        `;
      } else {
        availableList.forEach(function (item, index) {
          const card = document.createElement("div");
          card.className = "db-item-card";
          card.style.cursor = "pointer";

          // Determine dynamic expiry / pickup timing
          const pickupTime = formatFriendlyExpiry(item, index === 0 ? "Pickup today by 8:30 PM" : "Pickup tomorrow by 11:00 AM");

          const itemId = item.id || item._id;
          const isLiveMongo = Boolean(itemId && /^[0-9a-fA-F]{24}$/.test(String(itemId)));
          const claimedId = item.claimedById || (item.claimedBy && (item.claimedBy._id || item.claimedBy.id || item.claimedBy));
          const isClaimedByMe = Boolean(ngoUserId && claimedId && String(claimedId) === String(ngoUserId));

          const statusLabel = item.status === "requested"
            ? (isClaimedByMe ? "Claimed by You" : "Requested")
            : "Available";
          const statusClass = item.status === "requested" ? "status-chip--requested" : "status-chip--available";

          card.addEventListener("click", function () {
            if (itemId) {
              window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
            }
          });

          card.innerHTML = `
            <div class="db-item-card__media">
              ${!item.imageUrl ? '<span class="material-symbols-outlined db-item-card__media--placeholder">restaurant</span>' : ''}
            </div>
            <div class="db-item-card__body">
              <div>
                <h3 class="db-item-card__title">${escapeHtml(item.title || '')}</h3>
                <p class="db-item-card__meta">${escapeHtml(item.donorName || 'Local Donor')} • ${escapeHtml(pickupTime)}</p>
              </div>
              <div class="db-item-card__footer" style="flex-wrap: wrap; gap: 6px;">
                <span class="status-chip ${statusClass}">${statusLabel}</span>
                <div style="display: flex; gap: 6px; align-items: center;">
                  ${(isLiveMongo && item.status === "requested" && isClaimedByMe) ? `
                    <button type="button" class="db-item-card__action-btn btn-ngo-complete" style="background: var(--color-primary-soft); color: var(--color-primary-deep);">
                      Mark Completed
                    </button>
                  ` : ''}
                  <button type="button" class="db-item-card__action-btn btn-ngo-details">
                    ${item.status === "available" ? "Claim / Details" : "Details"}
                    <span class="material-symbols-outlined">chevron_right</span>
                  </button>
                </div>
              </div>
            </div>
          `;

          const ngoCompleteBtn = card.querySelector(".btn-ngo-complete");
          if (ngoCompleteBtn && itemId) {
            ngoCompleteBtn.addEventListener("click", function (e) {
              e.stopPropagation();
              handleDashboardStatusUpdate(String(itemId), "completed", ngoCompleteBtn);
            });
          }

          const detailsBtn = card.querySelector(".btn-ngo-details");
          if (detailsBtn && itemId) {
            detailsBtn.addEventListener("click", function (e) {
              e.stopPropagation();
              window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
            });
          }

          applySafeBackgroundImage(card, ".db-item-card__media", item.imageUrl);

          pickupsContainer.appendChild(card);
        });
      }
    }
  }

  /**
   * Renders a directory grid of users (Donors or NGOs) using safe fields only.
   * @param {HTMLElement|null} container
   * @param {Array} users
   * @param {string} iconName
   * @param {string} emptyLabel
   */
  function renderUserEntityGrid(container, users, iconName, emptyLabel) {
    if (!container) return;
    container.innerHTML = "";

    if (!Array.isArray(users) || users.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span class="material-symbols-outlined empty-state__icon" aria-hidden="true">${iconName}</span>
          <h3 class="empty-state__title">${escapeHtml(emptyLabel)}</h3>
          <p class="empty-state__body">No registered accounts found in this category.</p>
        </div>
      `;
      return;
    }

    users.forEach(function (u) {
      if (!u) return;
      const card = document.createElement("div");
      card.className = "db-entity-card";
      const metaDetails = u.phone ? `${u.email || ""} • ${u.phone}` : (u.email || "");
      card.innerHTML = `
        <div class="db-entity-card__avatar">
          <span class="material-symbols-outlined">${iconName}</span>
        </div>
        <div>
          <h4 class="db-entity-card__name">${escapeHtml(u.name || '')}</h4>
          <p class="db-entity-card__email">${escapeHtml(metaDetails)}</p>
        </div>
      `;
      container.appendChild(card);
    });
  }

  /**
   * Render overview statistics, filterable donations table, and user directories for Admins.
   * @param {Array} [donationsList]
   * @param {Array} [usersList]
   * @param {Object} [statsData]
   * @param {string} [statusFilter]
   */
  function renderAdminDashboard(donationsList, usersList, statsData, statusFilter) {
    const allDonations = Array.isArray(donationsList) ? donationsList : [];
    const allUsers = Array.isArray(usersList) ? usersList : [];
    const activeFilter = (typeof statusFilter === "string" && statusFilter.trim())
      ? statusFilter.toLowerCase().trim()
      : "all";

    const donorUsers = allUsers.filter(function (u) { return u && u.role === "donor"; });
    const ngoUsers = allUsers.filter(function (u) { return u && u.role === "ngo"; });

    // Compute counts from backend stats object when available, or fall back to passed arrays
    const userStats = (statsData && statsData.users) ? statsData.users : {
      total: allUsers.length,
      donors: donorUsers.length,
      ngos: ngoUsers.length
    };

    const donationStats = (statsData && statsData.donations) ? statsData.donations : {
      total: allDonations.length,
      available: allDonations.filter(function (d) { return d && d.status === "available"; }).length,
      requested: allDonations.filter(function (d) { return d && d.status === "requested"; }).length,
      completed: allDonations.filter(function (d) { return d && d.status === "completed"; }).length,
      cancelled: allDonations.filter(function (d) { return d && d.status === "cancelled"; }).length
    };

    // Render all 8 statistics
    const statBindings = [
      ["adminStatTotalUsers", userStats.total],
      ["adminStatDonors", userStats.donors],
      ["adminStatNgos", userStats.ngos],
      ["adminStatTotal", donationStats.total],
      ["adminStatAvailable", donationStats.available],
      ["adminStatRequested", donationStats.requested],
      ["adminStatCompleted", donationStats.completed],
      ["adminStatCancelled", donationStats.cancelled]
    ];

    statBindings.forEach(function (pair) {
      const el = document.getElementById(pair[0]);
      if (el) el.textContent = Number(pair[1] || 0);
    });

    // Populate filtered platform donations table
    const tableBody = document.getElementById("adminRecentTableBody");
    if (tableBody) {
      tableBody.innerHTML = "";

      const filteredDonations = allDonations.filter(function (don) {
        if (!don) return false;
        if (activeFilter === "all") return true;
        return String(don.status || "").toLowerCase().trim() === activeFilter;
      });

      if (filteredDonations.length === 0) {
        const emptyRow = document.createElement("tr");
        emptyRow.innerHTML = `
          <td colspan="4" style="text-align: center; color: var(--color-text-muted); padding: var(--space-5);">
            No donations found for the selected filter.
          </td>
        `;
        tableBody.appendChild(emptyRow);
      } else {
        filteredDonations.forEach(function (don) {
          const row = document.createElement("tr");
          const statusKey = String(don.status || "available").toLowerCase().trim();

          let badgeClass = "status-chip--available";
          let labelText = "Available";

          if (statusKey === "requested") {
            badgeClass = "status-chip--requested";
            labelText = "Requested";
          } else if (statusKey === "completed") {
            badgeClass = "status-chip--urgent";
            labelText = "Completed";
          } else if (statusKey === "cancelled") {
            badgeClass = "status-chip--error";
            labelText = "Cancelled";
          }

          const itemId = don.id || don._id;
          row.style.cursor = "pointer";
          row.addEventListener("click", function () {
            if (itemId) {
              window.location.href = "donation-details.html?id=" + encodeURIComponent(itemId);
            }
          });

          const donorDisplay = don.donorName || (don.donor && don.donor.name) || "Anonymous";
          const claimedDisplay = don.claimedByName || (don.claimedBy && don.claimedBy.name) || "—";
          const subMeta = [don.quantity, don.category].filter(Boolean).join(" • ");

          row.innerHTML = `
            <td>
              <strong>${escapeHtml(don.title || '')}</strong>
              ${subMeta ? `<div style="font-size: 11px; color: var(--color-text-muted);">${escapeHtml(subMeta)}</div>` : ''}
            </td>
            <td>${escapeHtml(donorDisplay)}</td>
            <td>${escapeHtml(claimedDisplay)}</td>
            <td><span class="status-chip ${badgeClass}">${labelText}</span></td>
          `;
          tableBody.appendChild(row);
        });
      }
    }

    // Populate user entity grids from real API data
    renderUserEntityGrid(document.getElementById("adminDonorsGrid"), donorUsers, "storefront", "No Registered Donors");
    renderUserEntityGrid(document.getElementById("adminNgosGrid"), ngoUsers, "favorite", "No Registered NGOs");
  }

  /**
   * Handle logout button events.
   */
  function handleLogoutClick(e) {
    e.preventDefault();
    if (typeof logoutUser === "function") {
      logoutUser();
    }
    window.location.replace("index.html");
  }

  // Expose methods for testing and external consumers
  if (typeof window !== "undefined") {
    window.initDashboard = initDashboard;
    window.renderDonorDashboard = renderDonorDashboard;
    window.renderNgoDashboard = renderNgoDashboard;
    window.renderAdminDashboard = renderAdminDashboard;
  }
  if (typeof global !== "undefined") {
    global.initDashboard = initDashboard;
    global.renderDonorDashboard = renderDonorDashboard;
    global.renderNgoDashboard = renderNgoDashboard;
    global.renderAdminDashboard = renderAdminDashboard;
  }

  // Load handler
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initDashboard);
    } else {
      initDashboard();
    }
  }

})();
