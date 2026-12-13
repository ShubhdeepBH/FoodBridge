/**
 * Persistent regression tests for the shared frontend donation helper (js/donations.js).
 * Uses Node's built-in test runner (node:test), assert, and vm with mocked fetch/storage.
 * Run: node --test tests/donations.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const DONATIONS_JS_PATH = path.resolve(__dirname, "..", "js", "donations.js");
const DONATIONS_JS_SOURCE = fs.readFileSync(DONATIONS_JS_PATH, "utf8");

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

function loadDonationsHelper({ localStorageInitial = {}, sessionStorageInitial = {}, fetchImpl } = {}) {
  const localStorage = createStorageMock(localStorageInitial);
  const sessionStorage = createStorageMock(sessionStorageInitial);
  const fetchCalls = [];

  const defaultFetch = async (url, options) => {
    fetchCalls.push({ url, options });
    throw new Error("Unexpected unmocked fetch call");
  };

  const sandbox = {
    window: {},
    global: {},
    localStorage,
    sessionStorage,
    API_BASE_URL: "http://localhost:5000/api",
    fetch: async (url, options) => {
      fetchCalls.push({ url, options });
      if (fetchImpl) {
        return fetchImpl(url, options);
      }
      return defaultFetch(url, options);
    },
    console: {
      log() {},
      warn() {},
      error() {}
    },
    encodeURIComponent,
    URL,
    Date,
    Array,
    Object,
    String,
    Boolean,
    Promise
  };

  vm.runInNewContext(DONATIONS_JS_SOURCE, sandbox);

  return {
    api: sandbox.window,
    localStorage,
    sessionStorage,
    fetchCalls
  };
}

describe("Shared frontend donation helper (js/donations.js)", () => {
  it("normalizes MongoDB and legacy records without fabricating missing donor or NGO IDs", () => {
    const { api } = loadDonationsHelper();

    const populated = api.normalizeDonation({
      _id: "657f1f77bcf86cd799439011",
      title: "Bread Boxes",
      donor: { _id: "657f1f77bcf86cd799439001", name: "Raj Hotel" },
      claimedBy: { _id: "657f1f77bcf86cd799439002", name: "Hope NGO" },
      donorName: "Raj Hotel",
      status: "requested"
    });
    assert.equal(populated.id, "657f1f77bcf86cd799439011");
    assert.equal(populated._id, "657f1f77bcf86cd799439011");
    assert.equal(populated.donorId, "657f1f77bcf86cd799439001");
    assert.equal(populated.claimedById, "657f1f77bcf86cd799439002");

    const stringDonor = api.normalizeDonation({
      _id: "657f1f77bcf86cd799439012",
      donor: "657f1f77bcf86cd799439003",
      status: "available"
    });
    assert.equal(stringDonor.donorId, "657f1f77bcf86cd799439003");
    assert.equal("claimedById" in stringDonor, false);

    const missingDonor = api.normalizeDonation({ _id: "657f1f77bcf86cd799439013", title: "No Donor" });
    assert.equal("donorId" in missingDonor, false);
  });

  it("reads and upserts opt-in cache without seeding legacy demo data", () => {
    const { api, localStorage } = loadDonationsHelper();

    const empty = api.getCachedDonationsOnly();
    assert.equal(empty.hasCache, false);
    assert.equal(JSON.stringify(empty.donations), "[]");
    assert.equal(localStorage.getItem("foodbridge_donations"), null);

    // Invalid JSON or non-array cache does not seed demo data
    const badJson = loadDonationsHelper({ localStorageInitial: { foodbridge_donations: "{bad" } });
    assert.equal(badJson.api.getCachedDonationsOnly().hasCache, false);

    // Upsert stores only the passed item and deduplicates updates
    const id = "657f1f77bcf86cd799439021";
    api.upsertCachedDonation({ id, _id: id, title: "Initial Batch", status: "available" });
    api.upsertCachedDonation({ id, _id: id, title: "Updated Batch", status: "requested" });

    const cached = api.getCachedDonationsOnly();
    assert.equal(cached.hasCache, true);
    assert.equal(cached.donations.length, 1);
    assert.equal(cached.donations[0].title, "Updated Batch");
  });

  it("does not silently seed sample data on empty, malformed, or non-array storage while preserving valid cache", () => {
    const emptyEnv = loadDonationsHelper();
    assert.equal(JSON.stringify(emptyEnv.api.getDonations()), "[]");
    assert.equal(emptyEnv.localStorage.getItem("foodbridge_donations"), null);

    // Adding a user donation on empty storage stores only that item (no SEED_DONATIONS mixed in)
    emptyEnv.api.addDonation({ id: "user-don-1", title: "Donor Fresh Batch", status: "available" });
    const afterAdd = emptyEnv.api.getDonations();
    assert.equal(afterAdd.length, 1);
    assert.equal(afterAdd[0].id, "user-don-1");

    // Malformed JSON and non-array JSON return [] without writing SEED_DONATIONS
    const badJsonEnv = loadDonationsHelper({ localStorageInitial: { foodbridge_donations: "{broken-json" } });
    assert.equal(JSON.stringify(badJsonEnv.api.getDonations()), "[]");
    assert.equal(badJsonEnv.localStorage.getItem("foodbridge_donations"), "{broken-json");

    const nonArrayEnv = loadDonationsHelper({ localStorageInitial: { foodbridge_donations: '{"wrong":true}' } });
    assert.equal(JSON.stringify(nonArrayEnv.api.getDonations()), "[]");
    assert.equal(nonArrayEnv.localStorage.getItem("foodbridge_donations"), '{"wrong":true}');

    // Explicit empty array [] remains []
    const storedEmptyEnv = loadDonationsHelper({ localStorageInitial: { foodbridge_donations: "[]" } });
    assert.equal(JSON.stringify(storedEmptyEnv.api.getDonations()), "[]");
  });

  it("exposes explicit opt-in demo seeding without affecting default live or cached behavior", () => {
    const emptyEnv = loadDonationsHelper();
    const demoOnly = emptyEnv.api.getDonations({ allowDemoSeed: true });
    assert.equal(demoOnly.length, 4);
    assert.equal(demoOnly[0].id, "don-001");
    assert.equal(emptyEnv.localStorage.getItem("foodbridge_donations"), null);

    const clonedSeeds = emptyEnv.api.getDemoSeedDonations();
    assert.equal(clonedSeeds.length, 4);
    assert.equal(emptyEnv.localStorage.getItem("foodbridge_donations"), null);

    const persisted = emptyEnv.api.seedDemoDonations();
    assert.equal(persisted.length, 4);
    assert.equal(JSON.parse(emptyEnv.localStorage.getItem("foodbridge_donations")).length, 4);

    // Valid existing cache is preserved even if allowDemoSeed is passed
    const cachedUserEnv = loadDonationsHelper({
      localStorageInitial: {
        foodbridge_donations: JSON.stringify([{ id: "custom-cache-1", title: "Saved Offline Meal", status: "available" }])
      }
    });
    const preserved = cachedUserEnv.api.getDonations({ allowDemoSeed: true });
    assert.equal(preserved.length, 1);
    assert.equal(preserved[0].id, "custom-cache-1");
  });

  it("fetchLiveDonations handles live 200 non-empty, 200 empty [], and error responses with explicit cache state", async () => {
    const id = "657f1f77bcf86cd799439031";
    let mode = "live";
    const { api, localStorage, fetchCalls } = loadDonationsHelper({
      fetchImpl: async () => {
        if (mode === "live") {
          return {
            ok: true,
            status: 200,
            json: async () => [{ _id: id, title: "Fresh Rice", status: "available", donor: "657f1f77bcf86cd799439001" }]
          };
        }
        if (mode === "empty") {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (mode === "http503") {
          return { ok: false, status: 503, json: async () => ({ status: "degraded" }) };
        }
        if (mode === "badjson") {
          return { ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token"); } };
        }
        if (mode === "nonarray") {
          return { ok: true, status: 200, json: async () => ({ message: "not an array" }) };
        }
        throw new Error("ECONNREFUSED");
      }
    });

    // Failure with empty storage returns ok=false, hasCache=false, and leaves localStorage unseeded
    mode = "network";
    const failNoCache = await api.fetchLiveDonations();
    assert.equal(failNoCache.ok, false);
    assert.equal(failNoCache.status, 0);
    assert.equal(failNoCache.hasCache, false);
    assert.equal(JSON.stringify(failNoCache.cachedDonations), "[]");
    assert.equal(localStorage.getItem("foodbridge_donations"), null);
    assert.equal(JSON.stringify(await api.fetchDonations()), "[]");
    assert.equal(localStorage.getItem("foodbridge_donations"), null);

    // Failure with malformed cache returns ok=false, hasCache=false, and never substitutes SEED_DONATIONS
    const badCacheFailEnv = loadDonationsHelper({
      localStorageInitial: { foodbridge_donations: "{corrupted" },
      fetchImpl: async () => { throw new Error("ECONNREFUSED"); }
    });
    const failBadCache = await badCacheFailEnv.api.fetchLiveDonations();
    assert.equal(failBadCache.ok, false);
    assert.equal(failBadCache.hasCache, false);
    assert.equal(JSON.stringify(failBadCache.cachedDonations), "[]");
    assert.equal(JSON.stringify(await badCacheFailEnv.api.fetchDonations()), "[]");
    assert.equal(badCacheFailEnv.localStorage.getItem("foodbridge_donations"), "{corrupted");

    // Live 200 non-empty populates cache
    mode = "live";
    const liveRes = await api.fetchLiveDonations();
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.source, "live");
    assert.equal(liveRes.donations.length, 1);
    assert.equal(liveRes.donations[0].id, id);
    assert.equal(fetchCalls[2].url, "http://localhost:5000/api/donations");

    // HTTP 503 / invalid JSON / non-array preserve explicit failure and expose opt-in cachedDonations
    for (const errMode of ["http503", "badjson", "nonarray"]) {
      mode = errMode;
      const errRes = await api.fetchLiveDonations();
      assert.equal(errRes.ok, false);
      assert.equal(errRes.source, "error");
      assert.equal(errRes.hasCache, true);
      assert.equal(errRes.cachedDonations.length, 1);
    }

    // Legacy fetchDonations returns prior cache on error without seeding demo items
    const legacyFallback = await api.fetchDonations();
    assert.equal(legacyFallback.length, 1);

    // Valid empty array [] caches empty array without mixing seed records
    mode = "empty";
    const emptyRes = await api.fetchLiveDonations();
    assert.equal(emptyRes.ok, true);
    assert.equal(emptyRes.donations.length, 0);
    assert.equal(localStorage.getItem("foodbridge_donations"), "[]");
  });

  it("fetchLiveDonationById fetches live ObjectIds first, respects 404, and guards invalid/legacy IDs", async () => {
    const id = "657f1f77bcf86cd799439041";
    let mode = "live";
    const { api, fetchCalls } = loadDonationsHelper({
      localStorageInitial: {
        foodbridge_donations: JSON.stringify([{ id, _id: id, title: "Stale Cached Soup", status: "available" }])
      },
      fetchImpl: async () => {
        if (mode === "live") {
          return {
            ok: true,
            status: 200,
            json: async () => ({ _id: id, title: "Fresh Server Soup", status: "requested", donor: "657f1f77bcf86cd799439001" })
          };
        }
        if (mode === "404") {
          return { ok: false, status: 404, json: async () => ({ message: "Donation not found" }) };
        }
        return { ok: false, status: 500, json: async () => ({ message: "Server error" }) };
      }
    });

    // Legacy ID skips network and returns invalid_id metadata
    const legacy = await api.fetchLiveDonationById("don-001");
    assert.equal(legacy.ok, false);
    assert.equal(legacy.source, "invalid_id");
    assert.equal(fetchCalls.length, 0);

    // Valid ObjectId fetches live server data even when stale cache exists
    const live = await api.fetchLiveDonationById(id);
    assert.equal(live.ok, true);
    assert.equal(live.donation.title, "Fresh Server Soup");
    assert.equal(fetchCalls[0].url, `http://localhost:5000/api/donations/${id}`);

    // 500 error reports failure and preserves opt-in cached copy
    mode = "500";
    const errWithCache = await api.fetchLiveDonationById(id);
    assert.equal(errWithCache.ok, false);
    assert.equal(errWithCache.status, 500);
    assert.equal(errWithCache.hasCache, true);
    assert.equal(errWithCache.cachedDonation.title, "Fresh Server Soup");

    // 404 suppresses stale cache AND evicts deleted listing so subsequent outage does not resurrect it
    mode = "404";
    const notFound = await api.fetchLiveDonationById(id);
    assert.equal(notFound.ok, false);
    assert.equal(notFound.status, 404);
    assert.equal(notFound.source, "not_found");
    assert.equal(notFound.hasCache, false);

    mode = "500";
    const errAfterDelete = await api.fetchLiveDonationById(id);
    assert.equal(errAfterDelete.ok, false);
    assert.equal(errAfterDelete.hasCache, false);
    assert.equal(errAfterDelete.cachedDonation, null);

    // fetchDonationById returns null on non-OK live responses
    assert.equal(await api.fetchDonationById(id), null);
  });

  it("claimDonationById validates ObjectId/JWT, sends Bearer auth, and updates cache on success", async () => {
    const id = "657f1f77bcf86cd799439051";

    const noTokenEnv = loadDonationsHelper();
    const invalidId = await noTokenEnv.api.claimDonationById("don-001");
    assert.equal(invalidId.ok, false);
    assert.equal(invalidId.status, 400);
    assert.equal(noTokenEnv.fetchCalls.length, 0);

    const missingJwt = await noTokenEnv.api.claimDonationById(id);
    assert.equal(missingJwt.ok, false);
    assert.equal(missingJwt.status, 401);
    assert.equal(noTokenEnv.fetchCalls.length, 0);

    let mode = "ok";
    const authedEnv = loadDonationsHelper({
      sessionStorageInitial: { authToken: "  ngo.jwt.token  " },
      fetchImpl: async () => {
        if (mode === "conflict") {
          return { ok: false, status: 409, json: async () => ({ message: "Already claimed" }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            message: "Donation claimed successfully",
            donation: { _id: id, title: "Claimed Item", status: "requested", claimedBy: "657f1f77bcf86cd799439002" }
          })
        };
      }
    });

    const okRes = await authedEnv.api.claimDonationById(id);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.donation.status, "requested");
    assert.equal(authedEnv.fetchCalls[0].options.method, "POST");
    assert.equal(authedEnv.fetchCalls[0].options.headers.Authorization, "Bearer ngo.jwt.token");
    assert.equal(authedEnv.api.getCachedDonationsOnly().donations[0].status, "requested");

    mode = "conflict";
    const conflictRes = await authedEnv.api.claimDonationById(id);
    assert.equal(conflictRes.ok, false);
    assert.equal(conflictRes.status, 409);
  });

  it("fetchMyRequests and updateDonationStatusById enforce auth/validation and update cache cleanly", async () => {
    const id = "657f1f77bcf86cd799439061";

    const unauthEnv = loadDonationsHelper();
    const reqUnauth = await unauthEnv.api.fetchMyRequests();
    assert.equal(reqUnauth.ok, false);
    assert.equal(reqUnauth.status, 401);

    const badStatus = await unauthEnv.api.updateDonationStatusById(id, "available");
    assert.equal(badStatus.ok, false);
    assert.equal(badStatus.status, 400);
    assert.equal(unauthEnv.fetchCalls.length, 0);

    const statusNoToken = await unauthEnv.api.updateDonationStatusById(id, "completed");
    assert.equal(statusNoToken.ok, false);
    assert.equal(statusNoToken.status, 401);

    const authedEnv = loadDonationsHelper({
      sessionStorageInitial: { authToken: "actor.jwt.token" },
      fetchImpl: async (url) => {
        if (url.endsWith("/donations/my-requests")) {
          return {
            ok: true,
            status: 200,
            json: async () => [{ _id: id, title: "My Claimed Pack", status: "requested", claimedBy: "657f1f77bcf86cd799439002" }]
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            message: "Donation status updated successfully",
            donation: { _id: id, title: "My Claimed Pack", status: "completed" }
          })
        };
      }
    });

    const myReqs = await authedEnv.api.fetchMyRequests();
    assert.equal(myReqs.ok, true);
    assert.equal(myReqs.donations.length, 1);
    assert.equal(authedEnv.fetchCalls[0].options.headers.Authorization, "Bearer actor.jwt.token");

    const updated = await authedEnv.api.updateDonationStatusById(id, "completed");
    assert.equal(updated.ok, true);
    assert.equal(updated.donation.status, "completed");
    assert.equal(authedEnv.fetchCalls[1].options.method, "PATCH");
    assert.equal(authedEnv.fetchCalls[1].options.body, JSON.stringify({ status: "completed" }));
    assert.equal(authedEnv.api.getCachedDonationsOnly().donations[0].status, "completed");
  });

  it("handles storage quota/access errors, malformed 200 mutation payloads, and nested array records safely", async () => {
    const id = "657f1f77bcf86cd799439071";

    // 1. Live 200 fetch succeeds even if localStorage.setItem throws QuotaExceededError
    const restrictedStorage = {
      getItem() { return null; },
      setItem() { throw new Error("QuotaExceededError"); },
      removeItem() {}
    };
    const quotaSandbox = {
      window: {},
      global: {},
      localStorage: restrictedStorage,
      sessionStorage: {
        getItem() { throw new Error("SecurityError"); }
      },
      API_BASE_URL: "http://localhost:5000/api",
      fetch: async () => ({
        ok: true,
        status: 200,
        json: async () => [{ _id: id, title: "Live Despite Quota", status: "available" }]
      }),
      console: { log() {}, warn() {}, error() {} },
      encodeURIComponent,
      URL,
      Date,
      Array,
      Object,
      String,
      Boolean,
      Promise
    };
    vm.runInNewContext(DONATIONS_JS_SOURCE, quotaSandbox);
    const quotaRes = await quotaSandbox.window.fetchLiveDonations();
    assert.equal(quotaRes.ok, true);
    assert.equal(quotaRes.donations.length, 1);
    assert.equal(quotaRes.donations[0].id, id);

    // 2. Rejects malformed/incomplete 200 responses in claimDonationById & updateDonationStatusById
    const malformedOkEnv = loadDonationsHelper({
      sessionStorageInitial: { authToken: "actor.jwt.token" },
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ message: "ok without donation" })
      })
    });
    const badClaim = await malformedOkEnv.api.claimDonationById(id);
    assert.equal(badClaim.ok, false);
    const badUpdate = await malformedOkEnv.api.updateDonationStatusById(id, "completed");
    assert.equal(badUpdate.ok, false);

    // 3. Filters nested array items and blank IDs cleanly
    const arrayPollutionEnv = loadDonationsHelper({
      localStorageInitial: {
        foodbridge_donations: JSON.stringify([[], "str", { _id: id, title: "Valid Item" }])
      }
    });
    assert.equal(arrayPollutionEnv.api.getDonations().length, 1);
    assert.equal(arrayPollutionEnv.api.getCachedDonationsOnly().donations.length, 1);
    assert.equal(arrayPollutionEnv.api.normalizeDonation([]), null);
    assert.equal("id" in arrayPollutionEnv.api.normalizeDonation({ _id: "   ", title: "Blank" }), false);
  });

  it("never exposes private pickup fields or session cache after logout, tab close, or user switch", async () => {
    const authSource = fs.readFileSync(path.resolve(__dirname, "..", "js", "auth.js"), "utf8");
    const encodeSeg = (obj) =>
      Buffer.from(JSON.stringify(obj))
        .toString("base64")
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");
    const makeJwt = (id, role) =>
      `${encodeSeg({ alg: "HS256", typ: "JWT" })}.${encodeSeg({ id, role, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;

    const donorId = "657f1f77bcf86cd799439001";
    const otherUserId = "657f1f77bcf86cd799439099";
    const listingId = "657f1f77bcf86cd799439081";

    const localStorage = createStorageMock();
    let sessionStorage = createStorageMock({
      currentUser: JSON.stringify({ id: donorId, name: "Harbor Kitchen", role: "donor" }),
      authToken: makeJwt(donorId, "donor")
    });

    let apiOnline = true;
    const makeSandbox = () => {
      const sb = {
        window: {},
        global: {},
        localStorage,
        sessionStorage,
        atob: (b64) => Buffer.from(b64, "base64").toString("binary"),
        Buffer,
        console: { log() {}, warn() {}, error() {} },
        encodeURIComponent,
        URL,
        Date,
        Array,
        Object,
        String,
        Number,
        Boolean,
        JSON,
        Promise,
        fetch: async () => {
          if (!apiOnline) {
            throw new Error("ECONNREFUSED");
          }
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                _id: listingId,
                title: "Surplus Bread Boxes",
                category: "bakery",
                quantity: "12 Boxes",
                expiry: new Date(Date.now() + 3600000).toISOString(),
                description: "Fresh loaves ready today.",
                pickupLocation: "42 Private Kitchen Lane",
                pickupInstructions: "Use rear loading dock code 8812",
                status: "requested",
                donor: donorId,
                donorName: "Harbor Kitchen",
                claimedBy: "657f1f77bcf86cd799439002",
                claimedByName: "City Shelter NGO",
                claimedAt: new Date().toISOString()
              }
            ]
          };
        }
      };
      vm.runInNewContext(authSource, sb);
      vm.runInNewContext(DONATIONS_JS_SOURCE, sb);
      return sb;
    };

    // 1. Authenticated donor fetches live donations
    const donorSandbox = makeSandbox();
    const liveRes = await donorSandbox.window.fetchLiveDonations();
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.donations[0].pickupLocation, "42 Private Kitchen Lane");

    // Shared localStorage must persist ONLY public summary fields (zero pickup/claimant/donor ID fields)
    const persistedPublic = JSON.parse(localStorage.getItem("foodbridge_donations"));
    assert.equal(persistedPublic.length, 1);
    assert.equal(persistedPublic[0].title, "Surplus Bread Boxes");
    assert.equal(persistedPublic[0].donorName, "Harbor Kitchen");
    for (const privField of [
      "pickupLocation",
      "pickupInstructions",
      "claimedBy",
      "claimedById",
      "claimedByName",
      "claimedAt",
      "donor",
      "donorId"
    ]) {
      assert.equal(privField in persistedPublic[0], false);
    }

    // 2. While the same donor stays signed in and API goes offline, authorized dashboard ownership
    // metadata remains available via sessionStorage without persisting private pickup fields
    apiOnline = false;
    const sameUserOffline = await donorSandbox.window.fetchLiveDonations();
    assert.equal(sameUserOffline.ok, false);
    assert.equal(sameUserOffline.hasCache, true);
    assert.equal(sameUserOffline.cachedDonations[0].donorId, donorId);
    assert.equal(sameUserOffline.cachedDonations[0].claimedByName, "City Shelter NGO");
    assert.equal("pickupLocation" in sameUserOffline.cachedDonations[0], false);
    assert.equal("pickupInstructions" in sameUserOffline.cachedDonations[0], false);

    // 3. Explicit logoutUser() clears sessionStorage caches AND localStorage public cache
    donorSandbox.window.logoutUser();
    assert.equal(sessionStorage.getItem("foodbridge_session_donations"), null);
    assert.equal(localStorage.getItem("foodbridge_donations"), null);
    const guestAfterLogout = await donorSandbox.window.fetchLiveDonations();
    assert.equal(guestAfterLogout.hasCache, false);

    // 4. Simulate tab closed without logout (new guest opens browser while stale private records exist in localStorage)
    localStorage.setItem(
      "foodbridge_donations",
      JSON.stringify([
        {
          id: listingId,
          _id: listingId,
          title: "Legacy Stale Item",
          status: "available",
          donorName: "Harbor Kitchen",
          donorId,
          pickupLocation: "Secret Gate 7",
          pickupInstructions: "Call security ext 9",
          claimedByName: "Private NGO"
        }
      ])
    );
    sessionStorage = createStorageMock(); // Guest tab: empty sessionStorage
    const guestSandbox = makeSandbox();
    const guestOffline = await guestSandbox.window.fetchLiveDonations();
    assert.equal(guestOffline.hasCache, true);
    assert.equal(guestOffline.cachedDonations[0].title, "Legacy Stale Item");
    assert.equal("pickupLocation" in guestOffline.cachedDonations[0], false);
    assert.equal("pickupInstructions" in guestOffline.cachedDonations[0], false);
    assert.equal("claimedByName" in guestOffline.cachedDonations[0], false);
    assert.equal("donorId" in guestOffline.cachedDonations[0], false);

    // 5. Different user opens app while donor session cache existed in copied storage -> mismatched ownerId is ignored
    const donorSessionBackup = JSON.stringify({
      ownerId: donorId,
      role: "donor",
      donations: [{ id: listingId, title: "Wrong User Cache", donorId, claimedByName: "Secret NGO", status: "requested" }]
    });
    sessionStorage = createStorageMock({
      currentUser: JSON.stringify({ id: otherUserId, name: "Other User", role: "ngo" }),
      authToken: makeJwt(otherUserId, "ngo"),
      foodbridge_session_donations: donorSessionBackup
    });
    const otherUserSandbox = makeSandbox();
    const otherUserCache = otherUserSandbox.window.getCachedDonationsOnly();
    assert.equal(otherUserCache.donations[0].title, "Legacy Stale Item");
    assert.equal("pickupLocation" in otherUserCache.donations[0], false);
    assert.equal("claimedByName" in otherUserCache.donations[0], false);
  });
});
