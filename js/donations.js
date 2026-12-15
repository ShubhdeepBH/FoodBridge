/**
 * FoodBridge Donation Data Layer Helper
 *
 * Manages retrieval, storage, adding, normalization, and asynchronous API synchronization
 * of food donation listings using localStorage and the Express/MongoDB backend API.
 *
 * CA2 Syllabus Concepts Demonstrated:
 * - Asynchronous Fetch API operations with error handling and fallback
 * - Normalization across MongoDB ObjectId schemas and CA1 client models
 * - Offline-first caching strategy (stale-while-revalidate / cache-then-network)
 * - Safe error handling avoiding credential or stack trace leakage
 */

// Default demonstration listings to seed when localStorage is empty
const SEED_DONATIONS = [
  {
    id: "don-001",
    title: "Vegetable Rice Boxes",
    category: "prepared",
    quantity: "15 Boxes",
    expiry: "2026-08-25T18:00",
    description: "Vibrant and healthy vegetable fried rice boxes. Freshly cooked under high hygiene standards. Packaged in single-portion biodegradable boxes.",
    pickupLocation: "Rajpura Green Kitchen",
    pickupInstructions: "Go to the kitchen loading dock at the back. Ask for Chef John.",
    donorId: "user-001", // Raj Hotel
    donorName: "Raj Hotel",
    status: "available",
    createdAt: "2026-08-25T11:00",
    imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuBMkpl4CwDdbtNNZSttASfdKrCsM3yX6ck5VMTIC-1RGVsjzMLpF3qRM-vWAvh6AHhoeXC3QQESI4hi28LJZgrJcHGgzaittwwsAenib6Sp6uaIPwatX1V89XabwKjzkksIDrE-9YdkvYsB7FHpDbrie_Y6yfQeqVRG-s1x-RUf9QA0f_avEQM2nk4Kpm7YskBO_9TkyiA6DE_tb30l5F7Wh7WQMyTVnedTJYGODvLMgQ0JEZOBmQ7K"
  },
  {
    id: "don-002",
    title: "Bakery Surplus Pack",
    category: "bakery",
    quantity: "20 Loaves",
    expiry: "2026-08-26T10:00",
    description: "Assorted fresh artisanal bread rolls, baguettes, and sourdough loaves baked yesterday evening. Excellent condition, stored in dry bins.",
    pickupLocation: "Crumb & Crust Bakery, Main Street",
    pickupInstructions: "Enter from the front counter, let the staff know you are here to rescue the bread.",
    donorId: "user-001", // Raj Hotel
    donorName: "Raj Hotel",
    status: "available",
    createdAt: "2026-08-25T11:30",
    imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuA7GcB2jgsu7zxUNeN4xIWtvWp3KxwHno9-9P7ez28BE5NURfqCDqPIk_n3eNgezkGDw_vHEnqU7jrhsZdrToKPpJXVK9hGN8iwtBltPUZE_bnFL8E9zrsmc7RGkkYadvPTQy5-XbHfW9FCuDDb8sTig4dO_Bq60XybEKnKGuQCtWyuWYogyKGn5TLirKYQtqUayS4_eKKXsYRJhU4O6tK9B1DYM_K3k7H3kThhWlJGCY7NIVZ4QTte"
  },
  {
    id: "don-003",
    title: "Prepared Lunch Boxes",
    category: "prepared",
    quantity: "30 Portions",
    expiry: "2026-08-25T15:30",
    description: "Nutritious flatbreads, cooked lentils, and mixed seasonal vegetables. Packed in hygienic takeaway containers. Kept in warmers.",
    pickupLocation: "Hope Catering Hall, Downtown",
    pickupInstructions: "Park in the side delivery alley, ring bell buzzer #2. Security will assist you.",
    donorId: "other-donor",
    donorName: "Hope Catering",
    status: "available",
    createdAt: "2026-08-25T12:00",
    imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuBNiUiykuXsDWXgA0rmHUugQlFRy5DSxspaTKHKggDsE65ABam6kX5Q2_ouIDeJwfzpTvLz-McmnmaFjzAqqizg1l2W5E0MboWEEJ8vofR4U9B9BwldRi1orYFgBpWLY4ULuC21OgTrY0nwhDIPH7Y-jLVltO25ZGzWHs3rKPOsfqqQKPf3Oe1WRFYD7MjQWj4ntlYSSF4qH773fxF3BDF_K_ahX-okz9iuuAjoY2SGqWdQG5X3-xDw"
  },
  {
    id: "don-004",
    title: "Fresh Produce Crates",
    category: "produce",
    quantity: "15 kg",
    expiry: "2026-08-25T20:00",
    description: "Organic heirloom tomatoes, crisp spinach bunches, and fresh carrots. Sorted, washed, and boxed in sturdy crates. Ready for distribution.",
    pickupLocation: "Sunny Patch Farm, Local Area",
    pickupInstructions: "Park at the side bay, ask for Sarah in the produce department.",
    donorId: "other-donor-2",
    donorName: "Sunny Patch Farm",
    status: "available",
    createdAt: "2026-08-25T12:30",
    imageUrl: "https://lh3.googleusercontent.com/aida-public/AB6AXuDgz3uiCzLkyxwySsvmbrCMID7IeYrfwxGE78svIS43jJl9tfnFYr4A22mReMQuTg6XIm_93NtxTy3U0necDK2F0ln_lRGF0vQiJ-PspvacBstWLiyOFo-fORW2AjiqM9Bt-eWc6AqRVgU1qG9RPoKK57VFFEFNq30rh0VWpKUVWo7w4I2ctdHyNxjAIgz9VoYIOXy8EDchv_VCol0D5Rwy3agSn9-DmzxRm4YcmQR5CFY0JXqddRTo"
  }
];

