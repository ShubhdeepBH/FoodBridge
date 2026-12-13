/**
 * FoodBridge Authentication Utilities
 * 
 * Provides helper functions for managing the current user session using sessionStorage,
 * storing JWT authentication tokens, and referencing the backend API base URL.
 * 
 * CA2 Syllabus Concepts Demonstrated:
 * - Session state management using browser sessionStorage
 * - JWT storage and retrieval for authenticated REST API requests
 * - API endpoint centralization
 * - Defense-in-depth: avoiding plaintext password / credential persistence
 */

// Backend API base URL for local development
const API_BASE_URL = "http://localhost:5000/api";
if (typeof window !== "undefined") {
  window.API_BASE_URL = API_BASE_URL;
} else if (typeof global !== "undefined") {
  global.API_BASE_URL = API_BASE_URL;
}

/**
 * Saves the authenticated user's profile and JWT token in sessionStorage.
 * NEVER stores the password or password hash for security.
 * Normalizes user ID to ensure backward compatibility across schemas.
 *
 * @param {Object} user - The safe user object from the backend API.
 * @param {string} [token] - The JSON Web Token returned by the backend.
 */
function saveCurrentUser(user, token) {
  if (!user) return;
  
  // Create a safe user object containing only public information
  // Normalize profile ID as id: user._id || user.id
  const safeUser = {
    id: user._id || user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };

  // Preserve optional contact fields if present
  if (user.phone !== undefined) {
    safeUser.phone = user.phone;
  }
  if (user.address !== undefined) {
    safeUser.address = user.address;
  }
  
  sessionStorage.setItem("currentUser", JSON.stringify(safeUser));

  if (token && typeof token === "string") {
    sessionStorage.setItem("authToken", token);
  }
}

const AUTH_ALLOWED_ROLES = ["donor", "ngo", "admin"];

/**
 * Decodes a base64url JWT JSON segment into a plain object or returns null if malformed.
 * @param {string} segment
 * @returns {Object|null}
 */
function decodeJwtJsonObject(segment) {
  if (!segment || typeof segment !== "string" || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    return null;
  }
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  if (normalized.length % 4 === 1) {
    return null;
  }
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  try {
    let decoded = null;
    if (typeof atob === "function") {
      decoded = atob(padded);
    } else if (typeof Buffer !== "undefined") {
      decoded = Buffer.from(padded, "base64").toString("utf8");
    } else {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      let bits = 0;
      let val = 0;
      let out = "";
      for (let i = 0; i < normalized.length; i += 1) {
        const idx = chars.indexOf(normalized[i]);
        if (idx === -1) return null;
        val = (val << 6) | idx;
        bits += 6;
        if (bits >= 8) {
          bits -= 8;
          out += String.fromCharCode((val >> bits) & 255);
        }
      }
      decoded = out;
    }
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    return null;
  }
}

/**
 * Validates that a stored token is a well-formed 3-segment JWT with decodable JSON
 * header/payload objects and a finite future numeric `exp` claim.
 *
 * @param {string} token
 * @returns {boolean}
 */
function isValidJwtToken(token) {
  if (typeof token !== "string") return false;
  const cleanToken = token.trim();
  if (!cleanToken) return false;
  const parts = cleanToken.split(".");
  if (parts.length !== 3) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(parts[2])) return false;

  const header = decodeJwtJsonObject(parts[0]);
  const payload = decodeJwtJsonObject(parts[1]);
  if (!header || !payload) return false;

  if (
    !Object.prototype.hasOwnProperty.call(payload, "exp") ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= 0
  ) {
    return false;
  }

  return Date.now() < payload.exp * 1000;
}

/**
 * Checks whether a token is expired or structurally invalid as a JWT.
 *
 * @param {string} token
 * @returns {boolean}
 */
function isTokenExpired(token) {
  return !isValidJwtToken(token);
}

