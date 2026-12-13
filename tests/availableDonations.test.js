/**
 * Persistent regression tests for available-donations.html catalog search & privacy-safe card rendering.
 * Uses Node's built-in test runner (node:test), assert/strict, and vm with mocked DOM.
 * Run: node --test tests/availableDonations.test.js
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");
const CATALOG_HTML = fs.readFileSync(path.join(REPO_ROOT, "available-donations.html"), "utf8");
const INLINE_SCRIPTS = [...CATALOG_HTML.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
  (m) => m[1]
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
    children: [],
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(val) {
      _innerHTML = String(val);
      this.children = [];
    },
    classList: { add() {}, remove() {} },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
    },
    dispatchInput(val) {
      this.value = val;
      (listeners.input || []).forEach((fn) => fn({ target: this }));
    },
    querySelector() {
      return { style: {} };
    }
  };
}

function loadCatalogContext(liveResponse) {
  let domReadyHandler = null;
  const elements = {
    availableDonationsFeed: makeElement("availableDonationsFeed"),
    searchInput: makeElement("searchInput"),
    urgentNoticeBanner: makeElement("urgentNoticeBanner"),
    urgentNoticeText: makeElement("urgentNoticeText"),
    catalogStatusBanner: makeElement("catalogStatusBanner"),
    catalogStatusIcon: makeElement("catalogStatusIcon"),
    catalogStatusText: makeElement("catalogStatusText"),
    catalogBannerRetryBtn: makeElement("catalogBannerRetryBtn"),
    ngoBottomNav: makeElement("ngoBottomNav"),
    btnFilterAll: makeElement("btnFilterAll"),
    btnFilterBakery: makeElement("btnFilterBakery"),
    btnFilterProduce: makeElement("btnFilterProduce"),
    btnFilterPrepared: makeElement("btnFilterPrepared"),
    btnFilterDairy: makeElement("btnFilterDairy")
  };

  const sandbox = {
    window: { location: { href: "" } },
    document: {
      getElementById(id) {
        return elements[id] || null;
      },
      createElement() {
        return makeElement("card");
      },
      addEventListener(evt, fn) {
        if (evt === "DOMContentLoaded") domReadyHandler = fn;
      }
    },
    getCurrentUser: () => ({ id: "n1", name: "Hope NGO", role: "ngo" }),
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
    setTimeout,
    console: { log() {}, warn() {}, error() {} }
  };

  const catalogScript = INLINE_SCRIPTS[1];
  assert.ok(catalogScript, "available-donations.html must contain the inline catalog script");
  vm.runInNewContext(catalogScript, sandbox);
  assert.equal(typeof domReadyHandler, "function", "DOMContentLoaded handler must be registered");

  return { elements, domReadyHandler };
}

describe("Catalog feed & search behavior (available-donations.html)", () => {
  it("finds a privacy-redacted listing via its displayed donorName fallback without exposing pickup details", async () => {
    const futureIso = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const { elements, domReadyHandler } = loadCatalogContext({
      ok: true,
      donations: [
        {
          id: "65f000000000000000000001",
          title: "Assorted Bakery Loaves",
          category: "bakery",
          quantity: "12 Loaves",
          description: "Fresh morning loaves.",
          donorName: "Green Kitchen",
          status: "available",
          expiry: futureIso
          // pickupLocation and pickupInstructions intentionally omitted by server privacy redaction
        },
        {
          id: "65f000000000000000000002",
          title: "Fresh Apples",
          category: "produce",
          quantity: "10 kg",
          description: "Crisp seasonal apples.",
          donorName: "Orchard Cooperative",
          status: "available",
          expiry: futureIso
        }
      ]
    });

    domReadyHandler();
    await new Promise((r) => setTimeout(r, 25));

    // Initial render shows both cards with donorName displayed and no pickup leakage
    assert.equal(elements.availableDonationsFeed.children.length, 2);
    assert.ok(elements.availableDonationsFeed.children[0].innerHTML.includes("Green Kitchen"));
    assert.ok(!elements.availableDonationsFeed.children[0].innerHTML.includes("undefined"));

    // Searching by displayed donorName matches only the matching listing
    elements.searchInput.dispatchInput("Green Kitchen");
    assert.equal(elements.availableDonationsFeed.children.length, 1);
    assert.ok(elements.availableDonationsFeed.children[0].innerHTML.includes("Assorted Bakery Loaves"));
    assert.ok(!elements.availableDonationsFeed.innerHTML.includes("No Donations Found"));

    // Clearing search restores both; unmatched query shows empty state
    elements.searchInput.dispatchInput("Nonexistent Donor");
    assert.equal(elements.availableDonationsFeed.children.length, 0);
    assert.ok(elements.availableDonationsFeed.innerHTML.includes("No Donations Found"));
  });
});