const LOCAL_STORAGE_KEY = "foodbridge_donations";
const SESSION_CACHE_KEY = "foodbridge_session_donations";
const PUBLIC_CACHE_FIELDS = [
  "id",
  "_id",
  "title",
  "category",
  "quantity",
  "expiry",
  "expiryText",
  "description",
  "status",
  "donorName",
  "imageUrl",
  "createdAt",
  "updatedAt"
];

/**
 * Returns cloned sample donations only when demo mode is explicitly requested.
 * Never mutates localStorage.
 *
 * @returns {Array} Cloned array of sample donation objects
 */
function getDemoSeedDonations() {
  return SEED_DONATIONS.map(item => ({ ...item }));
}

/**
 * Explicitly populates localStorage with demo sample donations for offline demonstration mode.
 * Never called automatically by live flows.
 *
 * @returns {Array} Cloned array of seeded demo donation objects
 */
function seedDemoDonations() {
  const demoItems = getDemoSeedDonations();
  saveDonations(demoItems);
  return demoItems;
}

function isPlainRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/**
 * Synchronously returns cached donations from localStorage without silently seeding sample data.
 * Sample donations are returned only when explicitly opted in via { allowDemoSeed: true }.
 *
 * @param {{ allowDemoSeed?: boolean, persistDemoSeed?: boolean }} [options]
 * @returns {Array} Array of donation objects (or [] when empty/malformed by default)
 */
function getDonations(options) {
  const allowDemoSeed = Boolean(options && options.allowDemoSeed === true);
  const persistDemoSeed = Boolean(options && options.persistDemoSeed === true);
  let donationsJson = null;

  try {
    donationsJson = localStorage.getItem(LOCAL_STORAGE_KEY);
  } catch (storageErr) {
    return allowDemoSeed ? (persistDemoSeed ? seedDemoDonations() : getDemoSeedDonations()) : [];
  }

  if (!donationsJson) {
    if (allowDemoSeed) {
      return persistDemoSeed ? seedDemoDonations() : getDemoSeedDonations();
    }
    return [];
  }

  try {
    const parsed = JSON.parse(donationsJson);
    if (!Array.isArray(parsed)) {
      if (allowDemoSeed) {
        return persistDemoSeed ? seedDemoDonations() : getDemoSeedDonations();
      }
      return [];
    }
    return parsed.filter(isPlainRecord);
  } catch (error) {
    console.error("Error parsing donations from localStorage:", error);
    if (allowDemoSeed) {
      return persistDemoSeed ? seedDemoDonations() : getDemoSeedDonations();
    }
    return [];
  }
}

/**
 * Saves a list of donations to localStorage safely without throwing on quota/security errors.
 * @param {Array} donations - Array of donation objects
 */
function saveDonations(donations) {
  if (!Array.isArray(donations)) return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(donations));
  } catch (storageErr) {
    // Ignore cache write errors so live API flows do not fail when storage is restricted/full
  }
}

