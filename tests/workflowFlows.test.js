/**
 * Persistent regression tests for previously uncovered frontend workflows:
 * - js/notifications.js (loading, unread badges, XSS escaping, mark-read, mark-all-read, error banner)
 * - js/my-requests.js (loading, status filtering, Mark Completed, error Retry)
 * - donation-details.html (expired listing disablement & pre-token claim check)
 * - donate-food.html (inline validation & authenticated POST /donations submission)
 *
 * Uses Node's built-in test runner (node:test), assert/strict, and vm with mocked DOM/storage/fetch.
 * Run: node --test tests/workflowFlows.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");
const AUTH_JS = fs.readFileSync(path.join(REPO_ROOT, "js", "auth.js"), "utf8");
const NOTIFICATIONS_JS = fs.readFileSync(path.join(REPO_ROOT, "js", "notifications.js"), "utf8");
const MY_REQUESTS_JS = fs.readFileSync(path.join(REPO_ROOT, "js", "my-requests.js"), "utf8");
const DETAILS_HTML = fs.readFileSync(path.join(REPO_ROOT, "donation-details.html"), "utf8");
const DONATE_HTML = fs.readFileSync(path.join(REPO_ROOT, "donate-food.html"), "utf8");

function makeJwt(id, role) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ id, role, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
}

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); }
  };
}

function makeRichElement(id) {
  const listeners = {};
  const attrs = {};
  const classes = new Set();
  let _innerHTML = "";
  const el = {
    id,
    value: "",
    textContent: "",
    checked: false,
    disabled: false,
    src: "",
    style: {},
    dataset: {},
    children: [],
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    get className() { return [...classes].join(" "); },
    set className(val) {
      classes.clear();
      String(val).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    },
    get innerHTML() { return _innerHTML; },
    set innerHTML(val) {
      _innerHTML = String(val);
      this.children = [];
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    click() { (listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} })); },
    async dispatch(evt, eventObj = {}) {
      const results = (listeners[evt] || []).map((fn) => fn({ preventDefault() {}, stopPropagation() {}, target: el, ...eventObj }));
      await Promise.all(results);
    },
    querySelector(sel) {
      if (sel === ".btn-notif-read" && _innerHTML.includes("btn-notif-read")) {
        if (!el._markReadBtn) el._markReadBtn = makeRichElement("btn-notif-read");
        return el._markReadBtn;
      }
      if (sel === ".btn-mark-complete" && _innerHTML.includes("btn-mark-complete")) {
        if (!el._completeBtn) el._completeBtn = makeRichElement("btn-mark-complete");
        return el._completeBtn;
      }
      if (sel === ".btn-cancel-request" && _innerHTML.includes("btn-cancel-request")) {
        if (!el._cancelBtn) el._cancelBtn = makeRichElement("btn-cancel-request");
        return el._cancelBtn;
      }
      if (sel === ".btn-view-details" && _innerHTML.includes("btn-view-details")) {
        if (!el._detailsBtn) el._detailsBtn = makeRichElement("btn-view-details");
        return el._detailsBtn;
      }
      return null;
    },
    focus() {},
    reset() { el.value = ""; }
  };
  return el;
}

describe("Frontend Workflow & UI Regression Coverage", () => {
  it("js/notifications.js renders XSS-safe notifications, updates unread badges, marks read, and surfaces errors", async () => {
    const token = makeJwt("d1", "donor");
    const els = {
      notificationsFeed: makeRichElement("notificationsFeed"),
      notificationsUnreadCount: makeRichElement("notificationsUnreadCount"),
      markAllReadBtn: makeRichElement("markAllReadBtn"),
      refreshNotificationsBtn: makeRichElement("refreshNotificationsBtn"),
      ngoNotificationsUnreadDot: makeRichElement("ngoNotificationsUnreadDot"),
      notificationsErrorBanner: makeRichElement("notificationsErrorBanner"),
      notificationsErrorText: makeRichElement("notificationsErrorText"),
      ngoNotificationsBellBtn: makeRichElement("ngoNotificationsBellBtn")
    };

    const requests = [];
    let failMode = false;
    let markedAll = false;
    let markedOne = false;

    const sandbox = {
      window: {},
      global: {},
      sessionStorage: createStorageMock({
        currentUser: JSON.stringify({ id: "d1", role: "donor", name: "Donor" }),
        authToken: token
      }),
      localStorage: createStorageMock(),
      document: {
        readyState: "loading",
        getElementById(id) { return els[id] || null; },
        createElement() { return makeRichElement("card"); },
        addEventListener() {}
      },
      fetch: async (url, opts = {}) => {
        requests.push({ url: String(url), method: opts.method || "GET", headers: opts.headers || {} });
        if (failMode) throw new Error("Network down");
        if (String(url).endsWith("/notifications/unread-count")) {
          return { ok: true, status: 200, json: async () => ({ unreadCount: markedAll || markedOne ? 0 : 1 }) };
        }
        if (String(url).endsWith("/notifications/read-all")) {
          markedAll = true;
          return { ok: true, status: 200, json: async () => ({ modifiedCount: 1 }) };
        }
        if (String(url).endsWith("/read")) {
          markedOne = true;
          return { ok: true, status: 200, json: async () => ({ message: "ok" }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f200000000000000000001",
              relatedDonation: "65f100000000000000000010",
              type: "donation_claimed",
              message: '<script>alert("xss")</script>Hope NGO claimed your item',
              read: markedAll || markedOne,
              createdAt: new Date().toISOString()
            }
          ]
        };
      },
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      Date, Object, Array, String, Number, Boolean, JSON, Promise, encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(AUTH_JS, sandbox);
    vm.runInNewContext(NOTIFICATIONS_JS, sandbox);
    sandbox.window.initNotifications();
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(els.notificationsUnreadCount.textContent, 1);
    assert.equal(els.markAllReadBtn.style.display, "inline-flex");
    assert.equal(els.ngoNotificationsUnreadDot.style.display, "block");
    assert.equal(els.notificationsFeed.children.length, 1);
    const card = els.notificationsFeed.children[0];
    assert.ok(!card.innerHTML.includes("<script>"));
    assert.ok(card.innerHTML.includes("&lt;script&gt;"));
    assert.ok(card.innerHTML.includes("donation-details.html?id=65f100000000000000000010"));

    // Mark single notification read
    const markReadBtn = card.querySelector(".btn-notif-read");
    assert.ok(markReadBtn);
    markReadBtn.click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(els.notificationsUnreadCount.textContent, 0);
    assert.ok(requests.some((r) => r.method === "PATCH" && r.url.endsWith("/notifications/65f200000000000000000001/read")));

    // Error state displays banner cleanly
    failMode = true;
    await sandbox.window.loadNotifications();
    assert.equal(els.notificationsErrorBanner.style.display, "flex");
    assert.ok(els.notificationsFeed.innerHTML.includes("Notifications Unavailable"));
  });

  it("js/my-requests.js filters statuses, marks requests completed, and retries after error", async () => {
    const els = {
      myRequestsFeed: makeRichElement("myRequestsFeed"),
      requestsFeedbackBanner: makeRichElement("requestsFeedbackBanner"),
      requestsFeedbackText: makeRichElement("requestsFeedbackText"),
      btnFilterReqAll: makeRichElement("btnFilterReqAll"),
      btnFilterReqRequested: makeRichElement("btnFilterReqRequested"),
      btnFilterReqCompleted: makeRichElement("btnFilterReqCompleted"),
      btnFilterReqCancelled: makeRichElement("btnFilterReqCancelled"),
      logoutBtn: makeRichElement("logoutBtn"),
      myRequestsRetryBtn: makeRichElement("myRequestsRetryBtn")
    };

    let mode = "error";
    let updatedArgs = null;
    const reqList = [
      { id: "65f100000000000000000201", title: "Active Claim", status: "requested", quantity: "5 Boxes", donorName: "Chef A" },
      { id: "65f100000000000000000202", title: "Done Claim", status: "completed", quantity: "8 Boxes", donorName: "Chef B" }
    ];

    const sandbox = {
      window: { location: { href: "", replace() {} } },
      global: {},
      document: {
        readyState: "loading",
        getElementById(id) { return els[id] || null; },
        createElement() { return makeRichElement("card"); },
        addEventListener() {}
      },
      requireAuthSession: () => ({ user: { id: "ngo-1", role: "ngo" }, token: makeJwt("ngo-1", "ngo") }),
      fetchMyRequests: async () => {
        if (mode === "error") return { ok: false, status: 503, message: "Server offline", donations: [] };
        return { ok: true, status: 200, donations: reqList };
      },
      updateDonationStatusById: async (id, st) => {
        updatedArgs = { id, st };
        reqList[0].status = "completed";
        return { ok: true, status: 200, message: "Completed!" };
      },
      Date, Object, Array, String, Number, Boolean, Promise, encodeURIComponent,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(MY_REQUESTS_JS, sandbox);
    sandbox.window.initMyRequests();
    await new Promise((r) => setTimeout(r, 20));

    assert.ok(els.myRequestsFeed.innerHTML.includes("Could Not Load Requests"));
    assert.ok(els.myRequestsFeed.innerHTML.includes('id="myRequestsRetryBtn"'));

    // Retry succeeds -> renders both requests
    mode = "ok";
    els.myRequestsRetryBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(els.myRequestsFeed.children.length, 2);

    // Filter Requested -> shows 1 item with Mark Completed button
    els.btnFilterReqRequested.click();
    assert.equal(els.myRequestsFeed.children.length, 1);
    const reqCard = els.myRequestsFeed.children[0];
    assert.ok(reqCard.innerHTML.includes("Active Claim"));
    const completeBtn = reqCard.querySelector(".btn-mark-complete");
    assert.ok(completeBtn);

    completeBtn.click();
    await new Promise((r) => setTimeout(r, 25));
    assert.deepEqual(updatedArgs, { id: "65f100000000000000000201", st: "completed" });
    assert.equal(els.myRequestsFeed.children.length, 0); // No longer in Requested filter
  });

  it("donation-details.html disables claiming for expired items and rejects claim if token expired", async () => {
    const detailsScript = [...DETAILS_HTML.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])[1];
    const itemId = "65f100000000000000000301";
    const pastIso = new Date(Date.now() - 3600000).toISOString();
    const els = {
      dynamicDetailsWrapper: makeRichElement("dynamicDetailsWrapper"),
      detailsFeedbackBanner: makeRichElement("detailsFeedbackBanner"),
      detailsFeedbackText: makeRichElement("detailsFeedbackText")
    };

    let claimCalled = 0;
    let activeToken = makeJwt("ngo-1", "ngo");
    let domReady = null;
    const sandbox = {
      window: { location: { search: `?id=${itemId}`, href: "" } },
      document: {
        referrer: "",
        getElementById(id) { return els[id] || null; },
        addEventListener(evt, fn) { if (evt === "DOMContentLoaded") domReady = fn; }
      },
      URLSearchParams, URL, Date, Object, Array, String, Number, Boolean, Promise, encodeURIComponent,
      console: { log() {}, warn() {}, error() {} },
      getCurrentUser: () => ({ id: "ngo-1", role: "ngo" }),
      getAuthToken: () => activeToken,
      fetchLiveDonationById: async () => ({
        ok: true,
        status: 200,
        donation: {
          id: itemId,
          _id: itemId,
          title: "Expired Bread",
          category: "bakery",
          quantity: "6 Boxes",
          status: "available",
          expiry: pastIso,
          donorName: "Bakery"
        }
      }),
      claimDonationById: async () => { claimCalled += 1; return { ok: true }; }
    };

    vm.runInNewContext(detailsScript, sandbox);
    domReady();
    await new Promise((r) => setTimeout(r, 20));

    assert.ok(els.dynamicDetailsWrapper.innerHTML.includes("Expired — Cannot Claim"));
    assert.equal(els.detailsFeedbackBanner.style.display, "flex");
    assert.ok(els.detailsFeedbackText.textContent.includes("expired"));

    // Reset expiry to future, expire token, and verify handleConfirmRequest checks getAuthToken()
    sandbox.window.currentRenderedDonationExpired = false;
    activeToken = null;
    await sandbox.window.handleConfirmRequest();
    assert.equal(claimCalled, 0);
    assert.ok(els.detailsFeedbackText.textContent.includes("expired or is invalid"));
  });

  it("donate-food.html enforces required validation before POST /donations and submits clean payload", async () => {
    const donateScript = [...DONATE_HTML.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])[1];
    assert.ok(donateScript, "donate-food.html must contain form controller script");

    const futureDateObj = new Date(Date.now() + 24 * 3600000);
    const pad2 = (n) => String(n).padStart(2, "0");
    const futureDatetime = `${futureDateObj.getFullYear()}-${pad2(futureDateObj.getMonth() + 1)}-${pad2(futureDateObj.getDate())}T${pad2(futureDateObj.getHours())}:${pad2(futureDateObj.getMinutes())}`;
    const els = {
      donateFoodForm: makeRichElement("donateFoodForm"),
      formErrorBanner: makeRichElement("formErrorBanner"),
      formErrorText: makeRichElement("formErrorText"),
      photoUploader: makeRichElement("photoUploader"),
      uploadPreview: makeRichElement("uploadPreview"),
      uploadIconBox: makeRichElement("uploadIconBox"),
      uploadText: makeRichElement("uploadText"),
      uploadOverlay: makeRichElement("uploadOverlay"),
      foodDescription: makeRichElement("foodDescription"),
      charCounter: makeRichElement("charCounter"),
      resetFormBtn: makeRichElement("resetFormBtn"),
      foodTitle: makeRichElement("foodTitle"),
      foodQuantity: makeRichElement("foodQuantity"),
      foodExpiry: makeRichElement("foodExpiry"),
      foodLocation: makeRichElement("foodLocation"),
      foodInstructions: makeRichElement("foodInstructions"),
      postDonationSubmitBtn: makeRichElement("postDonationSubmitBtn"),
      "error-foodTitle": makeRichElement("error-foodTitle"),
      "error-foodCategory": makeRichElement("error-foodCategory"),
      "error-foodQuantity": makeRichElement("error-foodQuantity"),
      "error-foodExpiry": makeRichElement("error-foodExpiry"),
      "error-foodDescription": makeRichElement("error-foodDescription"),
      "error-foodLocation": makeRichElement("error-foodLocation"),
      "error-foodInstructions": makeRichElement("error-foodInstructions")
    };

    const radioChecked = { value: "bakery", addEventListener() {} };
    let selectedCategory = null;
    let domReady = null;
    const fetchCalls = [];
    const upserted = [];
    const donorJwt = makeJwt("donor-1", "donor");

    const sandbox = {
      window: {
        location: { href: "" },
        scrollTo() {}
      },
      document: {
        getElementById(id) { return els[id] || null; },
        querySelector(sel) {
          if (sel === 'input[name="foodCategory"]:checked') return selectedCategory;
          return null;
        },
        querySelectorAll(sel) {
          if (sel === ".form-field__error") {
            return [
              els["error-foodTitle"],
              els["error-foodCategory"],
              els["error-foodQuantity"],
              els["error-foodExpiry"],
              els["error-foodDescription"],
              els["error-foodLocation"],
              els["error-foodInstructions"]
            ];
          }
          return [radioChecked];
        },
        addEventListener(evt, fn) { if (evt === "DOMContentLoaded") domReady = fn; }
      },
      getCurrentUser: () => ({ id: "donor-1", role: "donor", name: "Test Bakery" }),
      getAuthToken: () => donorJwt,
      API_BASE_URL: "http://localhost:5000/api",
      upsertCachedDonation: (doc) => upserted.push(doc),
      alert() {},
      fetch: async (url, opts) => {
        fetchCalls.push({ url: String(url), opts });
        return {
          ok: true,
          status: 201,
          json: async () => ({
            _id: "65f100000000000000000401",
            title: "Fresh Loaves",
            donor: "donor-1",
            donorName: "Test Bakery",
            status: "available"
          })
        };
      },
      Date, Array, Object, String, Boolean, Promise, console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(donateScript, sandbox);
    domReady();

    // 1. Blank form & invalid expiry string fail validation with 0 network calls
    await els.donateFoodForm.dispatch("submit");
    assert.equal(fetchCalls.length, 0);
    assert.equal(els.formErrorBanner.style.display, "flex");

    els.foodTitle.value = "Fresh Loaves";
    selectedCategory = radioChecked;
    els.foodQuantity.value = "10 Boxes";
    els.foodExpiry.value = "not-a-valid-date";
    els.foodDescription.value = "Warm bakery bread.";
    els.foodLocation.value = "12 Market Lane";
    els.foodInstructions.value = "Ask at reception";
    await els.donateFoodForm.dispatch("submit");
    assert.equal(fetchCalls.length, 0);
    assert.ok(els["error-foodExpiry"].textContent.includes("valid expiry"));

    // 2. Valid future fields post cleanly without client donor/status and redirect
    els.foodExpiry.value = futureDatetime;

    await els.donateFoodForm.dispatch("submit");
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, "http://localhost:5000/api/donations");
    assert.equal(fetchCalls[0].opts.headers.Authorization, `Bearer ${donorJwt}`);
    const sentBody = JSON.parse(fetchCalls[0].opts.body);
    assert.equal("donor" in sentBody, false);
    assert.equal("status" in sentBody, false);
    assert.equal(upserted.length, 1);
    assert.equal(sandbox.window.location.href, "donor-dashboard.html");
  });

  it("js/login.js and js/register.js validate inputs, submit credentials, and enforce safe 200/201 responses", async () => {
    const loginSource = fs.readFileSync(path.join(REPO_ROOT, "js", "login.js"), "utf8");
    const registerSource = fs.readFileSync(path.join(REPO_ROOT, "js", "register.js"), "utf8");
    const loginToken = makeJwt("d1", "donor");

    // 1. login.js submit preserves password characters and persists normalized session
    const loginEls = {
      donorTab: makeRichElement("donorTab"),
      ngoTab: makeRichElement("ngoTab"),
      tabIndicator: makeRichElement("tabIndicator"),
      loginForm: makeRichElement("loginForm"),
      loginEmail: makeRichElement("loginEmail"),
      loginPassword: makeRichElement("loginPassword"),
      loginSubmitBtn: makeRichElement("loginSubmitBtn"),
      loginFormContainer: makeRichElement("loginFormContainer"),
      successCardContainer: makeRichElement("successCardContainer"),
      successWelcomeMsg: makeRichElement("successWelcomeMsg"),
      successUserEmail: makeRichElement("successUserEmail"),
      successUserRole: makeRichElement("successUserRole"),
      successLogoutBtn: makeRichElement("successLogoutBtn"),
      loginErrorBanner: makeRichElement("loginErrorBanner"),
      errorMessageText: makeRichElement("errorMessageText")
    };
    loginEls.loginEmail.checkValidity = () => loginEls.loginEmail.value.includes("@");
    const loginRedirects = [];
    const loginSession = createStorageMock();
    const loginCalls = [];

    const loginCtx = {
      window: { location: { replace(u) { loginRedirects.push(u); } } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return loginEls[id] || null; },
        addEventListener() {}
      },
      sessionStorage: loginSession,
      localStorage: createStorageMock(),
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      fetch: async (url, opts) => {
        loginCalls.push({ url: String(url), body: JSON.parse(opts.body) });
        return {
          ok: true,
          status: 200,
          json: async () => ({
            token: loginToken,
            user: { _id: "d1", name: "Oak Diner", email: "oak@example.com", role: "donor" }
          })
        };
      },
      Date, Object, Array, String, Number, Boolean, JSON, Promise,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(AUTH_JS, loginCtx);
    vm.runInNewContext(loginSource, loginCtx);

    loginEls.loginEmail.value = "  oak@example.com ";
    loginEls.loginPassword.value = "  passWithSpace ";
    await loginEls.loginForm.dispatch("submit");

    assert.equal(loginCalls.length, 1);
    assert.equal(loginCalls[0].body.email, "oak@example.com");
    assert.equal(loginCalls[0].body.password, "  passWithSpace ");
    assert.equal(loginSession.getItem("authToken"), loginToken);
    assert.equal(loginRedirects[0], "donor-dashboard.html");

    // 2. register.js submit enforces donor/ngo role and displays success state
    const regEls = {
      donorTab: makeRichElement("donorTab"),
      ngoTab: makeRichElement("ngoTab"),
      tabIndicator: makeRichElement("tabIndicator"),
      registerFormContainer: makeRichElement("registerFormContainer"),
      registerForm: makeRichElement("registerForm"),
      registerName: makeRichElement("registerName"),
      registerEmail: makeRichElement("registerEmail"),
      registerPassword: makeRichElement("registerPassword"),
      registerPhone: makeRichElement("registerPhone"),
      registerAddress: makeRichElement("registerAddress"),
      registerSubmitBtn: makeRichElement("registerSubmitBtn"),
      registerErrorBanner: makeRichElement("registerErrorBanner"),
      errorMessageText: makeRichElement("errorMessageText"),
      successCardContainer: makeRichElement("successCardContainer"),
      successWelcomeMsg: makeRichElement("successWelcomeMsg"),
      successUserEmail: makeRichElement("successUserEmail"),
      successUserRole: makeRichElement("successUserRole")
    };
    regEls.registerEmail.checkValidity = () => regEls.registerEmail.value.includes("@");
    const regCalls = [];

    const regCtx = {
      window: { location: { replace() {} } },
      global: {},
      document: {
        readyState: "complete",
        getElementById(id) { return regEls[id] || null; },
        addEventListener() {}
      },
      sessionStorage: createStorageMock(),
      localStorage: createStorageMock(),
      atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
      fetch: async (url, opts) => {
        regCalls.push({ url: String(url), body: JSON.parse(opts.body) });
        return {
          ok: true,
          status: 201,
          json: async () => ({
            user: { _id: "n2", name: "Care NGO", email: "care@example.com", role: "ngo" }
          })
        };
      },
      Date, Object, Array, String, Number, Boolean, JSON, Promise,
      console: { log() {}, warn() {}, error() {} }
    };

    vm.runInNewContext(AUTH_JS, regCtx);
    vm.runInNewContext(registerSource, regCtx);
    regEls.ngoTab.click();
    regEls.registerName.value = "Care NGO";
    regEls.registerEmail.value = "care@example.com";
    regEls.registerPassword.value = "Secret123";
    await regEls.registerForm.dispatch("submit");

    assert.equal(regCalls.length, 1);
    assert.equal(regCalls[0].body.role, "ngo");
    assert.ok(regEls.successCardContainer.classList.contains("visible"));
    assert.equal(regEls.successUserEmail.textContent, "care@example.com");
  });
});
