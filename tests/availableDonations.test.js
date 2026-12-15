/**
 * Persistent regression tests for React-migrated AvailableDonationsPage
 * (react-about/src/pages/AvailableDonationsPage.jsx & DonationCard.jsx).
 * Verifies catalog search (including donorName fallback when pickupLocation is redacted),
 * category filtering, expiry sorting, explicit error retry, and read-only offline cache.
 * Run: node --test tests/availableDonations.test.js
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

describe("React Catalog feed & search behavior (AvailableDonationsPage)", () => {
  it("finds a privacy-redacted listing via displayed donorName without exposing pickup details, supports category filters and error retry", async () => {
    const futureSoon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const futureLater = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const ngoUser = JSON.stringify({ id: "n1", name: "Hope NGO", role: "ngo" });
    const jwt = makeSignedJwt({ id: "n1", role: "ngo", exp: Math.floor(Date.now() / 1000) + 3600 });

    let failFetch = false;
    const mod = loadReactModule("react-about/src/pages/AvailableDonationsPage.jsx", {
      rootDataPage: "available-donations",
      sessionStorage: createStorageMock({ currentUser: ngoUser, authToken: jwt }),
      localStorage: createStorageMock(),
      fetch: async () => {
        if (failFetch) {
          throw new Error("network down");
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f000000000000000000002",
              title: "Fresh Apples",
              category: "produce",
              quantity: "10 kg",
              description: "Crisp seasonal apples.",
              donorName: "Orchard Cooperative",
              status: "available",
              expiry: futureSoon
            },
            {
              _id: "65f000000000000000000001",
              title: "Assorted Bakery Loaves",
              category: "bakery",
              quantity: "12 Loaves",
              description: "Fresh morning loaves.",
              donorName: "Green Kitchen",
              status: "available",
              expiry: futureLater
              // pickupLocation & pickupInstructions intentionally redacted
            }
          ]
        };
      }
    });

    const { AuthProvider } = loadReactModule("react-about/src/context/AuthContext.jsx").exports;
    // Use AuthProvider compiled in the same module graph via App.jsx for shared context
    const appMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "available-donations",
      sessionStorage: createStorageMock({ currentUser: ngoUser, authToken: jwt }),
      localStorage: createStorageMock(),
      fetch: async (url) => {
        if (failFetch) throw new Error("network down");
        assert.ok(String(url).endsWith("/donations"));
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f000000000000000000002",
              title: "Fresh Apples",
              category: "produce",
              quantity: "10 kg",
              description: "Crisp seasonal apples.",
              donorName: "Orchard Cooperative",
              status: "available",
              expiry: futureSoon
            },
            {
              _id: "65f000000000000000000001",
              title: "Assorted Bakery Loaves",
              category: "bakery",
              quantity: "12 Loaves",
              description: "Fresh morning loaves.",
              donorName: "Green Kitchen",
              status: "available",
              expiry: futureLater
            }
          ]
        };
      }
    });

    assert.ok(mod.exports.default);
    assert.ok(AuthProvider);

    const App = appMod.exports.default;
    const harness = renderReactApp(() => React.createElement(App, { initialPage: "available-donations" }));
    await harness.flushAsync();

    // Soonest expiry ("Fresh Apples", < 2h) sorts first & triggers urgent banner
    const cards = harness.findAll((n) => n.type === "article" && n.props.className === "donation-card");
    assert.equal(cards.length, 2);
    assert.ok(harness.getText(cards[0]).includes("Fresh Apples"));
    assert.ok(harness.getById("urgentNoticeBanner"));

    const textAll = harness.getText();
    assert.ok(textAll.includes("Green Kitchen"));
    assert.ok(!textAll.includes("undefined"));

    // Searching by displayed donorName matches only Assorted Bakery Loaves
    await harness.changeInput(harness.getById("searchInput"), "Green Kitchen");
    const searchedCards = harness.findAll((n) => n.type === "article" && n.props.className === "donation-card");
    assert.equal(searchedCards.length, 1);
    assert.ok(harness.getText(searchedCards[0]).includes("Assorted Bakery Loaves"));

    // Category filter pill filters independently
    await harness.changeInput(harness.getById("searchInput"), "");
    await harness.clickNode(harness.getById("btnFilterProduce"));
    const produceCards = harness.findAll((n) => n.type === "article" && n.props.className === "donation-card");
    assert.equal(produceCards.length, 1);
    assert.ok(harness.getText(produceCards[0]).includes("Fresh Apples"));

    // Unmatched search shows empty state
    await harness.changeInput(harness.getById("searchInput"), "Nonexistent Donor");
    assert.ok(harness.getText().includes("No Donations Found"));

    // Simulate network failure -> explicit error & opt-in offline cache + Retry recovery
    failFetch = true;
    await harness.clickNode(harness.getById("btnFilterAll"));
    // Trigger retry by reloading offline state via direct failed initial load
    const offlineAppMod = loadReactModule("react-about/src/App.jsx", {
      rootDataPage: "available-donations",
      sessionStorage: appMod.sessionStorage,
      localStorage: appMod.localStorage,
      fetch: async () => {
        if (failFetch) throw new Error("network down");
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              _id: "65f000000000000000000001",
              title: "Assorted Bakery Loaves",
              category: "bakery",
              quantity: "12 Loaves",
              donorName: "Green Kitchen",
              status: "available",
              expiry: futureLater
            }
          ]
        };
      }
    });
    const OfflineApp = offlineAppMod.exports.default;
    const offlineHarness = renderReactApp(() =>
      React.createElement(OfflineApp, { initialPage: "available-donations" })
    );
    await offlineHarness.flushAsync();
    assert.ok(offlineHarness.getById("catalogErrorState"));
    assert.ok(offlineHarness.getText().includes("Live Donations Unavailable"));

    // Opt in to cached offline listings cleanly
    await offlineHarness.clickNode(offlineHarness.getById("catalogViewCacheBtn"));
    assert.ok(offlineHarness.getText().includes("Offline Cache:"));

    // Retry when API recovers restores live mode
    failFetch = false;
    await offlineHarness.clickNode(offlineHarness.getById("catalogBannerRetryBtn"));
    assert.ok(offlineHarness.getText().includes("Assorted Bakery Loaves"));
    assert.ok(!offlineHarness.getText().includes("Offline Cache:"));
  });
});