/**
 * Appends a single new donation object to localStorage without seeding demo items.
 * @param {Object} donation - The new donation object
 */
function addDonation(donation) {
  if (!isPlainRecord(donation)) return;
  const donations = getDonations();
  donations.push(donation);
  saveDonations(donations);
}

/**
 * Extracts a string ID from either a string/ObjectId value or a populated object with _id/id.
 * @param {*} ref
 * @param {*} fallback
 * @returns {string|null}
 */
function extractEntityId(ref, fallback) {
  if (ref !== undefined && ref !== null) {
    if (typeof ref === "object") {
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

/**
 * Resolves the backend API base URL from auth.js or window globals.
 * @returns {string}
 */
function resolveApiBaseUrl() {
  if (typeof API_BASE_URL !== "undefined") {
    return API_BASE_URL;
  }
  if (typeof window !== "undefined" && window.API_BASE_URL) {
    return window.API_BASE_URL;
  }
  return "http://localhost:5000/api";
}

/**
 * Resolves the stored JWT token safely.
 * @returns {string|null}
 */
function resolveAuthToken() {
  try {
    const authTokenFn =
      typeof getAuthToken === "function"
        ? getAuthToken
        : (typeof window !== "undefined" && typeof window.getAuthToken === "function"
            ? window.getAuthToken
            : null);
    if (authTokenFn) {
      return authTokenFn();
    }
    if (typeof sessionStorage !== "undefined") {
      const token = sessionStorage.getItem("authToken");
      return typeof token === "string" && token.trim() ? token.trim() : null;
    }
  } catch (storageErr) {
    return null;
  }
  return null;
}

/**
 * Projects a normalized donation down to public summary fields only so private pickup addresses,
 * instructions, donor IDs, and claimant metadata are never persisted in shared localStorage
 * or surfaced to guests / subsequent users.
 *
 * @param {Object} doc
 * @returns {Object|null}
 */
function redactPublicDonationRecord(doc) {
  const normalized = normalizeDonation(doc);
  if (!normalized) return null;
  const publicSummary = {};
  for (let i = 0; i < PUBLIC_CACHE_FIELDS.length; i += 1) {
    const field = PUBLIC_CACHE_FIELDS[i];
    if (Object.prototype.hasOwnProperty.call(normalized, field) && normalized[field] !== undefined) {
      publicSummary[field] = normalized[field];
    }
  }
  return publicSummary;
}

/**
 * Prepares an active-tab session cache entry preserving dashboard ownership IDs
 * while still omitting private pickupLocation and pickupInstructions at rest.
 *
 * @param {Object} doc
 * @returns {Object|null}
 */
function sanitizeForSessionCache(doc) {
  const normalized = normalizeDonation(doc);
  if (!normalized) return null;
  const sessionEntry = { ...normalized };
  delete sessionEntry.pickupLocation;
  delete sessionEntry.pickupInstructions;
  return sessionEntry;
}

/**
 * Resolves the active authenticated user scope when both user identity and token exist.
 * Returns null for guests or partial/stale sessions.
 *
 * @returns {{ ownerId: string, role: string } | null}
 */
function resolveActiveSessionScope() {
  try {
    const token = resolveAuthToken();
    if (!token || typeof token !== "string" || !token.trim()) {
      return null;
    }

    let user = null;
    const currentUserFn =
      typeof getCurrentUser === "function"
        ? getCurrentUser
        : (typeof window !== "undefined" && typeof window.getCurrentUser === "function"
            ? window.getCurrentUser
            : null);
    if (currentUserFn) {
      user = currentUserFn();
    } else if (typeof sessionStorage !== "undefined") {
      const userJson = sessionStorage.getItem("currentUser");
      if (userJson && typeof userJson === "string" && userJson.trim()) {
        user = JSON.parse(userJson);
      }
    }

    if (!isPlainRecord(user) || typeof user.role !== "string" || !user.role.trim()) {
      return null;
    }

    const rawId = user.id !== undefined && user.id !== null ? user.id : user._id;
    const ownerId = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";
    if (!ownerId) {
      return null;
    }

    return {
      ownerId,
      role: user.role.trim()
    };
  } catch (err) {
    return null;
  }
}

/**
 * Reads user-scoped in-tab session cache if it matches the currently authenticated user.
 * @param {{ ownerId: string, role: string }} scope
 * @returns {Array|null}
 */
function getSessionCachedDonations(scope) {
  if (!scope || typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !isPlainRecord(parsed) ||
      parsed.ownerId !== scope.ownerId ||
      parsed.role !== scope.role ||
      !Array.isArray(parsed.donations)
    ) {
      return null;
    }
    return parsed.donations
      .filter(isPlainRecord)
      .map(sanitizeForSessionCache)
      .filter(Boolean);
  } catch (err) {
    return null;
  }
}

/**
 * Saves sanitized user-scoped cache in tab-local sessionStorage (disappears on tab close/logout).
 * @param {{ ownerId: string, role: string } | null} scope
 * @param {Array} donations
 */
function saveSessionCachedDonations(scope, donations) {
  if (!scope || !Array.isArray(donations) || typeof sessionStorage === "undefined") return;
  try {
    const sanitized = donations.map(sanitizeForSessionCache).filter(Boolean);
    sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({
        ownerId: scope.ownerId,
        role: scope.role,
        donations: sanitized
      })
    );
  } catch (storageErr) {
    // Ignore sessionStorage write errors so live API flows do not fail
  }
}

/**
 * Writes public summary records only to shared localStorage cache.
 * @param {Array} donations
 */
function savePublicCachedDonations(donations) {
  if (!Array.isArray(donations)) return;
  const publicRecords = donations.map(redactPublicDonationRecord).filter(Boolean);
  saveDonations(publicRecords);
}

/**
 * Removes a donation from localStorage and session caches by ID when confirmed deleted/missing (404).
 * @param {string} id
 */
function removeCachedDonation(id) {
  const cleanId = typeof id === "string" ? id.trim() : "";
  if (!cleanId) return;
  try {
    const donationsJson = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (donationsJson) {
      const parsed = JSON.parse(donationsJson);
      if (Array.isArray(parsed)) {
        const filtered = parsed
          .filter(don => isPlainRecord(don) && String(don.id || "") !== cleanId && String(don._id || "") !== cleanId)
          .map(redactPublicDonationRecord)
          .filter(Boolean);
        saveDonations(filtered);
      }
    }
  } catch (cacheErr) {
    // Ignore cache cleanup errors
  }

  const scope = resolveActiveSessionScope();
  if (scope) {
    const currentSessionList = getSessionCachedDonations(scope);
    if (Array.isArray(currentSessionList)) {
      const filteredSession = currentSessionList.filter(
        don => String(don.id || "") !== cleanId && String(don._id || "") !== cleanId
      );
      saveSessionCachedDonations(scope, filteredSession);
    }
  }
}

/**
 * Updates or inserts a normalized donation into public localStorage (summary only) and active
 * session cache without duplicates or private pickup leakage across sessions.
 * @param {Object} normalizedItem
 */
function upsertCachedDonation(normalizedItem) {
  const publicItem = redactPublicDonationRecord(normalizedItem);
  if (!publicItem || !publicItem.id) return;

  try {
    let existingPublic = [];
    const rawPublic = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (rawPublic) {
      const parsed = JSON.parse(rawPublic);
      if (Array.isArray(parsed)) {
        existingPublic = parsed.map(redactPublicDonationRecord).filter(Boolean);
      }
    }
    const existingIndex = existingPublic.findIndex(
      don => (don.id && String(don.id) === publicItem.id) || (don._id && String(don._id) === publicItem._id)
    );
    if (existingIndex >= 0) {
      existingPublic[existingIndex] = publicItem;
    } else {
      existingPublic.push(publicItem);
    }
    saveDonations(existingPublic);
  } catch (cacheErr) {
    // Ignore cache write issues so live API actions do not fail
  }

  const scope = resolveActiveSessionScope();
  if (scope) {
    const sessionItem = sanitizeForSessionCache(normalizedItem);
    if (sessionItem && sessionItem.id) {
      const currentSession = getSessionCachedDonations(scope) || [];
      const idx = currentSession.findIndex(
        don => (don.id && String(don.id) === sessionItem.id) || (don._id && String(don._id) === sessionItem._id)
      );
      if (idx >= 0) {
        currentSession[idx] = sessionItem;
      } else {
        currentSession.push(sessionItem);
      }
      saveSessionCachedDonations(scope, currentSession);
    }
  }
}

/**
 * Normalizes a donation object to ensure both CA1 client properties (id, donorId)
 * and backend MongoDB properties (_id, donor, claimedBy) are consistently accessible as strings.
 * Preserves all server-provided metadata without fabricating missing donor or NGO identities.
 *
 * @param {Object} doc - Raw donation document or object
 * @returns {Object|null} Normalized donation object or null
 */
function normalizeDonation(doc) {
  if (!isPlainRecord(doc)) return null;

  const normalized = { ...doc };

  // 1. Ensure id and _id both contain the donation identifier string
  const rawId = doc._id !== undefined && doc._id !== null ? doc._id : doc.id;
  if (rawId !== undefined && rawId !== null) {
    const idStr = String(rawId).trim();
    if (idStr) {
      normalized.id = idStr;
      normalized._id = idStr;
    }
  }

  // 2. Extract donor ID without fabricating values if absent
  const extractedDonorId = extractEntityId(doc.donor, doc.donorId);
  if (extractedDonorId !== null) {
    normalized.donorId = extractedDonorId;
  }

  // 3. Extract claiming NGO ID without fabricating values if absent
  const extractedClaimedById = extractEntityId(doc.claimedBy, doc.claimedById);
  if (extractedClaimedById !== null) {
    normalized.claimedById = extractedClaimedById;
  }

  return normalized;
}

/**
 * Reads previously cached donations safely without seeding demo data.
 * Uses user-scoped session cache for the active signed-in session (omitting pickup fields),
 * and redacts shared localStorage records to public summary fields only.
 * @returns {{ hasCache: boolean, donations: Array }}
 */
function getCachedDonationsOnly() {
  const scope = resolveActiveSessionScope();
  if (scope) {
    const sessionCached = getSessionCachedDonations(scope);
    if (Array.isArray(sessionCached)) {
      return {
        hasCache: sessionCached.length > 0,
        donations: sessionCached
      };
    }
  }

  try {
    const donationsJson = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (donationsJson === null || donationsJson === undefined) {
      return { hasCache: false, donations: [] };
    }
    const parsed = JSON.parse(donationsJson);
    if (!Array.isArray(parsed)) {
      return { hasCache: false, donations: [] };
    }
    const redacted = parsed
      .filter(isPlainRecord)
      .map(redactPublicDonationRecord)
      .filter(Boolean);
    return {
      hasCache: redacted.length > 0,
      donations: redacted
    };
  } catch (error) {
    return { hasCache: false, donations: [] };
  }
}

/**
 * Fetches live donations from the backend API with explicit status and error reporting,
 * so live pages never mistake seeded or stale cache data for current server results.
 *
 * @returns {Promise<{ok: boolean, status: number, source: string, message?: string, donations: Array, hasCache: boolean, cachedDonations: Array}>}
 */
async function fetchLiveDonations() {
  const baseUrl = resolveApiBaseUrl();
  const token = resolveAuthToken();
  const headers = {
    "Accept": "application/json"
  };
  if (token && typeof token === "string" && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  try {
    const response = await fetch(`${baseUrl}/donations`, {
      method: "GET",
      headers
    });

    if (!response.ok) {
      const cacheState = getCachedDonationsOnly();
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: `Unable to load live donations (server returned HTTP ${response.status}). Please retry.`,
        donations: [],
        hasCache: cacheState.hasCache,
        cachedDonations: cacheState.donations
      };
    }

    let data = null;
    try {
      data = await response.json();
    } catch (parseError) {
      const cacheState = getCachedDonationsOnly();
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: "Received an invalid response from the FoodBridge server. Please retry.",
        donations: [],
        hasCache: cacheState.hasCache,
        cachedDonations: cacheState.donations
      };
    }

    if (!Array.isArray(data)) {
      const cacheState = getCachedDonationsOnly();
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: "Backend returned an unexpected donations format. Please retry.",
        donations: [],
        hasCache: cacheState.hasCache,
        cachedDonations: cacheState.donations
      };
    }

    const normalizedList = data
      .filter(isPlainRecord)
      .map(normalizeDonation)
      .filter(Boolean);

    savePublicCachedDonations(normalizedList);
    saveSessionCachedDonations(resolveActiveSessionScope(), normalizedList);

    const cacheAfterSave = getCachedDonationsOnly();

    return {
      ok: true,
      status: response.status,
      source: "live",
      donations: normalizedList,
      hasCache: cacheAfterSave.hasCache,
      cachedDonations: cacheAfterSave.donations
    };
  } catch (error) {
    console.error("Network error while fetching live donations:", error.message || error);
    const cacheState = getCachedDonationsOnly();
    return {
      ok: false,
      status: 0,
      source: "error",
      message: "Unable to connect to the backend server. Ensure the API server is running on port 5000 and click Retry.",
      donations: [],
      hasCache: cacheState.hasCache,
      cachedDonations: cacheState.donations
    };
  }
}