/**
 * Retrieves the authentication JWT token from sessionStorage.
 * Clears stale state and returns null if missing, blank, malformed, or expired.
 * @returns {string|null} The auth token or null if invalid/expired.
 */
function getAuthToken() {
  const token = sessionStorage.getItem("authToken");
  if (typeof token !== "string" || !token.trim()) {
    return null;
  }
  const cleanToken = token.trim();
  if (!isValidJwtToken(cleanToken)) {
    logoutUser();
    return null;
  }
  return cleanToken;
}

function hasValidUserId(user) {
  if (!user || typeof user !== "object" || Array.isArray(user)) return false;
  const rawId = user.id !== undefined && user.id !== null ? user.id : user._id;
  return typeof rawId === "string" && rawId.trim().length > 0;
}

/**
 * Retrieves the currently logged-in user from sessionStorage if ID-valid, well-formed, and role-valid.
 * @returns {Object|null} The user object or null if invalid or not logged in.
 */
function getCurrentUser() {
  const userJson = sessionStorage.getItem("currentUser");
  if (!userJson || typeof userJson !== "string" || !userJson.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(userJson);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      !hasValidUserId(parsed) ||
      !Object.prototype.hasOwnProperty.call(parsed, "role") ||
      typeof parsed.role !== "string" ||
      !AUTH_ALLOWED_ROLES.includes(parsed.role)
    ) {
      return null;
    }
    return parsed;
  } catch (error) {
    console.error("Error parsing current user from sessionStorage:", error);
    return null;
  }
}

/**
 * Checks if a user currently has both a valid user profile and a valid auth token.
 * @returns {boolean} True if authenticated session and token are present, false otherwise.
 */
function isLoggedIn() {
  return getCurrentUser() !== null && getAuthToken() !== null;
}

/**
 * Clears the user session, authentication token, and user-scoped offline caches, logging them out.
 */
function logoutUser() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem("currentUser");
      sessionStorage.removeItem("authToken");
      sessionStorage.removeItem("foodbridge_session_donations");
    }
  } catch (storageErr) {
    // Ignore storage access errors during logout cleanup
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("foodbridge_donations");
    }
  } catch (storageErr) {
    // Ignore storage access errors during logout cleanup
  }
}

/**
 * Validates that both a valid user and non-expired token are stored, and optionally
 * enforces a required role (or list of roles). Clears/redirects on invalid or mismatched sessions.
 *
 * @param {string|string[]} [requiredRoles]
 * @returns {{ user: Object, token: string }|null}
 */
function requireAuthSession(requiredRoles) {
  const user = getCurrentUser();
  const token = getAuthToken();

  if (!user || !token) {
    logoutUser();
    if (typeof window !== "undefined" && window.location && typeof window.location.replace === "function") {
      window.location.replace("login.html");
    }
    return null;
  }

  if (requiredRoles) {
    const allowed = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
    if (!allowed.includes(user.role)) {
      if (typeof window !== "undefined" && window.location && typeof window.location.replace === "function") {
        window.location.replace(user.role + "-dashboard.html");
      }
      return null;
    }
  }

  return { user, token };
}

if (typeof window !== "undefined") {
  window.saveCurrentUser = saveCurrentUser;
  window.getAuthToken = getAuthToken;
  window.getCurrentUser = getCurrentUser;
  window.isLoggedIn = isLoggedIn;
  window.isValidJwtToken = isValidJwtToken;
  window.isTokenExpired = isTokenExpired;
  window.requireAuthSession = requireAuthSession;
  window.logoutUser = logoutUser;
}
if (typeof global !== "undefined") {
  global.saveCurrentUser = saveCurrentUser;
  global.getAuthToken = getAuthToken;
  global.getCurrentUser = getCurrentUser;
  global.isLoggedIn = isLoggedIn;
  global.isValidJwtToken = isValidJwtToken;
  global.isTokenExpired = isTokenExpired;
  global.requireAuthSession = requireAuthSession;
  global.logoutUser = logoutUser;
}
