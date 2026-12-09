/**
 * Group 1 — Authentication Tests (5 tests)
 * Teammate Responsibility: Shubhdeep
 * Coverage: Registration, duplicate email rejection, login, invalid password rejection, and JWT protection.
 */

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const app = require("../server");
const { seedUser, getDbSnapshot } = require("./helpers/mockDb");

describe("Group 1 — Authentication", () => {
  test("1. Successful user registration creates a hashed user without exposing password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Green Valley Bakery",
        email: "  Baker@Example.com ",
        password: "StrongPassword123",
        role: "donor",
        phone: "9876501234",
        address: "10 Market Road"
      });

    expect(res.status).toBe(201);
    expect(res.body.message).toBe("User registered successfully");
    expect(res.body.user).toBeDefined();
    expect(res.body.user._id).toBeTruthy();
    expect(res.body.user.name).toBe("Green Valley Bakery");
    expect(res.body.user.email).toBe("baker@example.com");
    expect(res.body.user.role).toBe("donor");
    expect(res.body.user.password).toBeUndefined();

    const dbUsers = getDbSnapshot().users;
    expect(dbUsers).toHaveLength(1);
    expect(dbUsers[0].password).not.toBe("StrongPassword123");
    expect(await bcrypt.compare("StrongPassword123", dbUsers[0].password)).toBe(true);
  });

  test("2. Duplicate email registration is rejected with 409 Conflict", async () => {
    await seedUser({
      name: "Existing Donor",
      email: "duplicate@example.com",
      role: "donor"
    });

    const res = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Another Account",
        email: "DUPLICATE@example.com",
        password: "Password123",
        role: "ngo"
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("An account with this email address already exists");
    expect(getDbSnapshot().users).toHaveLength(1);
  });

  test("3. Successful login with valid credentials returns a valid JWT and safe user info", async () => {
    await seedUser({
      name: "Sunrise Kitchen",
      email: "kitchen@example.com",
      rawPassword: "KitchenPass99",
      role: "donor"
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({
        email: "  KITCHEN@example.com ",
        password: "KitchenPass99"
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Login successful");
    expect(typeof res.body.token).toBe("string");
    expect(res.body.user).toMatchObject({
      name: "Sunrise Kitchen",
      email: "kitchen@example.com",
      role: "donor"
    });
    expect(res.body.user.password).toBeUndefined();

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(String(res.body.user._id));
    expect(decoded.role).toBe("donor");
  });

  test("4. Login rejection with incorrect password returns 401 without issuing a token", async () => {
    await seedUser({
      name: "Care Shelter",
      email: "care@example.com",
      rawPassword: "CorrectPassword1",
      role: "ngo"
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({
        email: "care@example.com",
        password: "WrongPassword9"
      });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Invalid email or password");
    expect(res.body.token).toBeUndefined();
    expect(res.body.user).toBeUndefined();
  });

  test("5. Protected route rejects requests without a valid JWT", async () => {
    const missingTokenRes = await request(app).post("/api/donations").send({
      title: "Unauthorized Bread"
    });
    expect(missingTokenRes.status).toBe(401);
    expect(missingTokenRes.body.message).toMatch(/access denied/i);

    const invalidTokenRes = await request(app)
      .get("/api/donations/my-requests")
      .set("Authorization", "Bearer malformed.jwt.token");
    expect(invalidTokenRes.status).toBe(401);
    expect(invalidTokenRes.body.message).toMatch(/authentication failed/i);

    const adminMissingTokenRes = await request(app).get("/api/admin/stats");
    expect(adminMissingTokenRes.status).toBe(401);
  });
});
