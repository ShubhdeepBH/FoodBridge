/**
 * Health Check Endpoint Tests (/api/health)
 * Verifies that GET /api/health inspects real Mongoose connection state
 * without connecting to production MongoDB Atlas.
 */

const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../server");

describe("Health Endpoint — GET /api/health", () => {
  let originalReadyStateDescriptor;

  beforeEach(() => {
    originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  });

  afterEach(() => {
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  });

  test("1. Returns 200 OK and database='connected' when Mongoose readyState is 1", async () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 1,
      configurable: true,
      writable: true
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.message).toBe("FoodBridge API is running");
    expect(res.body.database).toBe("connected");
    expect(typeof res.body.timestamp).toBe("string");
  });

  test("2. Returns 503 Service Unavailable and database='disconnected' when Mongoose readyState is 0", async () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 0,
      configurable: true,
      writable: true
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.message).toBe("FoodBridge API is running, but database is not connected");
    expect(res.body.database).toBe("disconnected");
    expect(typeof res.body.timestamp).toBe("string");
  });

  test("3. Returns 503 Service Unavailable and database='connecting' when Mongoose readyState is 2", async () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 2,
      configurable: true,
      writable: true
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.database).toBe("connecting");
  });

  test("4. Returns 503 Service Unavailable and database='disconnecting' when Mongoose readyState is 3", async () => {
    Object.defineProperty(mongoose.connection, "readyState", {
      value: 3,
      configurable: true,
      writable: true
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.message).toBe("FoodBridge API is running, but database is not connected");
    expect(res.body.database).toBe("disconnecting");
    expect(typeof res.body.timestamp).toBe("string");
  });
});
