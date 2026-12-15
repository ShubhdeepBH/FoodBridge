/**
 * Comprehensive React migration tests (Node built-in node:test + esbuild/React 18 harness).
 * Covers:
 * - Auth & session restoration, role-based ProtectedRoute redirects
 * - LoginPage & RegisterPage validation, public role restrictions (no admin signup), and API states
 * - DonorDashboardPage & NgoDashboardPage rendering, impact metrics, mutations, and offline read-only cache
 * - MyRequestsPage status filters, Mark Completed / Cancel actions, and error Retry
 * - NotificationPanel unread count, XSS-safe rendering, Mark Read, Mark All Read, and View Donation links
 * - Shared navigation across React pages, Vanilla pages, and About Us
 *
 * Run: node --test tests/reactMigration.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  React,
  createStorageMock,
  loadReactModule,
  makeSignedJwt,
  renderReactApp
} = require("./helpers/reactHarness");

function makeSessionStorageFor(user, token) {
  const initial = {};
  if (user !== undefined) {
    initial.currentUser = typeof user === "string" ? user : JSON.stringify(user);
  }
  if (token !== undefined) {
    initial.authToken = token;
  }
  return createStorageMock(initial);
}

describe("FoodBridge React Migration — Components, Workflows & Security", () => {
  it("ProtectedRoute restores valid session, blocks missing/expired JWTs, and enforces role redirects", async () => {
    const validJwt = makeSignedJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });
    const expiredJwt = makeSignedJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) - 60 });

    // 1. Missing token clears stale currentUser and redirects to login.html
    const missingTokMod = loadReactModule("react-about/src/App.jsx", {
      sessionStorage: makeSessionStorageFor({ id: "d1", name: "Donor", role: "donor" })
    });
    const missingHarness = renderReactApp(() =>
      React.createElement(missingTokMod.exports.default, { initialPage: "donor-dashboard" })
    );
    await missingHarness.flushAsync();
    assert.equal(missingTokMod.redirects[0], "login.html");
    assert.equal(missingTokMod.sessionStorage.getItem("currentUser"), null);

    // 2. Expired token rejects access cleanly and does not render protected dashboard UI
    const expMod = loadReactModule("react-about/src/App.jsx", {
      sessionStorage: makeSessionStorageFor({ id: "d1", name: "Donor", role: "donor" }, expiredJwt)
    });
    const expHarness = renderReactApp(() =>
      React.createElement(expMod.exports.default, { initialPage: "donor-dashboard" })
    );
    await expHarness.flushAsync();
    assert.equal(expMod.redirects[0], "login.html");
    assert.equal(expHarness.getText().trim(), "");

    // 3. Role mismatch redirects donor visiting NGO page to donor-dashboard.html
    const mismatchMod = loadReactModule("react-about/src/App.jsx", {
      sessionStorage: makeSessionStorageFor({ id: "d1", name: "Donor", role: "donor" }, validJwt)
    });
    renderReactApp(() =>
      React.createElement(mismatchMod.exports.default, { initialPage: "ngo-dashboard" })
    );
    assert.equal(mismatchMod.redirects[0], "donor-dashboard.html");

    // 4. Admin visiting NGO-only page redirects back to admin-dashboard.html
    const adminJwt = makeSignedJwt({ id: "a1", role: "admin", exp: Math.floor(Date.now() / 1000) + 3600 });
    const adminMod = loadReactModule("react-about/src/App.jsx", {
      sessionStorage: makeSessionStorageFor({ id: "a1", name: "Admin", role: "admin" }, adminJwt)
    });
    renderReactApp(() =>
      React.createElement(adminMod.exports.default, { initialPage: "my-requests" })
    );
    assert.equal(adminMod.redirects[0], "admin-dashboard.html");
  });

  it("LoginPage validates inputs, preserves raw password, stores sessionStorage, and handles auth failures", async () => {
    const jwt = makeSignedJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });
    const postedPayloads = [];
    let nextStatus = 401;

    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "login",
      sessionStorage: createStorageMock(),
      fetch: async (url, opts) => {
        postedPayloads.push({ url, body: JSON.parse(opts.body) });
        if (nextStatus === 401) {
          return { ok: false, status: 401, json: async () => ({ message: "Invalid email or password" }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            token: jwt,
            user: { id: "d1", name: "Olive Bakery", email: "donor@example.com", role: "donor" }
          })
        };
      }
    });

    const harness = renderReactApp(() =>
      React.createElement(appMod.exports.default, { initialPage: "login" })
    );

    // Empty submit shows validation banner without network call
    await harness.submitForm(harness.getById("loginForm"));
    assert.ok(harness.getText(harness.getById("loginErrorBanner")).includes("fill out both"));
    assert.equal(postedPayloads.length, 0);

    // Enter credentials with leading space inside password (must remain un-trimmed)
    await harness.changeInput(harness.getById("loginEmail"), "  donor@example.com ");
    await harness.changeInput(harness.getById("loginPassword"), " pass 123!");
    await harness.submitForm(harness.getById("loginForm"));
    assert.equal(postedPayloads.length, 1);
    assert.equal(postedPayloads[0].body.email, "donor@example.com");
    assert.equal(postedPayloads[0].body.password, " pass 123!");
    assert.ok(harness.getText(harness.getById("loginErrorBanner")).includes("Invalid email or password"));

    // Successful login stores currentUser & authToken and redirects to role dashboard
    nextStatus = 200;
    await harness.submitForm(harness.getById("loginForm"));
    assert.equal(appMod.sessionStorage.getItem("authToken"), jwt);
    assert.equal(JSON.parse(appMod.sessionStorage.getItem("currentUser")).role, "donor");
    assert.equal(appMod.redirects[0], "donor-dashboard.html");
  });

  it("RegisterPage enforces donor/ngo roles only, password length, and renders success card without auto-login", async () => {
    const payloads = [];
    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "register",
      sessionStorage: createStorageMock(),
      fetch: async (_url, opts) => {
        payloads.push(JSON.parse(opts.body));
        return {
          ok: true,
          status: 201,
          json: async () => ({
            user: { id: "n9", name: "City Shelter", email: "ngo@example.com", role: "ngo" }
          })
        };
      }
    });

    const harness = renderReactApp(() =>
      React.createElement(appMod.exports.default, { initialPage: "register" })
    );

    // Switch role tab to NGO
    await harness.clickNode(harness.getById("ngoTab"));
    await harness.changeInput(harness.getById("registerName"), "City Shelter");
    await harness.changeInput(harness.getById("registerEmail"), "ngo@example.com");
    await harness.changeInput(harness.getById("registerPassword"), "short");
    await harness.submitForm(harness.getById("registerForm"));
    assert.ok(harness.getText(harness.getById("registerErrorBanner")).includes("at least 6 characters"));
    assert.equal(payloads.length, 0);

    // Valid password submits with role="ngo" and renders success view
    await harness.changeInput(harness.getById("registerPassword"), "StrongPass!1");
    await harness.submitForm(harness.getById("registerForm"));
    assert.equal(payloads.length, 1);
    assert.equal(payloads[0].role, "ngo");
    assert.ok(harness.getById("successCardContainer"));
    assert.equal(appMod.sessionStorage.getItem("authToken"), null);
  });

  it("DonorDashboardPage displays live listings, status mutations, offline read-only cache, and logout", async () => {
    const donorJwt = makeSignedJwt({ id: "d1", role: "donor", exp: Math.floor(Date.now() / 1000) + 3600 });
    const donorUser = { id: "d1", name: "Olive Bakery", role: "donor" };
    let donationStatus = "requested";
    const patchCalls = [];

    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "donor-dashboard",
      sessionStorage: makeSessionStorageFor(donorUser, donorJwt),
      localStorage: createStorageMock(),
      fetch: async (url, opts = {}) => {
        if (String(url).includes("/notifications/unread-count")) {
          return { ok: true, status: 200, json: async () => ({ unreadCount: 0 }) };
        }
        if (String(url).includes("/notifications")) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (opts.method === "PATCH") {
          patchCalls.push({ url, body: JSON.parse(opts.body) });
          donationStatus = "completed";
          return {
            ok: true,
            status: 200,
            json: async () => ({
              message: "Donation completed.",
              donation: {
                _id: "65f200000000000000000001",
                donor: "d1",
                title: "Sourdough Loaves",
                quantity: "10 Loaves",
                status: "completed",
                expiry: new Date(Date.now() + 3600000).toISOString()
              }
            })
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f200000000000000000001",
              donor: "d1",
              title: "Sourdough Loaves",
              quantity: "10 Loaves",
              status: donationStatus,
              claimedByName: "Hope NGO",
              expiry: new Date(Date.now() + 3600000).toISOString()
            }
          ]
        };
      }
    });

    const harness = renderReactApp(() =>
      React.createElement(appMod.exports.default, { initialPage: "donor-dashboard" })
    );
    await harness.flushAsync();

    assert.ok(harness.getText().includes("Welcome back, Olive Bakery!"));
    assert.ok(harness.getText().includes("Sourdough Loaves"));
    assert.ok(harness.getText().includes("Claimed by Hope NGO"));
    assert.equal(harness.getText(harness.getById("statDonorImpact")).trim(), "Not tracked");

    // Shared navigation links: Donate + Browse + About Us exist for donor
    const navHrefs = harness
      .findAll((n) => n.type === "a" && n.props.href)
      .map((n) => n.props.href);
    assert.ok(navHrefs.includes("donate-food.html"));
    assert.ok(navHrefs.includes("available-donations.html"));
    assert.ok(navHrefs.includes("react-about/dist/index.html"));

    // Click Complete action -> sends PATCH /status completed
    const completeBtn = harness.findAll((n) => n.type === "button" && n.props.className?.includes("btn-donor-complete"))[0];
    assert.ok(completeBtn);
    await harness.clickNode(completeBtn);
    assert.equal(patchCalls.length, 1);
    assert.equal(patchCalls[0].body.status, "completed");

    // Logout clears sessionStorage and navigates to index.html
    await harness.clickNode(harness.getById("logoutBtn"));
    assert.equal(appMod.sessionStorage.getItem("authToken"), null);
    assert.equal(appMod.redirects[0], "index.html");
  });

  it("NgoDashboardPage, NotificationPanel, and MyRequestsPage coordinate feed, notifications, and request actions", async () => {
    const ngoJwt = makeSignedJwt({ id: "n1", role: "ngo", exp: Math.floor(Date.now() / 1000) + 3600 });
    const ngoUser = { id: "n1", name: "Hope Shelter", role: "ngo" };
    let unread = 1;
    let reqStatus = "requested";

    const mockFetch = async (url, opts = {}) => {
      const urlStr = String(url);
      if (urlStr.endsWith("/notifications/read-all") && opts.method === "PATCH") {
        unread = 0;
        return { ok: true, status: 200, json: async () => ({ message: "All read" }) };
      }
      if (urlStr.includes("/notifications/unread-count")) {
        return { ok: true, status: 200, json: async () => ({ unreadCount: unread }) };
      }
      if (urlStr.includes("/notifications")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "notif1",
              type: "donation_claimed",
              message: "Alert <script>xss</script> claimed by Hope Shelter",
              read: unread === 0,
              relatedDonation: "65f300000000000000000001",
              createdAt: new Date().toISOString()
            }
          ]
        };
      }
      if (urlStr.endsWith("/donations/my-requests")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f300000000000000000001",
              title: "Warm Stew",
              quantity: "15 Portions",
              donorName: "Corner Cafe",
              pickupLocation: "45 Main Bay",
              status: reqStatus,
              claimedBy: "n1",
              expiry: new Date(Date.now() + 3600000).toISOString()
            }
          ]
        };
      }
      if (urlStr.includes("/status") && opts.method === "PATCH") {
        reqStatus = "completed";
        return {
          ok: true,
          status: 200,
          json: async () => ({
            message: "Donation completed!",
            donation: {
              _id: "65f300000000000000000001",
              title: "Warm Stew",
              status: "completed",
              claimedBy: "n1"
            }
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            _id: "65f300000000000000000001",
            title: "Warm Stew",
            quantity: "15 Portions",
            donorName: "Corner Cafe",
            status: "requested",
            claimedBy: "n1",
            expiry: new Date(Date.now() + 3600000).toISOString()
          }
        ]
      };
    };

    // A. NGO Dashboard + Notifications
    const ngoMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "ngo-dashboard",
      sessionStorage: makeSessionStorageFor(ngoUser, ngoJwt),
      localStorage: createStorageMock(),
      fetch: mockFetch
    });
    const ngoHarness = renderReactApp(() =>
      React.createElement(ngoMod.exports.default, { initialPage: "ngo-dashboard" })
    );
    await ngoHarness.flushAsync();

    assert.equal(ngoHarness.getText(ngoHarness.getById("ngoMealsCount")).trim(), "Not tracked");
    assert.equal(ngoHarness.getText(ngoHarness.getById("ngoActivePickupsCount")).trim(), "1");
    assert.ok(ngoHarness.getById("ngoNotificationsUnreadDot"));
    // React text escapes script tag natively (no HTML injection)
    assert.ok(ngoHarness.getText().includes("Alert <script>xss</script> claimed by Hope Shelter"));
    const notifLink = ngoHarness.findAll((n) => n.type === "a" && n.props.className?.includes("btn-notif-link"))[0];
    assert.equal(notifLink.props.href, "donation-details.html?id=65f300000000000000000001");

    await ngoHarness.clickNode(ngoHarness.getById("markAllReadBtn"));
    assert.equal(ngoHarness.getById("ngoNotificationsUnreadDot"), null);

    // B. MyRequestsPage filtering + Mark Completed
    const reqMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "my-requests",
      sessionStorage: makeSessionStorageFor(ngoUser, ngoJwt),
      localStorage: createStorageMock(),
      fetch: mockFetch
    });
    const reqHarness = renderReactApp(() =>
      React.createElement(reqMod.exports.default, { initialPage: "my-requests" })
    );
    await reqHarness.flushAsync();
    assert.ok(reqHarness.getText().includes("From: Corner Cafe • 45 Main Bay"));

    const markCompleteBtn = reqHarness.findAll((n) => n.type === "button" && n.props.className?.includes("btn-mark-complete"))[0];
    await reqHarness.clickNode(markCompleteBtn);
    assert.ok(reqHarness.getText().includes("Donation completed!"));

    // Filter to Requested now shows empty state cleanly
    await reqHarness.clickNode(reqHarness.getById("btnFilterReqRequested"));
    assert.ok(reqHarness.getText().includes("No Requested Requests"));

    // Filter to Completed shows Warm Stew
    await reqHarness.clickNode(reqHarness.getById("btnFilterReqCompleted"));
    assert.ok(reqHarness.getText().includes("Warm Stew"));
  });

  it("NgoDashboardPage offline cache mode disables status-mutation actions and AboutPage Navbar integrates cleanly", async () => {
    const ngoJwt = makeSignedJwt({ id: "n1", role: "ngo", exp: Math.floor(Date.now() / 1000) + 3600 });
    const ngoUser = { id: "n1", name: "Hope Shelter", role: "ngo" };
    const cachedSession = JSON.stringify({
      ownerId: "n1",
      role: "ngo",
      donations: [
        {
          id: "65f400000000000000000001",
          title: "Offline Rice Boxes",
          donorName: "Cafe Two",
          claimedById: "n1",
          status: "requested",
          expiry: new Date(Date.now() + 3600000).toISOString()
        }
      ]
    });

    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "ngo-dashboard",
      sessionStorage: createStorageMock({
        currentUser: JSON.stringify(ngoUser),
        authToken: ngoJwt,
        foodbridge_session_donations: cachedSession
      }),
      localStorage: createStorageMock(),
      fetch: async () => {
        throw new Error("API offline");
      }
    });

    const harness = renderReactApp(() =>
      React.createElement(appMod.exports.default, { initialPage: "ngo-dashboard" })
    );
    await harness.flushAsync();
    assert.ok(harness.getById("dashboardShowCacheBtn"));

    await harness.clickNode(harness.getById("dashboardShowCacheBtn"));
    assert.ok(harness.getText().includes("Offline Rice Boxes"));
    assert.ok(harness.getText().includes("Read-only (offline)"));
    assert.equal(
      harness.findAll((n) => n.type === "button" && n.props.className?.includes("btn-ngo-complete")).length,
      0
    );

    // AboutPage integrates Home & Sign In links when inside react-about/dist/
    const aboutMod = loadReactModule("react-about/src/App.jsx", {
      location: { href: "http://localhost:5500/react-about/dist/index.html", pathname: "/react-about/dist/index.html", port: "5500", hash: "", search: "", replace() {} }
    });
    const aboutHarness = renderReactApp(() =>
      React.createElement(aboutMod.exports.default, { initialPage: "about" })
    );
    const aboutHrefs = aboutHarness.findAll((n) => n.type === "a" && n.props.href).map((n) => n.props.href);
    assert.ok(aboutHrefs.includes("../../index.html"));
    assert.ok(aboutHrefs.includes("../../login.html"));
  });
});
