/**
 * Persistent regression tests for frontend authentication helpers and session guards
 * (js/auth.js, js/login.js, js/register.js, js/dashboard.js, js/my-requests.js, and protected HTML guards).
 * Uses Node's built-in test runner (node:test), assert/strict, and vm with mocked storage/DOM.
 * Run: node --test tests/authGuards.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");
const AUTH_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "auth.js"), "utf8");
const LOGIN_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "login.js"), "utf8");
const REGISTER_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "register.js"), "utf8");
const DASHBOARD_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "dashboard.js"), "utf8");
const MY_REQUESTS_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "my-requests.js"), "utf8");

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

function makeSignedLookingJwt(payload) {
  const encode = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

function loadAuthContext(initialSession = {}) {
  const sessionStorage = createStorageMock(initialSession);
  const redirects = [];
  const sandbox = {
    window: {
      location: {
        replace(url) {
          redirects.push(url);
        }
      }
    },
    global: {},
    sessionStorage,
    console: { log() {}, warn() {}, error() {} },
    atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
    Buffer,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    JSON
  };
  vm.runInNewContext(AUTH_JS_SOURCE, sandbox);
  return { api: sandbox, sessionStorage, redirects };
}

function runHtmlHeadGuard(filename, initialSession = {}) {
  const html = fs.readFileSync(path.join(REPO_ROOT, filename), "utf8");
  const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (m) => m[1]
  );
  const guardScript = inlineScripts[0];
  assert.ok(guardScript, `${filename} must have an inline head guard script`);

  const sessionStorage = createStorageMock(initialSession);
  const redirects = [];
  const sandbox = {
    window: {
      location: {
        replace(url) {
          redirects.push(url);
        }
      }
    },
    sessionStorage,
    atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    JSON
  };
  vm.runInNewContext(guardScript, sandbox);
  return {
    redirectedTo: redirects.length > 0 ? redirects[0] : null,
    hasUser: sessionStorage.getItem("currentUser") !== null,
    hasToken: sessionStorage.getItem("authToken") !== null
  };
}

function makeSimpleElement(id) {
  const listeners = {};
  return {
    id,
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    dataset: {},
    disabled: false,
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute() {},
    appendChild() {},
    addEventListener(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
    },
    click() {
      (listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} }));
    },
    querySelector() { return null; }
  };
}

describe("Frontend authentication helpers & login guards", () => {
  it("js/auth.js requires both valid currentUser and non-expired authToken for isLoggedIn()", () => {
    const validUser = JSON.stringify({ id: "u1", name: "Donor A", role: "donor" });
    const futureJwt = makeSignedLookingJwt({ id: "u1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });
    const expiredJwt = makeSignedLookingJwt({ id: "u1", role: "donor", exp: Math.floor(Date.now() / 1000) - 60 });

    // Token missing or blank -> logged out
    const noToken = loadAuthContext({ currentUser: validUser });
    assert.equal(noToken.api.isLoggedIn(), false);
    assert.equal(noToken.api.getAuthToken(), null);

    const blankToken = loadAuthContext({ currentUser: validUser, authToken: "   " });
    assert.equal(blankToken.api.isLoggedIn(), false);

    // User missing or malformed -> logged out
    const noUser = loadAuthContext({ authToken: futureJwt });
    assert.equal(noUser.api.isLoggedIn(), false);

    const badUser = loadAuthContext({ currentUser: "{bad-json", authToken: futureJwt });
    assert.equal(badUser.api.isLoggedIn(), false);

    const unsupportedRole = loadAuthContext({
      currentUser: JSON.stringify({ id: "u1", role: "guest" }),
      authToken: futureJwt
    });
    assert.equal(unsupportedRole.api.isLoggedIn(), false);

    // Missing or blank user.id -> rejected by getCurrentUser() & isLoggedIn()
    const missingId = loadAuthContext({
      currentUser: JSON.stringify({ name: "No ID User", role: "donor" }),
      authToken: futureJwt
    });
    assert.equal(missingId.api.getCurrentUser(), null);
    assert.equal(missingId.api.isLoggedIn(), false);

    const blankId = loadAuthContext({
      currentUser: JSON.stringify({ id: "   ", name: "Blank ID", role: "donor" }),
      authToken: futureJwt
    });
    assert.equal(blankId.api.getCurrentUser(), null);
    assert.equal(blankId.api.isLoggedIn(), false);

    // Expired JWT -> clears stale session and returns false
    const expiredSession = loadAuthContext({ currentUser: validUser, authToken: expiredJwt });
    assert.equal(expiredSession.api.isLoggedIn(), false);
    assert.equal(expiredSession.sessionStorage.getItem("currentUser"), null);
    assert.equal(expiredSession.sessionStorage.getItem("authToken"), null);

    // Valid user + valid token -> logged in, then logout clears both
    const validSession = loadAuthContext({ currentUser: validUser, authToken: futureJwt });
    assert.equal(validSession.api.isValidJwtToken(futureJwt), true);
    assert.equal(validSession.api.isTokenExpired(futureJwt), false);
    assert.equal(validSession.api.isLoggedIn(), true);
    assert.equal(validSession.api.getAuthToken(), futureJwt);
    validSession.api.logoutUser();
    assert.equal(validSession.api.isLoggedIn(), false);
    assert.equal(validSession.sessionStorage.getItem("currentUser"), null);
    assert.equal(validSession.sessionStorage.getItem("authToken"), null);
  });

  it("js/auth.js rejects malformed segment counts, invalid base64/JSON payloads, and missing or invalid exp claims", () => {
    const validUser = JSON.stringify({ id: "u1", name: "Donor A", role: "donor" });
    const headerB64 = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const validPayloadB64 = Buffer.from(JSON.stringify({ id: "u1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");

    const invalidTokens = [
      // Malformed segment counts & empty segments
      "single-segment",
      "two.segments",
      `${headerB64}.${validPayloadB64}.sig.extra`,
      `${headerB64}..sig`,
      `.${validPayloadB64}.sig`,
      `${headerB64}.${validPayloadB64}.`,
      // Invalid base64 / non-JSON / wrong-shape payloads & headers
      "valid.jwt.token",
      `${headerB64}.not!valid!base64.sig`,
      `${headerB64}.${Buffer.from("plain-text-not-json").toString("base64url")}.sig`,
      `${headerB64}.${Buffer.from("[]").toString("base64url")}.sig`,
      `${headerB64}.${Buffer.from("null").toString("base64url")}.sig`,
      `not-json-header.${validPayloadB64}.sig`,
      // Missing or invalid exp claims
      makeSignedLookingJwt({ id: "u1", role: "donor" }),
      makeSignedLookingJwt({ id: "u1", role: "donor", exp: "2099-01-01" }),
      makeSignedLookingJwt({ id: "u1", role: "donor", exp: null }),
      makeSignedLookingJwt({ id: "u1", role: "donor", exp: true }),
      makeSignedLookingJwt({ id: "u1", role: "donor", exp: 0 }),
      makeSignedLookingJwt({ id: "u1", role: "donor", exp: -100 })
    ];

    for (const badToken of invalidTokens) {
      const ctx = loadAuthContext({ currentUser: validUser, authToken: badToken });
      assert.equal(ctx.api.isValidJwtToken(badToken), false, `isValidJwtToken must reject: ${badToken}`);
      assert.equal(ctx.api.isTokenExpired(badToken), true, `isTokenExpired must treat malformed/no-exp as invalid: ${badToken}`);
      assert.equal(ctx.api.isLoggedIn(), false, `isLoggedIn must reject: ${badToken}`);
      assert.equal(ctx.sessionStorage.getItem("currentUser"), null, `getAuthToken must clear currentUser for: ${badToken}`);
      assert.equal(ctx.sessionStorage.getItem("authToken"), null, `getAuthToken must clear authToken for: ${badToken}`);
    }
  });

  it("requireAuthSession enforces token presence, valid user, and role matching", () => {
    const donorUser = JSON.stringify({ id: "d1", name: "Raj Hotel", role: "donor" });
    const futureJwt = makeSignedLookingJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });

    // Missing token clears stale user & redirects to login.html
    const missingToken = loadAuthContext({ currentUser: donorUser });
    assert.equal(missingToken.api.requireAuthSession("donor"), null);
    assert.equal(missingToken.redirects[0], "login.html");
    assert.equal(missingToken.sessionStorage.getItem("currentUser"), null);

    // Role mismatch redirects to user's own dashboard
    const wrongRole = loadAuthContext({ currentUser: donorUser, authToken: futureJwt });
    assert.equal(wrongRole.api.requireAuthSession("ngo"), null);
    assert.equal(wrongRole.redirects[0], "donor-dashboard.html");

    // Matching role succeeds
    const matched = loadAuthContext({ currentUser: donorUser, authToken: futureJwt });
    const session = matched.api.requireAuthSession("donor");
    assert.ok(session);
    assert.equal(session.user.role, "donor");
    assert.equal(session.token, futureJwt);
    assert.equal(matched.redirects.length, 0);
  });

  it("login.js and register.js avoid redirect loops on stale tokenless sessions and redirect valid sessions", () => {
    const donorUser = JSON.stringify({ id: "d1", name: "Raj Hotel", role: "donor" });
    const validJwt = makeSignedLookingJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });

    for (const [label, scriptSource] of [
      ["login.js", LOGIN_JS_SOURCE],
      ["register.js", REGISTER_JS_SOURCE]
    ]) {
      // Stale currentUser without authToken stays on login/register and clears stale data
      const staleRedirects = [];
      const staleStorage = createStorageMock({ currentUser: donorUser });
      const staleCtx = {
        window: { location: { replace(u) { staleRedirects.push(u); } } },
        global: {},
        document: {
          readyState: "complete",
          getElementById(id) { return makeSimpleElement(id); },
          addEventListener() {}
        },
        sessionStorage: staleStorage,
        console: { log() {}, warn() {}, error() {} },
        atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
        Date, Object, Array, String, Number, Boolean, JSON
      };
      vm.runInNewContext(AUTH_JS_SOURCE, staleCtx);
      vm.runInNewContext(scriptSource, staleCtx);
      assert.equal(staleRedirects.length, 0, `${label} must not redirect when authToken is missing`);
      assert.equal(staleStorage.getItem("currentUser"), null, `${label} must clear stale currentUser`);

      // Valid user + valid token redirects to dashboard
      const okRedirects = [];
      const okStorage = createStorageMock({ currentUser: donorUser, authToken: validJwt });
      const okCtx = {
        window: { location: { replace(u) { okRedirects.push(u); } } },
        global: {},
        document: {
          readyState: "complete",
          getElementById(id) { return makeSimpleElement(id); },
          addEventListener() {}
        },
        sessionStorage: okStorage,
        console: { log() {}, warn() {}, error() {} },
        atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
        Date, Object, Array, String, Number, Boolean, JSON
      };
      vm.runInNewContext(AUTH_JS_SOURCE, okCtx);
      vm.runInNewContext(scriptSource, okCtx);
      assert.equal(okRedirects[0], "donor-dashboard.html", `${label} must redirect valid session`);
    }
  });

  it("all 7 protected HTML inline head guards reject missing token, missing user, expired JWT, and wrong roles", () => {
    const donorUser = JSON.stringify({ id: "d1", name: "Donor", role: "donor" });
    const ngoUser = JSON.stringify({ id: "n1", name: "NGO", role: "ngo" });
    const adminUser = JSON.stringify({ id: "a1", name: "Admin", role: "admin" });
    const validJwt = makeSignedLookingJwt({ id: "u1", exp: Math.floor(Date.now() / 1000) + 3600 });
    const expiredJwt = makeSignedLookingJwt({ id: "u1", exp: Math.floor(Date.now() / 1000) - 60 });

    const protectedPages = [
      { file: "donor-dashboard.html", allowedRole: "donor" },
      { file: "donate-food.html", allowedRole: "donor" },
      { file: "ngo-dashboard.html", allowedRole: "ngo" },
      { file: "my-requests.html", allowedRole: "ngo" },
      { file: "admin-dashboard.html", allowedRole: "admin" },
      { file: "available-donations.html", allowedRole: null },
      { file: "donation-details.html", allowedRole: null }
    ];

    for (const { file, allowedRole } of protectedPages) {
      // 1. Token missing with stale currentUser -> clear & redirect to login.html
      const noToken = runHtmlHeadGuard(file, { currentUser: donorUser });
      assert.equal(noToken.redirectedTo, "login.html", `${file}: missing token must redirect`);
      assert.equal(noToken.hasUser, false, `${file}: missing token must clear stale currentUser`);

      // 2. Blank authToken -> clear & redirect to login.html
      const blankToken = runHtmlHeadGuard(file, { currentUser: donorUser, authToken: "   " });
      assert.equal(blankToken.redirectedTo, "login.html", `${file}: whitespace token must redirect`);
      assert.equal(blankToken.hasUser, false);
      assert.equal(blankToken.hasToken, false);

      // 3. User missing with stray authToken -> clear & redirect to login.html
      const noUser = runHtmlHeadGuard(file, { authToken: validJwt });
      assert.equal(noUser.redirectedTo, "login.html", `${file}: missing user must redirect`);
      assert.equal(noUser.hasToken, false, `${file}: missing user must clear stray authToken`);

      // 3b. Valid role but missing or blank user.id -> clear & redirect to login.html
      for (const badUserJson of [
        JSON.stringify({ name: "Missing ID", role: allowedRole || "donor" }),
        JSON.stringify({ id: "   ", name: "Blank ID", role: allowedRole || "donor" })
      ]) {
        const missingId = runHtmlHeadGuard(file, { currentUser: badUserJson, authToken: validJwt });
        assert.equal(missingId.redirectedTo, "login.html", `${file}: missing/blank user.id must redirect`);
        assert.equal(missingId.hasUser, false, `${file}: missing/blank user.id must clear currentUser`);
        assert.equal(missingId.hasToken, false, `${file}: missing/blank user.id must clear authToken`);
      }

      // 4. Expired JWT -> clear & redirect to login.html
      const expired = runHtmlHeadGuard(file, { currentUser: donorUser, authToken: expiredJwt });
      assert.equal(expired.redirectedTo, "login.html", `${file}: expired JWT must redirect`);
      assert.equal(expired.hasUser, false);
      assert.equal(expired.hasToken, false);

      // 4b. Malformed JWT shapes, undecodable payloads, and missing/invalid exp -> clear & redirect
      const malformedTokens = [
        "one-segment",
        "two.parts",
        "a.b.c.d",
        "valid.jwt.token",
        `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.not!base64.sig`,
        `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from("not-json").toString("base64url")}.sig`,
        makeSignedLookingJwt({ id: "d1", role: "donor" }),
        makeSignedLookingJwt({ id: "d1", role: "donor", exp: "invalid" }),
        makeSignedLookingJwt({ id: "d1", role: "donor", exp: 0 })
      ];
      for (const badToken of malformedTokens) {
        const res = runHtmlHeadGuard(file, { currentUser: donorUser, authToken: badToken });
        assert.equal(res.redirectedTo, "login.html", `${file}: malformed token (${badToken}) must redirect`);
        assert.equal(res.hasUser, false, `${file}: malformed token must clear currentUser`);
        assert.equal(res.hasToken, false, `${file}: malformed token must clear authToken`);
      }

      // 5. Valid donor / ngo / admin access & role mismatch checks
      const donorAccess = runHtmlHeadGuard(file, { currentUser: donorUser, authToken: validJwt });
      const ngoAccess = runHtmlHeadGuard(file, { currentUser: ngoUser, authToken: validJwt });
      const adminAccess = runHtmlHeadGuard(file, { currentUser: adminUser, authToken: validJwt });

      if (allowedRole === "donor") {
        assert.equal(donorAccess.redirectedTo, null);
        assert.equal(ngoAccess.redirectedTo, "ngo-dashboard.html");
        assert.equal(adminAccess.redirectedTo, "admin-dashboard.html");
      } else if (allowedRole === "ngo") {
        assert.equal(ngoAccess.redirectedTo, null);
        assert.equal(donorAccess.redirectedTo, "donor-dashboard.html");
        assert.equal(adminAccess.redirectedTo, "admin-dashboard.html");
      } else if (allowedRole === "admin") {
        assert.equal(adminAccess.redirectedTo, null);
        assert.equal(donorAccess.redirectedTo, "donor-dashboard.html");
        assert.equal(ngoAccess.redirectedTo, "ngo-dashboard.html");
      } else {
        assert.equal(donorAccess.redirectedTo, null);
        assert.equal(ngoAccess.redirectedTo, null);
        assert.equal(adminAccess.redirectedTo, null);
      }
    }
  });

  it("runtime dashboard.js and my-requests.js controllers block tokenless or role-mismatched sessions and clean logout", async () => {
    const validJwt = makeSignedLookingJwt({ id: "u1", exp: Math.floor(Date.now() / 1000) + 3600 });

    // Dashboard with missing token -> redirects to login.html without calling fetch
    let fetchCount = 0;
    const staleDashRedirects = [];
    const staleDashStorage = createStorageMock({
      currentUser: JSON.stringify({ id: "d1", name: "Raj Hotel", role: "donor" })
    });
    const dashEls = {
      donorDashboardBody: makeSimpleElement("donorDashboardBody"),
      logoutBtn: makeSimpleElement("logoutBtn")
    };
    const dashCtx = {
      window: { location: { replace(u) { staleDashRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return dashEls[id] || null; },
        addEventListener() {}
      },
      localStorage: createStorageMock(),
      sessionStorage: staleDashStorage,
      fetch: async () => { fetchCount += 1; return { ok: true, status: 200, json: async () => [] }; },
      console: { log() {}, warn() {}, error() {} },
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      Date, Object, Array, String, Number, Boolean, JSON, Promise
    };
    vm.runInNewContext(AUTH_JS_SOURCE, dashCtx);
    vm.runInNewContext(DASHBOARD_JS_SOURCE, dashCtx);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(staleDashRedirects[0], "login.html");
    assert.equal(staleDashStorage.getItem("currentUser"), null);
    assert.equal(fetchCount, 0);

    // My-requests with donor role -> redirects to donor-dashboard.html without calling fetch
    let myReqFetchCount = 0;
    const mismatchRedirects = [];
    const donorStorage = createStorageMock({
      currentUser: JSON.stringify({ id: "d1", name: "Raj Hotel", role: "donor" }),
      authToken: validJwt
    });
    const reqEls = {
      myRequestsFeed: makeSimpleElement("myRequestsFeed"),
      logoutBtn: makeSimpleElement("logoutBtn")
    };
    const reqCtx = {
      window: { location: { replace(u) { mismatchRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return reqEls[id] || null; },
        addEventListener() {}
      },
      localStorage: createStorageMock(),
      sessionStorage: donorStorage,
      fetch: async () => { myReqFetchCount += 1; return { ok: true, status: 200, json: async () => [] }; },
      console: { log() {}, warn() {}, error() {} },
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      Date, Object, Array, String, Number, Boolean, JSON, Promise
    };
    vm.runInNewContext(AUTH_JS_SOURCE, reqCtx);
    vm.runInNewContext(MY_REQUESTS_JS_SOURCE, reqCtx);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(mismatchRedirects[0], "donor-dashboard.html");
    assert.equal(myReqFetchCount, 0);

    // Logout on NGO My Requests clears both keys and redirects to index.html
    const ngoRedirects = [];
    const ngoStorage = createStorageMock({
      currentUser: JSON.stringify({ id: "n1", name: "Hope NGO", role: "ngo" }),
      authToken: validJwt
    });
    const ngoLogoutBtn = makeSimpleElement("logoutBtn");
    const ngoReqEls = {
      myRequestsFeed: makeSimpleElement("myRequestsFeed"),
      logoutBtn: ngoLogoutBtn
    };
    const ngoCtx = {
      window: { location: { replace(u) { ngoRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return ngoReqEls[id] || null; },
        addEventListener() {}
      },
      localStorage: createStorageMock(),
      sessionStorage: ngoStorage,
      fetchLiveDonationById: undefined,
      fetchMyRequests: async () => ({ ok: true, status: 200, donations: [] }),
      console: { log() {}, warn() {}, error() {} },
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      Date, Object, Array, String, Number, Boolean, JSON, Promise
    };
    vm.runInNewContext(AUTH_JS_SOURCE, ngoCtx);
    vm.runInNewContext(MY_REQUESTS_JS_SOURCE, ngoCtx);
    ngoLogoutBtn.click();
    assert.equal(ngoStorage.getItem("currentUser"), null);
    assert.equal(ngoStorage.getItem("authToken"), null);
    assert.equal(ngoRedirects[0], "index.html");
  });

  it("runtime dashboard.js redirects a valid donor session on adminDashboardBody without fetching admin data", async () => {
    const validDonorJwt = makeSignedLookingJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });
    const donorSession = {
      currentUser: JSON.stringify({ id: "d1", name: "Raj Hotel", role: "donor" }),
      authToken: validDonorJwt
    };

    // 1. With requireAuthSession available (normal admin-dashboard.html script order)
    let adminFetchCount = 0;
    const adminRedirects = [];
    const adminEls = {
      adminDashboardBody: makeSimpleElement("adminDashboardBody"),
      userGreeting: makeSimpleElement("userGreeting"),
      adminErrorText: makeSimpleElement("adminErrorText"),
      logoutBtn: makeSimpleElement("logoutBtn")
    };
    const adminCtx = {
      window: { location: { replace(u) { adminRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return adminEls[id] || null; },
        addEventListener() {}
      },
      localStorage: createStorageMock(),
      sessionStorage: createStorageMock(donorSession),
      fetch: async () => { adminFetchCount += 1; return { ok: true, status: 200, json: async () => ({}) }; },
      console: { log() {}, warn() {}, error() {} },
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      Date, Object, Array, String, Number, Boolean, JSON, Promise
    };
    vm.runInNewContext(AUTH_JS_SOURCE, adminCtx);
    vm.runInNewContext(DASHBOARD_JS_SOURCE, adminCtx);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(adminRedirects[0], "donor-dashboard.html");
    assert.equal(adminFetchCount, 0);
    assert.equal(adminEls.userGreeting.textContent, "");
    assert.equal(adminEls.adminErrorText.textContent, "");

    // 2. Fallback branch when requireAuthSession is unavailable but getCurrentUser/getAuthToken exist
    let fallbackFetchCount = 0;
    const fallbackRedirects = [];
    const fallbackEls = {
      adminDashboardBody: makeSimpleElement("adminDashboardBody"),
      userGreeting: makeSimpleElement("userGreeting"),
      adminErrorText: makeSimpleElement("adminErrorText"),
      logoutBtn: makeSimpleElement("logoutBtn")
    };
    const fallbackCtx = {
      window: { location: { replace(u) { fallbackRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return fallbackEls[id] || null; },
        addEventListener() {}
      },
      localStorage: createStorageMock(),
      sessionStorage: createStorageMock(donorSession),
      getCurrentUser: () => ({ id: "d1", name: "Raj Hotel", role: "donor" }),
      getAuthToken: () => validDonorJwt,
      logoutUser() {},
      fetch: async () => { fallbackFetchCount += 1; return { ok: true, status: 200, json: async () => ({}) }; },
      console: { log() {}, warn() {}, error() {} },
      Date, Object, Array, String, Number, Boolean, JSON, Promise
    };
    vm.runInNewContext(DASHBOARD_JS_SOURCE, fallbackCtx);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(fallbackRedirects[0], "donor-dashboard.html");
    assert.equal(fallbackFetchCount, 0);
  });
});