/**
 * Fetches live donations from the backend API, normalizes records, and updates cache.
 * On HTTP/network/parse errors, returns previously cached entries without seeding demo data.
 *
 * @returns {Promise<Array>} Array of normalized donation objects
 */
async function fetchDonations() {
  const result = await fetchLiveDonations();
  return result.ok ? result.donations : result.cachedDonations;
}

/**
 * Fetches a single live donation by ID with explicit status, error, and cache state reporting.
 * Never seeds demo records and never returns stale cache ahead of the live API for MongoDB IDs.
 *
 * @param {string} id - Donation ID string
 * @returns {Promise<{ok: boolean, status: number, source: string, message?: string, donation: Object|null, hasCache: boolean, cachedDonation: Object|null}>}
 */
async function fetchLiveDonationById(id) {
  const cleanId = (id && typeof id === "string") ? id.trim() : "";
  if (!cleanId) {
    return {
      ok: false,
      status: 400,
      source: "invalid_id",
      message: "No donation listing ID specified in URL query.",
      donation: null,
      hasCache: false,
      cachedDonation: null
    };
  }

  const cachedList = getCachedDonationsOnly().donations;
  const cachedMatch = cachedList.find(
    don => (don.id && String(don.id) === cleanId) || (don._id && String(don._id) === cleanId)
  ) || null;

  const isMongoObjectId = /^[0-9a-fA-F]{24}$/.test(cleanId);
  if (!isMongoObjectId) {
    return {
      ok: false,
      status: 400,
      source: "invalid_id",
      message: "Invalid or legacy donation ID (not a live server record).",
      donation: null,
      hasCache: Boolean(cachedMatch),
      cachedDonation: cachedMatch
    };
  }

  try {
    const baseUrl = resolveApiBaseUrl();
    const token = resolveAuthToken();
    const headers = {
      "Accept": "application/json"
    };
    if (token && typeof token === "string" && token.trim()) {
      headers.Authorization = `Bearer ${token.trim()}`;
    }

    const response = await fetch(`${baseUrl}/donations/${encodeURIComponent(cleanId)}`, {
      method: "GET",
      headers
    });

    if (response.status === 404) {
      removeCachedDonation(cleanId);
      return {
        ok: false,
        status: 404,
        source: "not_found",
        message: "Listing not found. The listing may have expired, been claimed, or deleted.",
        donation: null,
        hasCache: false,
        cachedDonation: null
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: `Unable to load live donation details (server returned HTTP ${response.status}). Please retry.`,
        donation: null,
        hasCache: Boolean(cachedMatch),
        cachedDonation: cachedMatch
      };
    }

    let data = null;
    try {
      data = await response.json();
    } catch (parseError) {
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: "Received an invalid response from the FoodBridge server. Please retry.",
        donation: null,
        hasCache: Boolean(cachedMatch),
        cachedDonation: cachedMatch
      };
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: "Backend returned an unexpected donation format. Please retry.",
        donation: null,
        hasCache: Boolean(cachedMatch),
        cachedDonation: cachedMatch
      };
    }

    const normalizedItem = normalizeDonation(data);
    if (!normalizedItem || !normalizedItem.id) {
      return {
        ok: false,
        status: response.status,
        source: "error",
        message: "Backend returned an incomplete donation record. Please retry.",
        donation: null,
        hasCache: Boolean(cachedMatch),
        cachedDonation: cachedMatch
      };
    }

    upsertCachedDonation(normalizedItem);

    return {
      ok: true,
      status: response.status,
      source: "live",
      donation: normalizedItem,
      hasCache: true,
      cachedDonation: normalizedItem
    };
  } catch (error) {
    console.error("Error fetching live donation by ID:", error.message || error);
    return {
      ok: false,
      status: 0,
      source: "error",
      message: "Unable to connect to the backend server. Ensure the API server is running on port 5000 and click Retry.",
      donation: null,
      hasCache: Boolean(cachedMatch),
      cachedDonation: cachedMatch
    };
  }
}

