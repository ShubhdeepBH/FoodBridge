/**
 * Persistent regression tests for Phase 10 frontend polish:
 * - js/app.js unused sampleFallbackDonations removal & explicit error/cache handling
 * - Donor dashboard "Not tracked" impact metric (no quantity * 10 heuristic)
 * - Admin dashboard failure Retry action (admin-dashboard.html + js/dashboard.js)
 * - React About Us LearnMore notification copy accuracy
 *
 * Uses Node's built-in test runner (node:test), assert/strict, and vm with mocked DOM.
 * Run: node --test tests/dashboard.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  React,
  createStorageMock,
  loadReactModule,
  makeSignedJwt,
  renderReactApp
} = require("./helpers/reactHarness");

const REPO_ROOT = path.resolve(__dirname, "..");
const APP_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "app.js"), "utf8");
const DASHBOARD_JS_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "js", "dashboard.js"), "utf8");
const ADMIN_HTML_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "admin-dashboard.html"), "utf8");
const DETAILS_HTML_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "donation-details.html"), "utf8");
const LEARNMORE_JSX_SOURCE = fs.readFileSync(
  path.join(REPO_ROOT, "react-about", "src", "components", "LearnMore.jsx"),
  "utf8"
);

function makeElement(id) {
  const listeners = {};
  const attrs = {};
  let _innerHTML = "";
  return {
    id,
    value: "",
    textContent: "",
    style: {},
    dataset: {},
    disabled: false,
    children: [],
    className: "",
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(val) {
      _innerHTML = String(val);
      this.children = [];
    },
    classList: { add() {}, remove() {}, contains() { return false; } },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
    },
    click() {
      (listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} }));
    },
    querySelector() {
      return null;
    }
  };
}

describe("Frontend polish & dashboard regression checks", () => {
  it("js/app.js omits sampleFallbackDonations exports and renders explicit unavailable state", async () => {
    const scrollContainer = makeElement("scrollContainer");
    const retryBtn = makeElement("homepageRetryBtn");
    const elsById = { homepageRetryBtn: retryBtn };

    const sandbox = {
      window: { location: { href: "" } },
      global: {},
      document: {
        readyState: "loading",
        documentElement: { dataset: {} },
        querySelector(sel) {
          return sel === ".available-section .donation-scroll" ? scrollContainer : null;
        },
        getElementById(id) {
          return elsById[id] || null;
        },
        createElement() {
          return makeElement("node");
        },
        addEventListener() {}
      },
      fetchLiveDonations: async () => ({
        ok: false,
        status: 0,
        message: "API offline",
        donations: [],
        hasCache: false,
        cachedDonations: []
      }),
      Date,
      Object,
      Array,
      String,
      Number,
      Boolean,
      JSON,
      URL,
      Promise,
      encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(APP_JS_SOURCE, sandbox);
    assert.equal(sandbox.window.sampleFallbackDonations, undefined);
    assert.equal(sandbox.global.sampleFallbackDonations, undefined);
    assert.ok(!APP_JS_SOURCE.includes("sampleFallbackDonations"));

    await sandbox.window.initAvailableNow();
    assert.ok(scrollContainer.innerHTML.includes("Live Donations Unavailable"));
    assert.ok(!scrollContainer.innerHTML.includes("Fresh Baguettes"));
  });

  it("donor dashboard marks Meals Provided as 'Not tracked' instead of computing quantity * 10", async () => {
    const donorUser = JSON.stringify({ id: "donor-1", name: "Raj Hotel", role: "donor" });
    const jwt = makeSignedJwt({ id: "donor-1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });

    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "donor-dashboard",
      sessionStorage: createStorageMock({ currentUser: donorUser, authToken: jwt }),
      localStorage: createStorageMock(),
      fetch: async (url) => {
        if (String(url).includes("/notifications")) {
          return { ok: true, status: 200, json: async () => (String(url).includes("unread-count") ? { unreadCount: 0 } : []) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f100000000000000000001",
              donorId: "donor-1",
              title: "Bakery Trays",
              quantity: "25 Boxes",
              status: "completed",
              expiry: new Date(Date.now() + 3600000).toISOString()
            },
            {
              _id: "65f100000000000000000002",
              donorId: "donor-1",
              title: "Rice Bowls",
              quantity: "10 Bowls",
              status: "available",
              expiry: new Date(Date.now() + 3600000).toISOString()
            }
          ]
        };
      }
    });

    const App = appMod.exports.default;
    const harness = renderReactApp(() => React.createElement(App, { initialPage: "donor-dashboard" }));
    await harness.flushAsync();

    assert.equal(harness.getText(harness.getById("statDonorTotal")).trim(), "2");
    assert.equal(harness.getText(harness.getById("statDonorActive")).trim(), "1");
    assert.equal(harness.getText(harness.getById("statDonorImpact")).trim(), "Not tracked");
    assert.ok(harness.getText().includes("Meals Provided (Impact Tracking Planned)"));
    assert.ok(!harness.getText().includes("350"));
  });

  it("legacy donor dashboard renderer also reports Not tracked for compatibility", () => {
    const els = {
      statDonorTotal: makeElement("statDonorTotal"),
      statDonorActive: makeElement("statDonorActive"),
      statDonorImpact: makeElement("statDonorImpact"),
      activeDonationsList: makeElement("activeDonationsList")
    };

    const sandbox = {
      window: { location: { href: "", replace() {} } },
      global: {},
      document: {
        readyState: "loading",
        getElementById(id) { return els[id] || null; },
        createElement() { return makeElement("card"); },
        addEventListener() {}
      },
      Date,
      Object,
      Array,
      String,
      Number,
      Boolean,
      JSON,
      URL,
      parseInt,
      encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(DASHBOARD_JS_SOURCE, sandbox);
    sandbox.window.renderDonorDashboard("donor-1", [
      {
        id: "65f100000000000000000001",
        donorId: "donor-1",
        title: "Bakery Trays",
        quantity: "25 Boxes",
        status: "completed",
        expiry: new Date(Date.now() + 3600000).toISOString()
      },
      {
        id: "65f100000000000000000002",
        donorId: "donor-1",
        title: "Produce Crates",
        quantity: "10 kg",
        status: "available",
        expiry: new Date(Date.now() + 3600000).toISOString()
      }
    ]);

    assert.equal(els.statDonorTotal.textContent, 2);
    assert.equal(els.statDonorActive.textContent, 1);
    assert.equal(els.statDonorImpact.textContent, "Not tracked");
  });

  it("admin dashboard failure state provides a working Retry button that re-fetches admin endpoints", async () => {
    assert.match(
      ADMIN_HTML_SOURCE,
      /<button[^>]*type="button"[^>]*id="adminRetryBtn"[^>]*>Retry<\/button>/i
    );

    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({ id: "admin-1", role: "admin", exp: Math.floor(Date.now() / 1000) + 3600 })
    ).toString("base64url");
    const validAdminJwt = `${header}.${payload}.sig`;

    const els = {
      adminDashboardBody: makeElement("adminDashboardBody"),
      logoutBtn: makeElement("logoutBtn"),
      userGreeting: makeElement("userGreeting"),
      adminErrorBanner: makeElement("adminErrorBanner"),
      adminErrorText: makeElement("adminErrorText"),
      adminRetryBtn: makeElement("adminRetryBtn"),
      adminRecentTableBody: makeElement("adminRecentTableBody"),
      adminDonorsGrid: makeElement("adminDonorsGrid"),
      adminNgosGrid: makeElement("adminNgosGrid"),
      adminFilterAll: makeElement("adminFilterAll"),
      adminFilterAvailable: makeElement("adminFilterAvailable"),
      adminFilterRequested: makeElement("adminFilterRequested"),
      adminFilterCompleted: makeElement("adminFilterCompleted"),
      adminFilterCancelled: makeElement("adminFilterCancelled"),
      adminStatTotalUsers: makeElement("adminStatTotalUsers"),
      adminStatDonors: makeElement("adminStatDonors"),
      adminStatNgos: makeElement("adminStatNgos"),
      adminStatTotal: makeElement("adminStatTotal"),
      adminStatAvailable: makeElement("adminStatAvailable"),
      adminStatRequested: makeElement("adminStatRequested"),
      adminStatCompleted: makeElement("adminStatCompleted"),
      adminStatCancelled: makeElement("adminStatCancelled")
    };

    let attempt = 0;
    const requestedPaths = [];
    const sandbox = {
      window: { location: { href: "", replace() {} } },
      global: {},
      document: {
        readyState: "loading",
        getElementById(id) { return els[id] || null; },
        createElement() { return makeElement("el"); },
        addEventListener() {}
      },
      requireAuthSession: () => ({
        user: { id: "admin-1", name: "Platform Admin", role: "admin" },
        token: validAdminJwt
      }),
      getAuthToken: () => validAdminJwt,
      API_BASE_URL: "http://localhost:5000/api",
      fetch: async (url) => {
        requestedPaths.push(String(url));
        if (attempt === 0) {
          throw new Error("Simulated offline error");
        }
        if (String(url).endsWith("/admin/stats")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              users: { total: 4, donors: 2, ngos: 1 },
              donations: { total: 3, available: 1, requested: 1, completed: 1, cancelled: 0 }
            })
          };
        }
        return { ok: true, status: 200, json: async () => [] };
      },
      Date,
      Object,
      Array,
      String,
      Number,
      Boolean,
      JSON,
      URL,
      Promise,
      encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(DASHBOARD_JS_SOURCE, sandbox);

    // First attempt fails -> error banner + Retry buttons visible
    await sandbox.window.initDashboard();
    assert.equal(els.adminErrorBanner.style.display, "flex");
    assert.equal(els.adminRetryBtn.style.display, "inline-flex");
    assert.ok(els.adminRecentTableBody.innerHTML.includes('id="adminTableRetryBtn"'));

    // Next attempt succeeds when user activates Retry
    attempt = 1;
    els.adminRetryBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(els.adminErrorBanner.style.display, "none");
    assert.equal(els.adminStatTotalUsers.textContent, 4);
    assert.equal(els.adminStatCompleted.textContent, 1);
    assert.ok(requestedPaths.length >= 6);
  });

  it("React LearnMore component describes lifecycle polling notifications without overstated real-time claims", () => {
    assert.ok(!/Instant Real-Time Notification/i.test(LEARNMORE_JSX_SOURCE));
    assert.ok(!/notifies nearby verified NGOs immediately/i.test(LEARNMORE_JSX_SOURCE));
    assert.ok(/lifecycle notifications/i.test(LEARNMORE_JSX_SOURCE));
    assert.ok(/load or refresh/i.test(LEARNMORE_JSX_SOURCE));
  });

  it("homepage offline cache view strips private pickupLocation and pickupInstructions before rendering cards", async () => {
    const scrollContainer = makeElement("scrollContainer");
    const showCacheBtn = makeElement("homepageShowCacheBtn");
    const retryBtn = makeElement("homepageRetryBtn");
    const cacheRetryBtn = makeElement("homepageCacheRetryBtn");
    const elsById = {
      homepageShowCacheBtn: showCacheBtn,
      homepageRetryBtn: retryBtn,
      homepageCacheRetryBtn: cacheRetryBtn
    };

    const sandbox = {
      window: { location: { href: "" } },
      global: {},
      document: {
        readyState: "loading",
        documentElement: { dataset: {} },
        querySelector(sel) {
          return sel === ".available-section .donation-scroll" ? scrollContainer : null;
        },
        getElementById(id) {
          return elsById[id] || null;
        },
        createElement() {
          return makeElement("node");
        },
        addEventListener() {}
      },
      fetchLiveDonations: async () => ({
        ok: false,
        status: 0,
        message: "API offline",
        donations: [],
        hasCache: true,
        cachedDonations: [
          {
            id: "657f1f77bcf86cd799439088",
            title: "Evening Pastry Basket",
            category: "bakery",
            status: "available",
            donorName: "River Bakery",
            pickupLocation: "Secret Loading Bay 9",
            pickupInstructions: "Call private ext 555",
            expiry: new Date(Date.now() + 3600000).toISOString()
          }
        ]
      }),
      Date,
      Object,
      Array,
      String,
      Number,
      Boolean,
      JSON,
      URL,
      Promise,
      encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(APP_JS_SOURCE, sandbox);
    await sandbox.window.initAvailableNow();
    showCacheBtn.click();

    assert.equal(scrollContainer.children.length >= 2, true);
    const renderedCardHtml = scrollContainer.children.map((c) => c.innerHTML).join("\n");
    assert.ok(renderedCardHtml.includes("Offline Cache:"));
    assert.ok(renderedCardHtml.includes("Evening Pastry Basket"));
    assert.ok(renderedCardHtml.includes("River Bakery"));
    assert.ok(!renderedCardHtml.includes("Secret Loading Bay 9"));
    assert.ok(!renderedCardHtml.includes("Call private ext 555"));
  });

  it("donation-details goBackToFeed routes admin to admin-dashboard.html while preserving donor/NGO and feed-referrer behavior", () => {
    const inlineScripts = [...DETAILS_HTML_SOURCE.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
      (m) => m[1]
    );
    const detailsScript = inlineScripts[1];
    assert.ok(detailsScript, "donation-details.html must contain the inline details script");

    function invokeGoBack({ user = null, referrer = "" } = {}) {
      const sandbox = {
        window: { location: { href: "" } },
        document: {
          referrer,
          addEventListener() {}
        },
        getCurrentUser: () => user
      };
      vm.runInNewContext(detailsScript, sandbox);
      sandbox.goBackToFeed();
      return sandbox.window.location.href;
    }

    assert.equal(invokeGoBack({ user: { id: "a1", role: "admin" }, referrer: "" }), "admin-dashboard.html");
    assert.equal(
      invokeGoBack({ user: { id: "a1", role: "admin" }, referrer: "http://localhost:5500/admin-dashboard.html" }),
      "admin-dashboard.html"
    );
    assert.equal(
      invokeGoBack({ user: { id: "a1", role: "admin" }, referrer: "http://localhost:5500/available-donations.html" }),
      "available-donations.html"
    );
    assert.equal(invokeGoBack({ user: { id: "d1", role: "donor" }, referrer: "" }), "donor-dashboard.html");
    assert.equal(invokeGoBack({ user: { id: "n1", role: "ngo" }, referrer: "" }), "available-donations.html");
    assert.equal(invokeGoBack({ user: null, referrer: "" }), "index.html");
  });

  it("donation-details offline cache view omits claim/status mutation controls while online view preserves them", async () => {
    const inlineScripts = [...DETAILS_HTML_SOURCE.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
      (m) => m[1]
    );
    const detailsScript = inlineScripts[1];
    assert.ok(detailsScript, "donation-details.html must contain the inline details script");

    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const itemId = "65f100000000000000000099";

    function setupDetailsHarness({ user, liveResult }) {
      let domReadyHandler = null;
      let claimCalls = 0;
      let statusCalls = 0;
      const els = {
        dynamicDetailsWrapper: makeElement("dynamicDetailsWrapper"),
        detailsViewCacheBtn: makeElement("detailsViewCacheBtn"),
        detailsRetryBtn: makeElement("detailsRetryBtn"),
        detailsOfflineRetryBtn: makeElement("detailsOfflineRetryBtn"),
        detailsFeedbackBanner: makeElement("detailsFeedbackBanner"),
        detailsFeedbackText: makeElement("detailsFeedbackText")
      };

      const sandbox = {
        window: {
          location: { search: `?id=${itemId}`, href: "" }
        },
        document: {
          referrer: "",
          getElementById(id) { return els[id] || null; },
          addEventListener(evt, fn) {
            if (evt === "DOMContentLoaded") domReadyHandler = fn;
          }
        },
        URLSearchParams,
        URL,
        Date,
        Object,
        Array,
        String,
        Number,
        Boolean,
        Promise,
        encodeURIComponent,
        console: { log() {}, warn() {}, error() {} },
        getCurrentUser: () => user,
        fetchLiveDonationById: async () => liveResult,
        claimDonationById: async () => { claimCalls += 1; return { ok: true }; },
        updateDonationStatusById: async () => { statusCalls += 1; return { ok: true }; }
      };

      vm.runInNewContext(detailsScript, sandbox);
      return { sandbox, els, domReadyHandler, getClaimCalls: () => claimCalls, getStatusCalls: () => statusCalls };
    }

    // 1. Offline cache view for NGO on cached available item -> read-only, no #confirmRequestBtn
    const offlineNgo = setupDetailsHarness({
      user: { id: "ngo-1", role: "ngo" },
      liveResult: {
        ok: false,
        status: 0,
        source: "error",
        message: "API offline",
        hasCache: true,
        cachedDonation: {
          id: itemId,
          _id: itemId,
          title: "Cached Meals",
          category: "prepared",
          quantity: "10 Boxes",
          status: "available",
          expiry: futureIso,
          donorName: "Corner Diner"
        }
      }
    });
    offlineNgo.domReadyHandler();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(offlineNgo.els.dynamicDetailsWrapper.innerHTML.includes('id="detailsViewCacheBtn"'));

    offlineNgo.els.detailsViewCacheBtn.click();
    const offlineHtml = offlineNgo.els.dynamicDetailsWrapper.innerHTML;
    assert.ok(offlineHtml.includes('id="detailsOfflineReadOnlyNotice"'));
    assert.ok(offlineHtml.includes("Offline Cache (Read-Only)"));
    assert.ok(offlineHtml.includes('id="detailsOfflineRetryBtn"'));
    assert.ok(!offlineHtml.includes('id="confirmRequestBtn"'));
    assert.ok(!offlineHtml.includes('id="markCompletedBtn"'));
    assert.ok(!offlineHtml.includes('id="cancelStatusBtn"'));

    // Defensive check: direct action calls do not hit claim/status APIs while in offline view
    await offlineNgo.sandbox.window.handleConfirmRequest();
    await offlineNgo.sandbox.window.handleStatusUpdate("completed");
    assert.equal(offlineNgo.getClaimCalls(), 0);
    assert.equal(offlineNgo.getStatusCalls(), 0);

    // 2. Normal online view for NGO preserves Confirm Request
    const onlineNgo = setupDetailsHarness({
      user: { id: "ngo-1", role: "ngo" },
      liveResult: {
        ok: true,
        status: 200,
        source: "live",
        donation: {
          id: itemId,
          _id: itemId,
          title: "Live Meals",
          category: "prepared",
          quantity: "10 Boxes",
          status: "available",
          expiry: futureIso,
          donorName: "Corner Diner"
        }
      }
    });
    onlineNgo.domReadyHandler();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(onlineNgo.els.dynamicDetailsWrapper.innerHTML.includes('id="confirmRequestBtn"'));
    assert.ok(!onlineNgo.els.dynamicDetailsWrapper.innerHTML.includes('id="detailsOfflineReadOnlyNotice"'));

    // 3. Normal online view for Donor owner on requested item preserves Complete & Cancel
    const onlineDonor = setupDetailsHarness({
      user: { id: "donor-1", role: "donor" },
      liveResult: {
        ok: true,
        status: 200,
        source: "live",
        donation: {
          id: itemId,
          _id: itemId,
          title: "Live Requested Meals",
          category: "prepared",
          quantity: "10 Boxes",
          status: "requested",
          donorId: "donor-1",
          expiry: futureIso,
          donorName: "Corner Diner"
        }
      }
    });
    onlineDonor.domReadyHandler();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(onlineDonor.els.dynamicDetailsWrapper.innerHTML.includes('id="markCompletedBtn"'));
    assert.ok(onlineDonor.els.dynamicDetailsWrapper.innerHTML.includes('id="cancelStatusBtn"'));
  });

  it("dashboard offline cache view hides status-mutation buttons on donor and NGO cards while online view retains them", async () => {
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    async function runDashboardFlow({ role, userId, bodyId, liveResponse }) {
      const els = {
        [bodyId]: makeElement(bodyId),
        logoutBtn: makeElement("logoutBtn"),
        userGreeting: makeElement("userGreeting"),
        dashboardErrorBanner: makeElement("dashboardErrorBanner"),
        dashboardErrorIcon: makeElement("dashboardErrorIcon"),
        dashboardErrorText: makeElement("dashboardErrorText"),
        dashboardRetryBtn: makeElement("dashboardRetryBtn"),
        dashboardFeedRetryBtn: makeElement("dashboardFeedRetryBtn"),
        dashboardShowCacheBtn: makeElement("dashboardShowCacheBtn"),
        statDonorTotal: makeElement("statDonorTotal"),
        statDonorActive: makeElement("statDonorActive"),
        statDonorImpact: makeElement("statDonorImpact"),
        activeDonationsList: makeElement("activeDonationsList"),
        ngoMealsCount: makeElement("ngoMealsCount"),
        ngoPeopleCount: makeElement("ngoPeopleCount"),
        ngoCo2Count: makeElement("ngoCo2Count"),
        ngoActivePickupsCount: makeElement("ngoActivePickupsCount"),
        ngoUrgentNoticeBanner: makeElement("ngoUrgentNoticeBanner"),
        ngoUpcomingPickups: makeElement("ngoUpcomingPickups")
      };

      const sandbox = {
        window: { location: { href: "", replace() {} } },
        global: {},
        document: {
          readyState: "loading",
          getElementById(id) { return els[id] || null; },
          createElement() { return makeElement("card"); },
          addEventListener() {}
        },
        requireAuthSession: () => ({
          user: { id: userId, name: "Demo Actor", role },
          token: "hdr.payload.sig"
        }),
        fetchLiveDonations: async () => liveResponse,
        Date,
        Object,
        Array,
        String,
        Number,
        Boolean,
        JSON,
        URL,
        Promise,
        encodeURIComponent,
        console: { log() {}, warn() {}, error() {} }
      };

      vm.runInNewContext(DASHBOARD_JS_SOURCE, sandbox);
      await sandbox.window.initDashboard();
      return els;
    }

    const sampleRecords = [
      {
        id: "65f100000000000000000101",
        title: "Requested Rice Batch",
        donorId: "donor-1",
        claimedById: "ngo-1",
        claimedByName: "Hope NGO",
        donorName: "Harbor Grill",
        status: "requested",
        quantity: "8 Boxes",
        expiry: futureIso
      },
      {
        id: "65f100000000000000000102",
        title: "Available Soup Pots",
        donorId: "donor-2",
        donorName: "City Kitchen",
        status: "available",
        quantity: "5 Pots",
        expiry: futureIso
      }
    ];

    // 1. Donor offline cache -> hides Complete/Cancel and marks Read-only (offline)
    const offlineDonorEls = await runDashboardFlow({
      role: "donor",
      userId: "donor-1",
      bodyId: "donorDashboardBody",
      liveResponse: { ok: false, status: 0, message: "Offline", donations: [], hasCache: true, cachedDonations: sampleRecords }
    });
    assert.ok(offlineDonorEls.activeDonationsList.innerHTML.includes('id="dashboardShowCacheBtn"'));
    offlineDonorEls.dashboardShowCacheBtn.click();

    const offlineDonorCardsHtml = offlineDonorEls.activeDonationsList.children.map((c) => c.innerHTML).join("\n");
    assert.ok(offlineDonorEls.dashboardErrorText.textContent.includes("read-only"));
    assert.ok(offlineDonorCardsHtml.includes("Read-only (offline)"));
    assert.ok(!offlineDonorCardsHtml.includes("btn-donor-complete"));
    assert.ok(!offlineDonorCardsHtml.includes("btn-donor-cancel"));
    assert.ok(offlineDonorCardsHtml.includes("btn-donor-details"));

    // 2. Donor online -> keeps Complete and Cancel buttons
    const onlineDonorEls = await runDashboardFlow({
      role: "donor",
      userId: "donor-1",
      bodyId: "donorDashboardBody",
      liveResponse: { ok: true, status: 200, donations: sampleRecords }
    });
    const onlineDonorCardsHtml = onlineDonorEls.activeDonationsList.children.map((c) => c.innerHTML).join("\n");
    assert.ok(onlineDonorCardsHtml.includes("btn-donor-complete"));
    assert.ok(onlineDonorCardsHtml.includes("btn-donor-cancel"));
    assert.ok(!onlineDonorCardsHtml.includes("Read-only (offline)"));

    // 3. NGO offline cache -> hides Mark Completed and "Claim / Details", marks Read-only (offline)
    const offlineNgoEls = await runDashboardFlow({
      role: "ngo",
      userId: "ngo-1",
      bodyId: "ngoDashboardBody",
      liveResponse: { ok: false, status: 0, message: "Offline", donations: [], hasCache: true, cachedDonations: sampleRecords }
    });
    offlineNgoEls.dashboardShowCacheBtn.click();

    const offlineNgoCardsHtml = offlineNgoEls.ngoUpcomingPickups.children.map((c) => c.innerHTML).join("\n");
    assert.equal(offlineNgoEls.ngoActivePickupsCount.textContent, "1");
    assert.equal(offlineNgoEls.ngoMealsCount.textContent, "Not tracked");
    assert.ok(offlineNgoCardsHtml.includes("Read-only (offline)"));
    assert.ok(offlineNgoCardsHtml.includes("View Cached Details"));
    assert.ok(!offlineNgoCardsHtml.includes("btn-ngo-complete"));
    assert.ok(!offlineNgoCardsHtml.includes("Claim / Details"));

    // 4. NGO online -> keeps Mark Completed and "Claim / Details"
    const onlineNgoEls = await runDashboardFlow({
      role: "ngo",
      userId: "ngo-1",
      bodyId: "ngoDashboardBody",
      liveResponse: { ok: true, status: 200, donations: sampleRecords }
    });
    const onlineNgoCardsHtml = onlineNgoEls.ngoUpcomingPickups.children.map((c) => c.innerHTML).join("\n");
    assert.ok(onlineNgoCardsHtml.includes("btn-ngo-complete"));
    assert.ok(onlineNgoCardsHtml.includes("Claim / Details"));
    assert.ok(!onlineNgoCardsHtml.includes("Read-only (offline)"));
  });
});
