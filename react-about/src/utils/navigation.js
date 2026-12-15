export const REACT_PAGES = new Set([
  'about',
  'login',
  'register',
  'donor-dashboard',
  'ngo-dashboard',
  'available-donations',
  'my-requests'
]);

const ROUTE_FILES = {
  home: 'index.html',
  about: 'react-about/dist/index.html',
  login: 'login.html',
  register: 'register.html',
  'donor-dashboard': 'donor-dashboard.html',
  'ngo-dashboard': 'ngo-dashboard.html',
  'admin-dashboard': 'admin-dashboard.html',
  'available-donations': 'available-donations.html',
  'my-requests': 'my-requests.html',
  'donate-food': 'donate-food.html',
  'donation-details': 'donation-details.html'
};

export function isEmbeddedRootHtmlPage() {
  if (typeof document === 'undefined') return false;
  const rootEl = document.getElementById('root');
  return Boolean(rootEl && rootEl.getAttribute('data-page'));
}

export function isInsideReactDistSubdir() {
  if (typeof window === 'undefined' || !window.location) return false;
  const pathname = String(window.location.pathname || '').replace(/\\/g, '/');
  return pathname.includes('/react-about/');
}

export function isStandaloneViteServer() {
  if (typeof window === 'undefined' || !window.location) return false;
  const port = String(window.location.port || '');
  return (port === '5173' || port === '4173') && !isEmbeddedRootHtmlPage();
}

export function resolveInitialPage(fallback = 'about') {
  if (typeof document !== 'undefined') {
    const rootEl = document.getElementById('root');
    const declared = rootEl ? rootEl.getAttribute('data-page') : null;
    if (declared && REACT_PAGES.has(declared)) {
      return declared;
    }
  }

  if (typeof window !== 'undefined' && window.location) {
    const hash = String(window.location.hash || '').replace(/^#\/?/, '').trim();
    if (hash && REACT_PAGES.has(hash)) {
      return hash;
    }
  }

  return fallback;
}

export function getPageHref(pageKey, queryParams = {}) {
  const cleanKey = String(pageKey || 'home').trim();
  const search = new URLSearchParams();
  Object.entries(queryParams || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      search.set(k, String(v));
    }
  });
  const queryString = search.toString();
  const suffix = queryString ? `?${queryString}` : '';

  if (isStandaloneViteServer()) {
    if (REACT_PAGES.has(cleanKey)) {
      return `#/${cleanKey}${suffix}`;
    }
    const targetFile = ROUTE_FILES[cleanKey] || 'index.html';
    return `http://localhost:5500/${targetFile}${suffix}`;
  }

  const targetFile = ROUTE_FILES[cleanKey] || 'index.html';
  if (isInsideReactDistSubdir()) {
    if (cleanKey === 'about') {
      return `#about${suffix}`;
    }
    return `../../${targetFile}${suffix}`;
  }

  return `${targetFile}${suffix}`;
}

export function navigateToPage(pageKey, options = {}) {
  const { replace = false, query = {}, onSpaNavigate = null } = options;
  const cleanKey = String(pageKey || 'home').trim();

  if (isStandaloneViteServer() && REACT_PAGES.has(cleanKey)) {
    const nextHash = `#/${cleanKey}`;
    if (typeof window !== 'undefined' && window.location) {
      if (replace) {
        window.location.replace(nextHash);
      } else {
        window.location.hash = nextHash;
      }
    }
    if (typeof onSpaNavigate === 'function') {
      onSpaNavigate(cleanKey);
    }
    return;
  }

  const href = getPageHref(cleanKey, query);
  if (typeof window !== 'undefined' && window.location) {
    if (replace && typeof window.location.replace === 'function') {
      window.location.replace(href);
    } else {
      window.location.href = href;
    }
  }
}

export function getDashboardPageForRole(role) {
  if (role === 'donor') return 'donor-dashboard';
  if (role === 'ngo') return 'ngo-dashboard';
  if (role === 'admin') return 'admin-dashboard';
  return 'login';
}
