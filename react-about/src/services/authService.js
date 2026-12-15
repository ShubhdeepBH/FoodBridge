import '../../../js/auth.js';

const getGlobalScope = () => (typeof window !== 'undefined' ? window : globalThis);

export function getApiBaseUrl() {
  const scope = getGlobalScope();
  return scope.API_BASE_URL || 'http://localhost:5000/api';
}

export function saveCurrentUser(user, token) {
  return getGlobalScope().saveCurrentUser(user, token);
}

export function getAuthToken() {
  return getGlobalScope().getAuthToken();
}

export function getCurrentUser() {
  return getGlobalScope().getCurrentUser();
}

export function isLoggedIn() {
  return getGlobalScope().isLoggedIn();
}

export function isValidJwtToken(token) {
  return getGlobalScope().isValidJwtToken(token);
}

export function isTokenExpired(token) {
  return getGlobalScope().isTokenExpired(token);
}

export function logoutUser() {
  return getGlobalScope().logoutUser();
}

const ALLOWED_LOGIN_ROLES = new Set(['donor', 'ngo', 'admin']);
const ALLOWED_PUBLIC_ROLES = new Set(['donor', 'ngo']);

export async function loginWithCredentials({ email, password }) {
  const emailValue = typeof email === 'string' ? email.trim() : '';
  const passwordValue = typeof password === 'string' ? password : '';

  if (!emailValue || !passwordValue.trim()) {
    return { ok: false, message: 'Please fill out both email and password fields.' };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailValue, password: passwordValue })
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (response.ok) {
      const hasValidUser = Boolean(data && typeof data.user === 'object' && data.user !== null);
      const rawUserId = hasValidUser
        ? (data.user.id !== undefined && data.user.id !== null ? data.user.id : data.user._id)
        : null;
      const hasValidUserId = typeof rawUserId === 'string' && rawUserId.trim().length > 0;
      const hasValidToken = Boolean(data && typeof data.token === 'string' && data.token.trim().length > 0);
      const hasValidRole = Boolean(hasValidUser && typeof data.user.role === 'string' && ALLOWED_LOGIN_ROLES.has(data.user.role));

      if (hasValidUser && hasValidUserId && hasValidToken && hasValidRole) {
        saveCurrentUser(data.user, data.token);
        const safeUser = getCurrentUser() || data.user;
        return { ok: true, status: response.status, user: safeUser, token: data.token };
      }

      return {
        ok: false,
        status: response.status,
        message: 'Authentication failed due to an invalid server response. Please try again.'
      };
    }

    return {
      ok: false,
      status: response.status,
      message: (data && data.message) ? data.message : 'Invalid email or password. Please try again.'
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: 'Authentication service is temporarily unavailable. Please make sure the server is running.'
    };
  }
}

export async function registerAccount({ name, email, password, role, phone, address }) {
  const nameValue = typeof name === 'string' ? name.trim() : '';
  const emailValue = typeof email === 'string' ? email.trim() : '';
  const passwordValue = typeof password === 'string' ? password : '';
  const phoneValue = typeof phone === 'string' ? phone.trim() : '';
  const addressValue = typeof address === 'string' ? address.trim() : '';
  const roleToSend = role === 'ngo' ? 'ngo' : 'donor';

  if (!nameValue) {
    return { ok: false, field: 'name', message: 'Please enter your name or organization name.' };
  }
  if (!emailValue) {
    return { ok: false, field: 'email', message: 'Please enter your email address.' };
  }
  if (!passwordValue) {
    return { ok: false, field: 'password', message: 'Please enter a password.' };
  }
  if (passwordValue.length < 6) {
    return { ok: false, field: 'password', message: 'Password must be at least 6 characters.' };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: nameValue,
        email: emailValue,
        password: passwordValue,
        role: roleToSend,
        phone: phoneValue,
        address: addressValue
      })
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (response.status === 201) {
      const user = data && typeof data.user === 'object' ? data.user : null;
      const hasValidName = Boolean(user && typeof user.name === 'string' && user.name.trim().length > 0);
      const hasValidEmail = Boolean(user && typeof user.email === 'string' && user.email.trim().length > 0);
      const hasValidRole = Boolean(user && typeof user.role === 'string' && ALLOWED_PUBLIC_ROLES.has(user.role));

      if (hasValidName && hasValidEmail && hasValidRole) {
        return { ok: true, status: 201, user };
      }

      return {
        ok: false,
        status: 201,
        message: 'Registration succeeded, but received an unexpected server response. Please try signing in.'
      };
    }

    if (data && data.message) {
      return { ok: false, status: response.status, message: data.message };
    }
    if (data && Array.isArray(data.errors) && data.errors.length > 0) {
      return { ok: false, status: response.status, message: data.errors.join('. ') };
    }

    return {
      ok: false,
      status: response.status,
      message: `Registration failed with status ${response.status}. Please check your details.`
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: 'Registration service is temporarily unavailable. Please make sure the server is running.'
    };
  }
}