/**
 * Asynchronously retrieves a single donation by ID.
 * Checks previously saved cache (without seeding demo data) for non-Mongo IDs,
 * and requests live data from the API for MongoDB ObjectIds before falling back cleanly.
 *
 * @param {string} id - Donation ID string
 * @returns {Promise<Object|null>} The normalized donation object or null
 */
async function fetchDonationById(id) {
  const cleanId = (id && typeof id === "string") ? id.trim() : "";
  if (!cleanId) {
    return null;
  }

  if (!/^[0-9a-fA-F]{24}$/.test(cleanId)) {
    const cachedDonations = getCachedDonationsOnly().donations;
    const cachedItem = cachedDonations.find(
      don => (don.id && String(don.id) === cleanId) || (don._id && String(don._id) === cleanId)
    );
    return cachedItem ? normalizeDonation(cachedItem) : null;
  }

  const result = await fetchLiveDonationById(cleanId);
  return result.ok ? result.donation : null;
}

/**
 * Claims an available donation for the authenticated NGO.
 * Sends POST /api/donations/:id/claim with JWT Bearer token.
 *
 * @param {string} id - MongoDB ObjectId string of the donation
 * @returns {Promise<{ok: boolean, status: number, message: string, donation?: Object}>}
 */
async function claimDonationById(id) {
  const cleanId = typeof id === "string" ? id.trim() : "";
  if (!/^[0-9a-fA-F]{24}$/.test(cleanId)) {
    return {
      ok: false,
      status: 400,
      message: "Only live server donations can be claimed."
    };
  }

  const token = resolveAuthToken();
  if (!token || typeof token !== "string" || !token.trim()) {
    return {
      ok: false,
      status: 401,
      message: "Authentication required. Please sign in as an NGO."
    };
  }

  try {
    const baseUrl = resolveApiBaseUrl();
    const response = await fetch(`${baseUrl}/donations/${encodeURIComponent(cleanId)}/claim`, {
      method: "POST",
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
      const rawDonation = (data && isPlainRecord(data.donation)) ? data.donation : data;
      const normalizedItem = normalizeDonation(rawDonation);
      if (!normalizedItem || !normalizedItem.id) {
        return {
          ok: false,
          status: response.status,
          message: "Backend returned an incomplete donation record after claiming. Please retry."
        };
      }
      upsertCachedDonation(normalizedItem);
      return {
        ok: true,
        status: response.status,
        message: (data && data.message) ? data.message : "Donation claimed successfully!",
        donation: normalizedItem
      };
    }

    return {
      ok: false,
      status: response.status,
      message: (data && data.message) ? data.message : "Unable to claim this donation."
    };
  } catch (error) {
    console.error("Error claiming donation:", error.message || error);
    return {
      ok: false,
      status: 0,
      message: "Unable to connect to the server. Please make sure the backend is running."
    };
  }
}

/**
 * Retrieves donations claimed by the logged-in NGO.
 * Sends GET /api/donations/my-requests with JWT Bearer token.
 *
 * @returns {Promise<{ok: boolean, status: number, message?: string, donations: Array}>}
 */
async function fetchMyRequests() {
  const token = resolveAuthToken();
  if (!token || typeof token !== "string" || !token.trim()) {
    return {
      ok: false,
      status: 401,
      message: "Authentication required. Please sign in as an NGO.",
      donations: []
    };
  }

  try {
    const baseUrl = resolveApiBaseUrl();
    const response = await fetch(`${baseUrl}/donations/my-requests`, {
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

    if (response.ok && Array.isArray(data)) {
      const normalizedList = data
        .filter(isPlainRecord)
        .map(normalizeDonation)
        .filter(Boolean);

      return {
        ok: true,
        status: response.status,
        donations: normalizedList
      };
    }

    return {
      ok: false,
      status: response.status,
      message: (data && data.message) ? data.message : "Failed to load your requests.",
      donations: []
    };
  } catch (error) {
    console.error("Error fetching NGO requests:", error.message || error);
    return {
      ok: false,
      status: 0,
      message: "Unable to connect to the server. Please make sure the backend is running.",
      donations: []
    };
  }
}

/**
 * Updates a donation's lifecycle status ('completed' or 'cancelled').
 * Sends PATCH /api/donations/:id/status with JWT Bearer token.
 *
 * @param {string} id - MongoDB ObjectId string of the donation
 * @param {string} status - Target status ('completed' or 'cancelled')
 * @returns {Promise<{ok: boolean, status: number, message: string, donation?: Object}>}
 */
async function updateDonationStatusById(id, status) {
  const cleanId = typeof id === "string" ? id.trim() : "";
  if (!/^[0-9a-fA-F]{24}$/.test(cleanId)) {
    return {
      ok: false,
      status: 400,
      message: "Only live server donations can be updated."
    };
  }

  const cleanStatus = typeof status === "string" ? status.toLowerCase().trim() : "";
  if (cleanStatus !== "completed" && cleanStatus !== "cancelled") {
    return {
      ok: false,
      status: 400,
      message: "Invalid status value. Supported updates: completed, cancelled."
    };
  }

  const token = resolveAuthToken();
  if (!token || typeof token !== "string" || !token.trim()) {
    return {
      ok: false,
      status: 401,
      message: "Authentication required. Please sign in again."
    };
  }

  try {
    const baseUrl = resolveApiBaseUrl();
    const response = await fetch(`${baseUrl}/donations/${encodeURIComponent(cleanId)}/status`, {
      method: "PATCH",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token.trim()}`
      },
      body: JSON.stringify({ status: cleanStatus })
    });

    let data = null;
    try {
      data = await response.json();
    } catch (parseErr) {
      data = null;
    }

    if (response.ok) {
      const rawDonation = (data && isPlainRecord(data.donation)) ? data.donation : data;
      const normalizedItem = normalizeDonation(rawDonation);
      if (!normalizedItem || !normalizedItem.id) {
        return {
          ok: false,
          status: response.status,
          message: "Backend returned an incomplete donation record after status update. Please retry."
        };
      }
      upsertCachedDonation(normalizedItem);
      return {
        ok: true,
        status: response.status,
        message: (data && data.message) ? data.message : "Donation status updated successfully!",
        donation: normalizedItem
      };
    }

    return {
      ok: false,
      status: response.status,
      message: (data && data.message) ? data.message : "Failed to update donation status."
    };
  } catch (error) {
    console.error("Error updating donation status:", error.message || error);
    return {
      ok: false,
      status: 0,
      message: "Unable to connect to the server. Please make sure the backend is running."
    };
  }
}

// Expose functions globally for browser and test environments
if (typeof window !== "undefined") {
  window.getDonations = getDonations;
  window.getDemoSeedDonations = getDemoSeedDonations;
  window.seedDemoDonations = seedDemoDonations;
  window.saveDonations = saveDonations;
  window.addDonation = addDonation;
  window.normalizeDonation = normalizeDonation;
  window.getCachedDonationsOnly = getCachedDonationsOnly;
  window.upsertCachedDonation = upsertCachedDonation;
  window.removeCachedDonation = removeCachedDonation;
  window.fetchLiveDonations = fetchLiveDonations;
  window.fetchLiveDonationById = fetchLiveDonationById;
  window.fetchDonations = fetchDonations;
  window.fetchDonationById = fetchDonationById;
  window.claimDonationById = claimDonationById;
  window.fetchMyRequests = fetchMyRequests;
  window.updateDonationStatusById = updateDonationStatusById;
}
if (typeof global !== "undefined") {
  global.getDonations = getDonations;
  global.getDemoSeedDonations = getDemoSeedDonations;
  global.seedDemoDonations = seedDemoDonations;
  global.saveDonations = saveDonations;
  global.addDonation = addDonation;
  global.normalizeDonation = normalizeDonation;
  global.getCachedDonationsOnly = getCachedDonationsOnly;
  global.upsertCachedDonation = upsertCachedDonation;
  global.removeCachedDonation = removeCachedDonation;
  global.fetchLiveDonations = fetchLiveDonations;
  global.fetchLiveDonationById = fetchLiveDonationById;
  global.fetchDonations = fetchDonations;
  global.fetchDonationById = fetchDonationById;
  global.claimDonationById = claimDonationById;
  global.fetchMyRequests = fetchMyRequests;
  global.updateDonationStatusById = updateDonationStatusById;
}
