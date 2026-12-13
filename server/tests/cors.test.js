/**
 * CORS Origin Allowlist & Preflight Tests
 * Verifies that server/server.js restricts cross-origin browser requests to configured
 * frontend origins (or local-demo defaults), blocks arbitrary/null origins without 500s,
 * preserves no-Origin CLI/test access, and never enables credentialed CORS.
 */

const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");

function hasVaryOrigin(headers) {
  const varyHeader = headers && headers.vary;
  if (!varyHeader) return false;
  const raw = Array.isArray(varyHeader) ? varyHeader.join(",") : String(varyHeader);
  return raw
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .includes("origin");
}

describe("CORS Allowlist — Express API Origin Policy", () => {
  let hasOriginalCorsOrigin;
  let originalCorsOrigin;
  let originalReadyStateDescriptor;

  beforeEach(() => {
    hasOriginalCorsOrigin = Object.prototype.hasOwnProperty.call(process.env, "CORS_ORIGIN");
    originalCorsOrigin = process.env.CORS_ORIGIN;
    delete process.env.CORS_ORIGIN;
    originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 1,
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    if (!hasOriginalCorsOrigin || originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  });

  test("1. Allows default local demo origins (ports 5500, 5173, 4173 for localhost and 127.0.0.1) without credentials", async () => {
    const defaultOrigins = [
      "http://localhost:5500",
      "http://127.0.0.1:5500",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:4173",
      "http://127.0.0.1:4173"
    ];

    for (const origin of defaultOrigins) {
      const res = await request(app)
        .get("/api/health")
        .set("Origin", origin);

      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe(origin);
      expect(hasVaryOrigin(res.headers)).toBe(true);
      expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
    }
  });

  test("2. Omits Access-Control-Allow-Origin for arbitrary and 'null' origins without returning 500", async () => {
    const blockedOrigins = [
      "https://untrusted.example",
      "http://localhost:5500.evil.com",
      "http://localhost:9999",
      "null"
    ];

    for (const origin of blockedOrigins) {
      const getRes = await request(app)
        .get("/api/health")
        .set("Origin", origin);

      expect(getRes.status).toBe(200);
      expect(getRes.headers["access-control-allow-origin"]).toBeUndefined();
      expect(getRes.headers["access-control-allow-credentials"]).toBeUndefined();

      const preflightRes = await request(app)
        .options("/api/donations")
        .set("Origin", origin)
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "Content-Type, Authorization");

      expect(preflightRes.status).not.toBe(500);
      expect(preflightRes.headers["access-control-allow-origin"]).toBeUndefined();
      expect(preflightRes.headers["access-control-allow-credentials"]).toBeUndefined();
    }
  });

  test("3. Allows requests without an Origin header (CLI health checks & Supertest)", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  test("4. Handles OPTIONS preflight for allowed origins permitting Content-Type and Authorization", async () => {
    const origin = "http://localhost:5500";
    const res = await request(app)
      .options("/api/donations")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Content-Type, Authorization");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(origin);
    expect(hasVaryOrigin(res.headers)).toBe(true);
    expect(res.headers["access-control-allow-headers"]).toContain("Content-Type");
    expect(res.headers["access-control-allow-headers"]).toContain("Authorization");
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  test("5. Supports exact comma-separated CORS_ORIGIN override and falls back to defaults when blank", async () => {
    process.env.CORS_ORIGIN = "https://demo.foodbridge.edu, http://localhost:3000";

    const customAllowed = await request(app)
      .get("/api/health")
      .set("Origin", "https://demo.foodbridge.edu");
    expect(customAllowed.status).toBe(200);
    expect(customAllowed.headers["access-control-allow-origin"]).toBe("https://demo.foodbridge.edu");
    expect(hasVaryOrigin(customAllowed.headers)).toBe(true);

    const secondAllowed = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:3000");
    expect(secondAllowed.status).toBe(200);
    expect(secondAllowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(hasVaryOrigin(secondAllowed.headers)).toBe(true);

    // Default port 5500 is no longer allowed when CORS_ORIGIN overrides it
    const overriddenOut = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5500");
    expect(overriddenOut.headers["access-control-allow-origin"]).toBeUndefined();

    // Blank/whitespace CORS_ORIGIN restores safe local demo defaults
    process.env.CORS_ORIGIN = "   ,  ";
    const fallbackRes = await request(app)
      .get("/api/health")
      .set("Origin", "http://localhost:5500");
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.headers["access-control-allow-origin"]).toBe("http://localhost:5500");
    expect(hasVaryOrigin(fallbackRes.headers)).toBe(true);
  });
});
